from fastapi import APIRouter, Request, Depends, HTTPException, Form
from fastapi.responses import HTMLResponse
from pathlib import Path

from fastapi.templating import Jinja2Templates
from sqlalchemy.orm import Session
from core.database import get_db
from core.staff_auth import require_staff
from fastapi.concurrency import run_in_threadpool
from services.routing import road_route
from services import guardian_credentials
from services.application_documents import DOCUMENT_LABELS, DocumentRequestError, create_request, dashboard_requests
from services.incident_replay import (
    ReplayError, cleanup, create_fixtures, event_record, fixtures, guardian_reference, replay,
)
from model.database_models import User, UserRole
import os

router = APIRouter(dependencies=[Depends(require_staff)])


def _replay_http_error(exc: ReplayError) -> HTTPException:
    return HTTPException(status_code=exc.status_code, detail={"code": exc.code, "message": str(exc)})


@router.get("/backend-dashboard/replay")
def replay_overview(db: Session = Depends(get_db, use_cache=False)):
    from model.database_models import ReplayExecution, ReplayEvent

    try:
        incidents, guardians = fixtures(db)
    except ReplayError as exc:
        raise _replay_http_error(exc) from exc
    history = []
    for attempt in db.query(ReplayExecution).order_by(ReplayExecution.started_at.desc()).limit(100):
        events = db.query(ReplayEvent).filter_by(execution_id=attempt.id).order_by(ReplayEvent.id)
        history.append({
            "id": attempt.id, "incident_id": attempt.incident_id, "guardian_id": attempt.guardian_id,
            "fixture_reference": attempt.fixture_reference, "status": attempt.status,
            "state": attempt.current_state, "started_at": attempt.started_at.isoformat(),
            "completed_at": attempt.completed_at.isoformat() if attempt.completed_at else None,
            "retry_count": attempt.retry_count, "previous_execution_id": attempt.previous_execution_id,
            "cleanup_status": attempt.cleanup_status, "failure": attempt.failure,
            "events": [event_record(event) for event in events],
        })
    return {
        "environment": "isolated SQLite replay",
        "incidents": [{"id": item.id, "reference": item.external_id, "status": item.status.value,
                       "created_at": item.created_at.isoformat() if item.created_at else None} for item in incidents],
        "guardians": [{"id": item.id, "name": item.user.name, "reference": guardian_reference(item)}
                      for item in guardians],
        "history": history,
    }


@router.get("/backend-dashboard/incident-replay", response_class=HTMLResponse)
async def incident_replay_page(request: Request):
    return templates.TemplateResponse(request, "incident_replay.html", {})


@router.post("/backend-dashboard/replay/create")
def replay_create(db: Session = Depends(get_db, use_cache=False)):
    try:
        incident, guardian = create_fixtures(db)
    except ReplayError as exc:
        raise _replay_http_error(exc) from exc
    return {"incident_id": incident.id, "guardian_id": guardian.id, "reference": incident.external_id, "synthetic": True}


# The synchronous route runs in FastAPI's worker pool. Authentication has its own
# session, while the replay session first queries inside this route.
@router.post("/backend-dashboard/replay/{incident_id}/run/{guardian_id}")
def replay_run(incident_id: int, guardian_id: int, db: Session = Depends(get_db, use_cache=False)):
    try:
        return replay(db, incident_id, guardian_id)
    except ReplayError as exc:
        raise _replay_http_error(exc) from exc


@router.delete("/backend-dashboard/replay")
def replay_cleanup(db: Session = Depends(get_db, use_cache=False)):
    try:
        return cleanup(db)
    except ReplayError as exc:
        raise _replay_http_error(exc) from exc


# Setup templates
templates = Jinja2Templates(directory=Path(__file__).resolve().parents[1] / "template")

@router.get("/backend-dashboard", response_class=HTMLResponse)
async def get_backend_dashboard(
    request: Request, 
    db: Session = Depends(get_db)
):
    """
    Backend administrative dashboard (staff only)
    Shows system overview, statistics, and administrative functions
    """
    
    # Get system overview data
    dashboard_data = await get_backend_dashboard_data(db)
    
    return templates.TemplateResponse(request, "backend_dashboard.html", dashboard_data)

# Look of each emergency type on the dashboard: icon, colour and a one-line hint
TYPE_STYLE = {
    "Medical": ("fa-ambulance", "red", "Injuries, illness"),
    "Police": ("fa-shield-alt", "blue", "Crime, security"),
    "Fire": ("fa-fire", "orange", "Fires, rescue"),
    "General": ("fa-user-shield", "pink", "Other emergencies"),
    "Natural Disaster": ("fa-water", "green", "Floods, earthquakes"),
    "Accident": ("fa-car", "amber", "Road and other accidents"),
}


def average_minutes(pairs):
    """Average minutes from the second time to the first for (later, earlier) pairs.

    Pairs with a missing time or a negative gap are skipped. Returns (average or None, pairs used).
    """
    minutes = []
    for later, earlier in pairs:
        if later is None or earlier is None:
            continue
        gap = (later.replace(tzinfo=None) - earlier.replace(tzinfo=None)).total_seconds() / 60
        if gap >= 0:
            minutes.append(gap)
    return (round(sum(minutes) / len(minutes), 1) if minutes else None), len(minutes)


async def get_backend_dashboard_data(db: Session):
    """Get backend dashboard data for administrative overview"""
    from model.database_models import Incident, Guardian, IncidentStatus
    from sqlalchemy import func, desc
    
    # System overview statistics
    total_users = db.query(User).count()
    total_reports = db.query(Incident).count()
    active_emergencies = db.query(Incident).filter(
        Incident.status == IncidentStatus.ACTIVE
    ).count()
    
    # Guardian statistics
    total_guardians = db.query(Guardian).count()
    approved_guardians = db.query(Guardian).filter(Guardian.is_approved == True).count()
    active_guardians = db.query(Guardian).filter(
        Guardian.is_available == True,
        Guardian.is_approved == True
    ).count()
    
    # Recent activity
    recent_incidents = db.query(Incident).order_by(desc(Incident.created_at)).limit(5).all()
    recent_users = db.query(User).order_by(desc(User.created_at)).limit(5).all()
    
    # All registered users (for full user list)
    all_users = db.query(User).order_by(desc(User.created_at)).all()
    
    # Average time from an alert being created to a guardian accepting it (real rows only)
    from model.database_models import GuardianResponse
    accepted_pairs = (
        db.query(GuardianResponse.response_time, Incident.created_at)
        .join(Incident, Incident.id == GuardianResponse.incident_id)
        .filter(GuardianResponse.response_type == "ACCEPTED")
        .all()
    )
    wait_minutes = []
    for accepted_at, created_at in accepted_pairs:
        if accepted_at is None or created_at is None:
            continue
        minutes = (accepted_at.replace(tzinfo=None) - created_at.replace(tzinfo=None)).total_seconds() / 60
        if minutes >= 0:
            wait_minutes.append(minutes)
    avg_response_time = round(sum(wait_minutes) / len(wait_minutes), 1) if wait_minutes else None

    # Where reports come from
    sms_reports = db.query(Incident).filter(func.upper(Incident.source) == "SMS").count()
    app_reports = total_reports - sms_reports
    sms_percent = round(100 * sms_reports / total_reports) if total_reports else 0
    app_percent = (100 - sms_percent) if total_reports else 0

    # Average time from an alert being created to a guardian arriving (real rows only)
    arrived_pairs = (
        db.query(GuardianResponse.actual_arrival, Incident.created_at)
        .join(Incident, Incident.id == GuardianResponse.incident_id)
        .filter(GuardianResponse.response_type == "ARRIVED", GuardianResponse.actual_arrival.isnot(None))
        .all()
    )
    avg_arrival_time, arrived_alert_count = average_minutes(arrived_pairs)

    # Real number of reports per emergency type, biggest first (ties keep the enum order)
    from model.database_models import IncidentType
    type_rows = []
    for incident_type in IncidentType:
        icon, color, hint = TYPE_STYLE.get(incident_type.value, ("fa-exclamation-circle", "gray", ""))
        count = db.query(Incident).filter(Incident.type == incident_type).count()
        type_rows.append({
            "name": incident_type.value,
            "total": count,
            "percent": round(100 * count / total_reports) if total_reports else 0,
            "icon": icon,
            "color": color,
            "hint": hint,
        })
    type_rows.sort(key=lambda row: -row["total"])

    # User role distribution
    role_stats = {}
    for role in UserRole:
        count = db.query(User).filter(User.role == role).count()
        role_stats[role.value] = count
    
    return {
        "system_stats": {
            "total_users": total_users,
            "total_reports": total_reports,
            "active_emergencies": active_emergencies,
            "total_guardians": total_guardians,
            "approved_guardians": approved_guardians,
            "active_guardians": active_guardians
        },
        "role_distribution": role_stats,
        "recent_incidents": recent_incidents,
        "recent_users": recent_users,
        "all_users": all_users,
        "avg_response_time": avg_response_time,
        "accepted_alert_count": len(wait_minutes),
        "sms_reports": sms_reports,
        "app_reports": app_reports,
        "sms_percent": sms_percent,
        "app_percent": app_percent,
        "avg_arrival_time": avg_arrival_time,
        "arrived_alert_count": arrived_alert_count,
        "type_rows": type_rows
    }

@router.get("/backend-dashboard/stats")
async def get_backend_stats(db: Session = Depends(get_db)):
    """API endpoint to get backend dashboard statistics (staff only)"""
    from model.database_models import Incident, Guardian, IncidentStatus
    
    stats = {
        "total_users": db.query(User).count(),
        "total_reports": db.query(Incident).count(),
        "active_emergencies": db.query(Incident).filter(
            Incident.status == IncidentStatus.ACTIVE
        ).count(),
        "total_guardians": db.query(Guardian).count(),
        "approved_guardians": db.query(Guardian).filter(Guardian.is_approved == True).count(),
        "available_guardians": db.query(Guardian).filter(
            Guardian.is_approved == True,
            Guardian.is_available == True
        ).count(),
        "pending_guardians": db.query(Guardian).filter(Guardian.is_approved == False, Guardian.rejection_reason.is_(None)).count()
    }
    
    return stats

@router.get("/backend-dashboard/incidents")
async def get_backend_incidents(
    db: Session = Depends(get_db),
    limit: int = 20
):
    """Get all incidents for backend monitoring (staff only)"""
    from model.database_models import Incident
    
    incidents = db.query(Incident).order_by(
        Incident.created_at.desc()
    ).limit(limit).all()
    
    return [
        {
            "id": incident.id,
            "external_id": incident.external_id,
            "type": incident.type.value,
            "status": incident.status.value,
            "latitude": incident.latitude,
            "longitude": incident.longitude,
            "description": incident.description,
            "created_at": incident.created_at.isoformat(),
            "source": incident.source,
            "creator_id": incident.creator_id,
            "assigned_guardian_id": incident.assigned_guardian_id
        }
        for incident in incidents
    ]

CERTIFICATE_DIR = "uploads/certificates"

WS_TOKEN_MINUTES = 5

@router.get("/backend-dashboard/ws-token")
async def get_staff_ws_token(staff = Depends(require_staff)):
    """A short-lived token for the staff pages to open the live WebSocket (the session cookie is not sent to /ws)"""
    from datetime import timedelta
    from fastapi.responses import JSONResponse
    from core.auth import create_access_token
    token = create_access_token({"sub": str(staff.id)}, timedelta(minutes=WS_TOKEN_MINUTES))
    return JSONResponse({"token": token, "expires_in": WS_TOKEN_MINUTES * 60}, headers={"Cache-Control": "no-store"})

def require_admin(staff):
    from model.database_models import UserRole
    if staff.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Admin access required")

def _facts(pairs):
    """'Label: value' lines for the details that were given"""
    return ["%s: %s" % (label, value) for label, value in pairs if value not in (None, "")]

def guardian_facts(g):
    return _facts([
        ("Organization", g.organization_name), ("Zone", g.zone),
        ("Shift", g.shift_preference), ("Specialization", g.specialization),
    ])

def organization_facts(o):
    status = None if o.is_public is None else ("Public" if o.is_public else "Private")
    return _facts([
        ("Contact phone", o.contact_phone), ("Zone", o.zone), ("Status", status), ("Staff", o.staff_count), ("Shift hours", o.shift_hours),
        ("Specialization", o.specialization), ("Vehicles / equipment", o.emergency_vehicles),
    ])

def pending_guardian_context(staff, db: Session):
    """Pending guardian applications, listed for admins only"""
    from model.database_models import Guardian, UserRole
    if staff.role != UserRole.ADMIN:
        return {"can_approve": False, "pending_guardians": []}
    pending = db.query(Guardian).filter(Guardian.is_approved == False, Guardian.rejection_reason.is_(None)).order_by(Guardian.id).all()
    document_requests = dashboard_requests(db, "guardian", pending)
    return {
        "can_approve": True,
        "pending_guardians": [
            {
                "id": g.id,
                "document_request": document_requests.get(g.id),
                "name": g.user.name if g.user else None,
                "certificate_type": g.certificate_type,
                "applied": g.created_at.isoformat()[:10] if g.created_at else "",
                "facts": guardian_facts(g),
            }
            for g in pending
        ],
    }

def organization_context(staff, db: Session):
    """Organization applications still in progress, listed for admins only"""
    from model.database_models import Organization, OrganizationStage, UserRole
    if staff.role != UserRole.ADMIN:
        return {"organization_applications": []}
    finished = (OrganizationStage.APPROVED, OrganizationStage.REJECTED)
    open_orgs = db.query(Organization).filter(~Organization.stage.in_(finished)).order_by(Organization.id).all()
    document_requests = dashboard_requests(db, "organization", open_orgs)
    return {
        "organization_applications": [
            {
                "id": o.id,
                "document_request": document_requests.get(o.id),
                "name": o.name,
                "organization_type": o.organization_type,
                "owner": o.owner.name if o.owner else None,
                "applied": o.created_at.isoformat()[:10] if o.created_at else "",
                "stage": o.stage.value,
                "stage_label": o.stage.value.replace("_", " ").title(),
                "meeting_at": o.meeting_at.strftime("%Y-%m-%d %H:%M") if o.meeting_at else "",
                "meeting_details": o.meeting_details or "",
                "facts": organization_facts(o),
                "more": o.additional_details or "",
            }
            for o in open_orgs
        ]
    }

def approved_context(staff, db: Session):
    """Approved organizations and guardians with the details they gave, listed for admins only"""
    from model.database_models import Organization, OrganizationStage, Guardian, UserRole
    if staff.role != UserRole.ADMIN:
        return {"approved_organizations": [], "approved_guardians": []}
    orgs = db.query(Organization).filter(Organization.stage == OrganizationStage.APPROVED).order_by(Organization.id).all()
    guardians = db.query(Guardian).filter(Guardian.is_approved == True).order_by(Guardian.id).all()
    return {
        "approved_organizations": [
            {
                "id": o.id,
                "name": o.name,
                "organization_type": o.organization_type,
                "owner": o.owner.name if o.owner else None,
                "applied": o.created_at.isoformat()[:10] if o.created_at else "",
                "facts": organization_facts(o),
                "more": o.additional_details or "",
            }
            for o in orgs
        ],
        "approved_guardians": [
            {
                "id": g.id,
                "name": g.user.name if g.user else None,
                "certificate_type": g.certificate_type,
                "applied": g.created_at.isoformat()[:10] if g.created_at else "",
                "facts": guardian_facts(g),
            }
            for g in guardians
        ],
    }

@router.get("/backend-dashboard/organization-document/{organization_id}")
async def get_organization_document(
    organization_id: int,
    db: Session = Depends(get_db),
    staff = Depends(require_staff)
):
    """The registration document of an organization application (admin only)"""
    import os
    from fastapi.responses import FileResponse
    from model.database_models import Organization
    import api.organizations as organizations_api
    require_admin(staff)
    org = db.query(Organization).filter(Organization.id == organization_id).first()
    if not org or not org.document_path:
        raise HTTPException(status_code=404, detail="Document not found")
    # Only the file name is used, so a stored path cannot point outside the folder.
    name = os.path.basename(org.document_path.replace("\\", "/"))
    path = os.path.join(organizations_api.ORG_DOCUMENT_DIR, name)
    if not name or not os.path.isfile(path):
        raise HTTPException(status_code=404, detail="Document not found")
    return FileResponse(path)

@router.post("/backend-dashboard/organization-stage")
async def change_organization_stage(
    organization_id: int = Form(...),
    action: str = Form(...),
    note: str = Form(""),
    meeting_at: str = Form(""),
    meeting_details: str = Form(""),
    needs: str = Form(""),
    terms: str = Form(""),
    db: Session = Depends(get_db),
    staff = Depends(require_staff)
):
    """Move an organization to its next onboarding stage (admin only)"""
    from datetime import datetime
    from fastapi.responses import RedirectResponse
    from services.organization_service import OrganizationService, OrganizationError
    require_admin(staff)
    actor_id = getattr(staff, "id", None)
    try:
        if action == "verify":
            OrganizationService.verify(organization_id, actor_id, note, db)
        elif action == "meeting":
            try:
                when = datetime.fromisoformat(meeting_at)
            except ValueError:
                raise HTTPException(status_code=400, detail="Enter the meeting date and time")
            OrganizationService.schedule_meeting(organization_id, actor_id, when, meeting_details, db)
        elif action == "terms":
            OrganizationService.record_terms(organization_id, actor_id, needs, terms, db)
        elif action == "approve":
            OrganizationService.approve(organization_id, actor_id, note, db)
        elif action == "reject":
            OrganizationService.reject(organization_id, actor_id, note, db)
        else:
            raise HTTPException(status_code=400, detail="Unknown action")
    except OrganizationError as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)
    return RedirectResponse("/api/backend-dashboard/users", status_code=303)

def volunteer_context(staff, db: Session):
    """Volunteer applications still in progress, listed for admins only"""
    from model.database_models import VolunteerApplication, VolunteerStage, UserRole
    from services.volunteer_service import SLOT_LABELS
    if staff.role != UserRole.ADMIN:
        return {"volunteer_applications": []}
    open_stages = (VolunteerStage.SUBMITTED, VolunteerStage.VERIFIED)
    rows = db.query(VolunteerApplication).filter(
        VolunteerApplication.stage.in_(open_stages)
    ).order_by(VolunteerApplication.id).all()
    document_requests = dashboard_requests(db, "volunteer", rows)
    return {
        "volunteer_applications": [
            {
                "id": v.id,
                "document_request": document_requests.get(v.id),
                "name": v.user.name if v.user else None,
                "specialization": v.specialization,
                "applied": v.created_at.isoformat()[:10] if v.created_at else "",
                "stage": v.stage.value,
                "stage_label": v.stage.value.replace("_", " ").title(),
                "facts": _facts([
                    ("License", v.license_number), ("Experience", v.years_of_experience),
                    ("Organization", v.organization_name), ("Contact phone", v.contact_phone),
                ]),
                "photos": [{"id": d.id, "label": SLOT_LABELS.get(d.slot, d.slot), "slot": d.slot} for d in v.documents],
            }
            for v in rows
        ]
    }

@router.get("/backend-dashboard/volunteer-document/{document_id}")
async def get_volunteer_document(
    document_id: int,
    db: Session = Depends(get_db),
    staff = Depends(require_staff)
):
    """One photo of a volunteer application (admin only)"""
    import os
    from fastapi.responses import FileResponse
    from model.database_models import VolunteerDocument
    import api.volunteers as volunteers_api
    import api.user as user_api
    require_admin(staff)
    document = db.query(VolunteerDocument).filter(VolunteerDocument.id == document_id).first()
    if not document or not document.file_name:
        raise HTTPException(status_code=404, detail="Document not found")
    # Only the file name is used, so a stored value cannot point outside the folder.
    name = os.path.basename(document.file_name.replace("\\", "/"))
    path = os.path.join(volunteers_api.VOLUNTEER_DOCUMENT_DIR, name)
    if not name or not os.path.isfile(path):
        raise HTTPException(status_code=404, detail="Document not found")
    media_type = user_api.IMAGE_TYPES.get(os.path.splitext(name)[1].lower(), "application/octet-stream")
    return FileResponse(
        path,
        media_type=media_type,
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )

@router.post("/backend-dashboard/volunteer-stage")
async def change_volunteer_stage(
    volunteer_id: int = Form(...),
    action: str = Form(...),
    note: str = Form(""),
    db: Session = Depends(get_db),
    staff = Depends(require_staff)
):
    """Move a volunteer application to its next stage (admin only)"""
    from fastapi.responses import RedirectResponse
    from services.volunteer_service import VolunteerService, VolunteerError
    import api.volunteers as volunteers_api
    require_admin(staff)
    actor_id = getattr(staff, "id", None)
    try:
        if action == "verify":
            VolunteerService.verify(volunteer_id, actor_id, note, db)
        elif action == "approve":
            VolunteerService.approve(volunteer_id, actor_id, note, db)
        elif action == "reject":
            VolunteerService.reject(volunteer_id, actor_id, note, db, document_dir=volunteers_api.VOLUNTEER_DOCUMENT_DIR)
        else:
            raise HTTPException(status_code=400, detail="Unknown action")
    except VolunteerError as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)
    return RedirectResponse("/api/backend-dashboard/users", status_code=303)

def pending_credentials_context(staff, db: Session):
    from model.database_models import GuardianCredential

    if staff.role != UserRole.ADMIN:
        return []
    return db.query(GuardianCredential).filter_by(status="pending").order_by(GuardianCredential.id).limit(100).all()


@router.get("/backend-dashboard/guardian-credentials/{credential_id}/document")
def get_guardian_credential_document(
    credential_id: int, db: Session = Depends(get_db), staff = Depends(require_staff),
):
    from fastapi.responses import FileResponse

    require_admin(staff)
    credential = guardian_credentials.find(credential_id, db)
    path = guardian_credentials.document_path(credential.document_name)
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Credential photo not found")
    return FileResponse(path, headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"})


@router.post("/backend-dashboard/guardian-credentials/{credential_id}/review")
def review_guardian_credential(
    credential_id: int, decision: str = Form(...), note: str = Form(""),
    db: Session = Depends(get_db), staff = Depends(require_staff),
):
    from fastapi.responses import RedirectResponse

    require_admin(staff)
    guardian_credentials.review(credential_id, staff.id, decision, note, db)
    return RedirectResponse("/api/backend-dashboard/users", status_code=303)


@router.get("/backend-dashboard/guardian-certificate/{guardian_id}")
async def get_guardian_certificate(
    guardian_id: int,
    db: Session = Depends(get_db),
    staff = Depends(require_staff)
):
    """The certificate photo of a guardian application (admin only)"""
    import os
    from fastapi.responses import FileResponse
    from model.database_models import Guardian
    require_admin(staff)
    guardian = db.query(Guardian).filter(Guardian.id == guardian_id).first()
    if not guardian or not guardian.certificate_photo_path:
        raise HTTPException(status_code=404, detail="Certificate not found")
    # Only the file name is used, so a stored path cannot point outside the folder.
    name = os.path.basename(guardian.certificate_photo_path.replace("\\", "/"))
    path = os.path.join(CERTIFICATE_DIR, name)
    if not name or not os.path.isfile(path):
        raise HTTPException(status_code=404, detail="Certificate not found")
    return FileResponse(path)

@router.post("/backend-dashboard/approve-guardian")
async def approve_guardian_from_dashboard(
    guardian_id: int = Form(...),
    db: Session = Depends(get_db),
    staff = Depends(require_staff)
):
    """Approve a guardian application (admin only)"""
    from fastapi.responses import RedirectResponse
    from services.guardian_service import GuardianService
    require_admin(staff)
    try:
        GuardianService.approve_guardian(guardian_id, db)
    except DocumentRequestError as e:
        raise HTTPException(status_code=e.status_code, detail=str(e)) from e
    except ValueError:
        raise HTTPException(status_code=404, detail="Guardian not found")
    return RedirectResponse("/api/backend-dashboard/users", status_code=303)

@router.post("/backend-dashboard/reject-guardian")
def reject_guardian_from_dashboard(
    guardian_id: int = Form(...), reason: str = Form(...),
    db: Session = Depends(get_db), staff = Depends(require_staff),
):
    from fastapi.responses import RedirectResponse
    from services.guardian_service import GuardianService

    require_admin(staff)
    try:
        GuardianService.reject_guardian(guardian_id, reason, db)
    except DocumentRequestError as exc:
        db.rollback()
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    return RedirectResponse("/api/backend-dashboard/users", status_code=303)


@router.post("/backend-dashboard/application-document-request")
def request_application_document(
    kind: str = Form(...),
    application_id: int = Form(...),
    slot: str = Form(...),
    note: str = Form(...),
    db: Session = Depends(get_db),
    staff = Depends(require_staff),
):
    """Ask for a document on the current application using the existing admin review session."""
    from fastapi.responses import RedirectResponse

    require_admin(staff)
    try:
        create_request(db, kind, application_id, slot, note, staff.id)
    except DocumentRequestError as error:
        db.rollback()
        raise HTTPException(status_code=error.status_code, detail=str(error)) from error
    return RedirectResponse("/api/backend-dashboard/users", status_code=303)


@router.get("/backend-dashboard/user-photo/{user_id}/{kind}")
async def get_user_photo(
    user_id: int,
    kind: str,
    db: Session = Depends(get_db),
    staff = Depends(require_staff)
):
    """A citizen's profile photo or citizenship image (admin only)"""
    import api.user as user_api
    require_admin(staff)
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Photo not found")
    return user_api.user_photo_response(user, kind)

@router.get("/backend-dashboard/users", response_class=HTMLResponse)
async def get_backend_users(
    request: Request,
    db: Session = Depends(get_db),
    staff = Depends(require_staff)
):
    """Get all users for backend dashboard with HTML interface"""
    
    # Get all users (remove limit for full user list)
    users = db.query(User).order_by(
        User.created_at.desc()
    ).all()
    
    # Convert users to dict format for template
    users_data = []
    role_stats = {}
    
    for user in users:
        user_dict = {
            "id": user.id,
            "name": user.name,
            "email": user.email,
            "phone_number": user.phone_number,
            "role": user.role.value if user.role else "user",
            "created_at": user.created_at.isoformat() if user.created_at else None,
            "is_active": True,  # Assuming all users are active
            "has_photo": bool(user.user_photo_path),
            "has_front": bool(user.citizenship_front_path),
            "has_back": bool(user.citizenship_back_path),
            "emergency_contact": ", ".join(
                p for p in [user.emergency_contact_name, user.emergency_contact_phone] if p
            ),
            "blood_group": user.blood_group or "",
        }
        users_data.append(user_dict)
        
        # Count roles for statistics
        role = user.role.value if user.role else "user"
        role_stats[role] = role_stats.get(role, 0) + 1
    
    # Count active emergencies for sidebar
    from model.database_models import Incident, IncidentStatus
    active_emergencies = db.query(Incident).filter(
        Incident.status == IncidentStatus.ACTIVE
    ).count()
    
    # Prepare template context
    context = {
        "users": users_data,
        "total_users": len(users_data),
        "role_stats": role_stats,
        "active_emergencies": active_emergencies,
        **pending_guardian_context(staff, db),
        "pending_guardian_credentials": pending_credentials_context(staff, db),
        **organization_context(staff, db),
        **approved_context(staff, db),
        "requested_document_labels": DOCUMENT_LABELS,
        **volunteer_context(staff, db)
    }
    
    return templates.TemplateResponse(request, "users_dashboard.html", context)

@router.get("/backend-dashboard/guardians")
async def get_backend_guardians(
    db: Session = Depends(get_db)
):
    """Get all guardians for backend monitoring (staff only)"""
    from model.database_models import Guardian
    
    guardians = db.query(Guardian).all()
    
    return [
        {
            "id": guardian.id,
            "user_id": guardian.user_id,
            "is_approved": guardian.is_approved,
            "is_available": guardian.is_available,
            "total_responses": guardian.total_responses,
            "successful_responses": guardian.successful_responses,
            "created_at": guardian.created_at.isoformat()
        }
        for guardian in guardians
    ]

@router.get("/backend-dashboard/incoming-reports", response_class=HTMLResponse)
async def get_incoming_reports(
    request: Request,
    db: Session = Depends(get_db)
):
    """Show all incidents in incoming reports view"""
    from model.database_models import Incident, Guardian, User, IncidentStatus
    from sqlalchemy import desc
    
    # Get all incidents with guardian and user data
    incidents_with_details = []
    incidents = db.query(Incident).order_by(desc(Incident.created_at)).all()
    from services.severity import severity_view, report_sort_key
    
    for incident in incidents:
        incident_data = {
            "incident": incident,
            "assigned_guardian": None,
            "guardian_user": None,
            "creator": None,
            "severity": severity_view(incident),
        }
        
        # Get assigned guardian details
        if incident.assigned_guardian_id:
            guardian = db.query(Guardian).filter(Guardian.id == incident.assigned_guardian_id).first()
            if guardian:
                incident_data["assigned_guardian"] = guardian
                guardian_user = db.query(User).filter(User.id == guardian.user_id).first()
                incident_data["guardian_user"] = guardian_user
        
        # Get creator details
        if incident.creator_id:
            creator = db.query(User).filter(User.id == incident.creator_id).first()
            incident_data["creator"] = creator
        
        incidents_with_details.append(incident_data)
    
    # Open incidents first, by severity level then score, newest first inside a level.
    # Closed incidents follow, newest first. Nothing is hidden because of a low score.
    incidents_with_details.sort(key=lambda d: report_sort_key(d["incident"], d["severity"]))

    # Get available guardians for assignment
    available_guardians_query = db.query(Guardian).join(User).filter(
        Guardian.is_approved == True,
        Guardian.is_available == True
    ).all()
    
    available_guardians = []
    for guardian in available_guardians_query:
        guardian_user = db.query(User).filter(User.id == guardian.user_id).first()
        available_guardians.append({
            "guardian": guardian,
            "user": guardian_user
        })
    
    # System stats for header
    total_incidents = len(incidents)
    active_incidents = len([i for i in incidents if i.status == IncidentStatus.ACTIVE])
    in_progress_incidents = len([i for i in incidents if i.status == IncidentStatus.IN_PROGRESS])
    
    return templates.TemplateResponse(
        request,
        "incoming_reports.html",
        {
            "incidents_with_details": incidents_with_details,
            "available_guardians": available_guardians,
            "stats": {
                "total_incidents": total_incidents,
                "active_incidents": active_incidents,
                "in_progress_incidents": in_progress_incidents
            }
        }
    )

@router.post("/backend-dashboard/assign-guardian")
async def assign_guardian_to_incident(
    incident_id: int = Form(...),
    guardian_id: int = Form(...),
    db: Session = Depends(get_db)
):
    """Assign a guardian to an incident"""
    from model.database_models import Incident, Guardian, IncidentStatus
    
    # Get the incident
    incident = db.query(Incident).filter(Incident.id == incident_id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
    
    # Get the guardian
    guardian = db.query(Guardian).filter(Guardian.id == guardian_id).first()
    if not guardian:
        raise HTTPException(status_code=404, detail="Guardian not found")
    
    # Check if guardian is available
    if not guardian.is_available or not guardian.is_approved:
        raise HTTPException(status_code=400, detail="Guardian is not available or not approved")
    
    # Assign guardian to incident
    incident.assigned_guardian_id = guardian_id
    incident.status = IncidentStatus.IN_PROGRESS
    
    # Mark guardian as busy
    guardian.is_available = False
    
    db.commit()
    
    return {"message": "Guardian assigned successfully", "incident_id": incident_id, "guardian_id": guardian_id}

@router.post("/backend-dashboard/unassign-guardian")
async def unassign_guardian_from_incident(
    incident_id: int = Form(...),
    db: Session = Depends(get_db)
):
    """Remove guardian assignment from incident"""
    from model.database_models import Incident, Guardian, IncidentStatus
    
    # Get the incident
    incident = db.query(Incident).filter(Incident.id == incident_id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
    
    # If guardian is assigned, make them available again
    if incident.assigned_guardian_id:
        guardian = db.query(Guardian).filter(Guardian.id == incident.assigned_guardian_id).first()
        if guardian:
            guardian.is_available = True
    
    # Remove assignment
    incident.assigned_guardian_id = None
    incident.status = IncidentStatus.ACTIVE
    
    db.commit()
    
    return {"message": "Guardian unassigned successfully", "incident_id": incident_id}

@router.get("/backend-dashboard/incident/{incident_id}")
async def get_incident_details(
    incident_id: int,
    db: Session = Depends(get_db)
):
    """Get complete incident details including all related information"""
    from model.database_models import Incident, Guardian, User, GuardianResponse, IncidentStatus
    
    # Get incident with all related data
    incident = db.query(Incident).filter(Incident.id == incident_id).first()
    if not incident:
        raise HTTPException(status_code=404, detail="Incident not found")
    
    # Get creator details if exists
    creator = None
    if incident.creator_id:
        creator = db.query(User).filter(User.id == incident.creator_id).first()
    
    # Get assigned guardian details if exists
    assigned_guardian = None
    guardian_user = None
    if incident.assigned_guardian_id:
        assigned_guardian = db.query(Guardian).filter(Guardian.id == incident.assigned_guardian_id).first()
        if assigned_guardian:
            guardian_user = db.query(User).filter(User.id == assigned_guardian.user_id).first()
    
    # Road route from the assigned guardian to the incident, only while the guardian is on the way
    # (incident in progress, a stored position, and no ARRIVED or COMPLETED response yet).
    # The lookup can wait on the network, so it runs in a worker thread.
    route = None
    if (
        assigned_guardian is not None
        and incident.status == IncidentStatus.IN_PROGRESS
        and assigned_guardian.current_lat is not None
        and assigned_guardian.current_lng is not None
    ):
        latest = (
            db.query(GuardianResponse)
            .filter(GuardianResponse.incident_id == incident.id, GuardianResponse.guardian_id == assigned_guardian.id)
            .order_by(GuardianResponse.id.desc())
            .first()
        )
        if latest is None or latest.response_type == "ACCEPTED":
            route = await run_in_threadpool(
                road_route, assigned_guardian.current_lat, assigned_guardian.current_lng, incident.latitude, incident.longitude
            )

    # Prepare response data
    incident_details = {
        "incident": {
            "id": incident.id,
            "external_id": incident.external_id,
            "type": incident.type.value,
            "status": incident.status.value,
            "latitude": incident.latitude,
            "longitude": incident.longitude,
            "source": incident.source,
            "description": incident.description,
            "notes": incident.notes,
            "sender_phone": incident.sender_phone,
            "estimated_response_time": incident.estimated_response_time,
            "actual_response_time": incident.actual_response_time,
            "created_at": incident.created_at.isoformat(),
            "updated_at": incident.updated_at.isoformat() if incident.updated_at else None,
            "resolved_at": incident.resolved_at.isoformat() if incident.resolved_at else None
        },
        "creator": {
            "id": creator.id,
            "name": creator.name,
            "email": creator.email,
            "phone_number": creator.phone_number,
            "age": creator.age,
            "nid": creator.nid,
            "role": creator.role.value
        } if creator else None,
        "assigned_guardian": {
            "guardian_id": assigned_guardian.id,
            "latitude": assigned_guardian.current_lat,
            "longitude": assigned_guardian.current_lng,
            "position_updated_at": assigned_guardian.last_location_update.isoformat() if assigned_guardian.last_location_update else None,
            "certificate_type": assigned_guardian.certificate_type,
            "is_available": assigned_guardian.is_available,
            "total_responses": assigned_guardian.total_responses,
            "successful_responses": assigned_guardian.successful_responses,
            "average_response_time": assigned_guardian.average_response_time,
            "route": route,
            "user": {
                "id": guardian_user.id,
                "name": guardian_user.name,
                "email": guardian_user.email,
                "phone_number": guardian_user.phone_number,
                "age": guardian_user.age
            } if guardian_user else None
        } if assigned_guardian else None
    }
    
    return incident_details
