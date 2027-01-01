from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.orm import Session
from model.sos import DispatchPreviewRequest, SOSRequest
from services.incident_service import IncidentService
from services.guardian_service import GuardianService
from core.database import get_db
from core.auth import get_current_user
from sqlalchemy import desc
from sqlalchemy.exc import IntegrityError
from model.database_models import User, UserRole, IncidentType, GuardianResponse, Incident, IncidentStatus
from ws.incidents import manager as incident_ws
from ws.guardians import manager as guardian_ws
from ws.publish import publish
from services.guardian_tracking import position_summary, reporter_position
from services.routing import reporter_road_route
from core.location_confidence import assess_location, location_fields
from services.organization_alerts import notify_organizations
from services.severity import score_and_escalate, severity_fields
from services.sub_types import normalize_sub_type
from services.reporter_activity import reporter_activity, reporter_alerts
from services.dispatch_preview import dispatch_preview
from services import responder_details

router = APIRouter()


def _existing_sos_response(incident, current_user: User):
    """Answer for a repeated request id: the incident that is already stored, nothing new is sent."""
    if incident.creator_id != current_user.id:
        raise HTTPException(status_code=409, detail="This request id is already used")
    return {
        "status": "created",
        "incident_id": incident.external_id,
        "database_id": incident.id,
        "guardians_notified": 0,
        "location": {
            "confidence": incident.location_confidence,
            "accuracy_m": incident.location_accuracy_m,
            "age_s": incident.location_age_s,
            "search_radius_m": incident.search_radius_m,
        },
        "duplicate": True,
    }

@router.post("/dispatch-preview")
def preview_dispatch(
    payload: DispatchPreviewRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return dispatch_preview(db, current_user.id, payload.type, payload.lat, payload.lng)


@router.post("")
@router.post("/", include_in_schema=False)
def create_sos(
    payload: SOSRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Create SOS incident from mobile app"""

    # A retry of the same press carries the same request_id: return what is already stored
    if payload.request_id:
        existing = IncidentService.get_incident_by_external_id(payload.request_id, db)
        if existing is not None:
            return _existing_sos_response(existing, current_user)

    # Location quality: how much to trust the position the app sent
    assessment = assess_location(payload.accuracy_m, payload.age_s)
    location_info = {
        "confidence": assessment["confidence"],
        "accuracy_m": assessment["accuracy_m"],
        "age_s": assessment["age_s"],
        "search_radius_m": assessment["search_radius_m"],
    }

    # Create incident in database
    try:
        incident = IncidentService.create_incident(
            incident_type=payload.type,
            latitude=payload.lat,
            longitude=payload.lng,
            source="APP",
            creator_id=current_user.id,
            description=(payload.description or "").strip() or f"SOS request from device: {payload.device_id}",
            sub_type=normalize_sub_type(payload.sub_type),
            location_accuracy_m=assessment["accuracy_m"],
            location_age_s=assessment["age_s"],
            location_confidence=assessment["confidence"],
            search_radius_m=assessment["search_radius_m"],
            external_id=payload.request_id,
            db=db
        )
    except IntegrityError:
        # Two copies of the same press arrived together: keep the one that won
        db.rollback()
        existing = IncidentService.get_incident_by_external_id(payload.request_id, db) if payload.request_id else None
        if existing is None:
            raise
        return _existing_sos_response(existing, current_user)
    except ValueError:
        raise HTTPException(
            status_code=422,
            detail="Unknown incident type. Expected one of: " + ", ".join(t.value for t in IncidentType),
        )
    
    # Find nearest guardians
    guardians = GuardianService.find_nearest_guardians(
        incident.latitude, incident.longitude, db=db, exclude_user_id=current_user.id
    )
    
    # Broadcast to WebSocket connections
    publish(incident_ws, {
        "event": "INCIDENT_CREATED",
        "incident": {
            "id": incident.id,
            "external_id": incident.external_id,
            "type": incident.type.value,
            "latitude": incident.latitude,
            "longitude": incident.longitude,
            "source": incident.source,
            "creator": current_user.name,
            "status": incident.status.value,
            "created_at": incident.created_at.isoformat()
        },
        "guardians_notified": len(guardians),
        "location": location_info
    })
    
    publish(guardian_ws, {
        "event": "GUARDIANS_PINGED",
        "incident_id": incident.id,
        "incident": {
            "id": incident.id,
            "type": incident.type.value,
            "latitude": incident.latitude,
            "longitude": incident.longitude,
            "creator": current_user.name
        },
        "guardians": [{"id": g.id, "user_id": g.user_id} for g in guardians],
        "location": location_info
    })

    notify_organizations(incident, db)

    # Severity and, for a critical one, escalation. Never raises, so the SOS is never delayed by it.
    score_and_escalate(db, incident)
    
    return {
        "status": "created",
        "incident_id": incident.external_id,
        "database_id": incident.id,
        "guardians_notified": len(guardians),
        "location": location_info
    }


def _guardian_summary(incident, db, share_position=False):
    """The guardian who took the alert: name, type, latest stage and the arrival estimate they gave."""
    guardian = incident.assigned_guardian
    if guardian is None:
        return None
    responses = (
        db.query(GuardianResponse)
        .filter(
            GuardianResponse.incident_id == incident.id,
            GuardianResponse.guardian_id == guardian.id,
        )
        .order_by(desc(GuardianResponse.id))
        .all()
    )
    accepted = next((r for r in responses if r.response_type == "ACCEPTED"), None)
    stage = responses[0].response_type if responses else None
    # Only the incident's own reporter gets the guardian's position and the road route to the alert.
    own = reporter_position(incident, guardian, stage) if share_position else {"latitude": None, "longitude": None, "minutes_away": None}
    route = (
        reporter_road_route(own["latitude"], own["longitude"], incident.latitude, incident.longitude)
        if own["latitude"] is not None else None
    )
    return {
        "name": guardian.user.name if guardian.user else None,
        "certificate_type": guardian.certificate_type,
        "verified": bool(guardian.is_approved),
        "stage": responses[0].response_type if responses else None,
        "estimated_arrival_min": accepted.estimated_arrival if accepted else None,
        **position_summary(incident, guardian, stage),
        **own,
        "route": route,
        **(responder_details.public_details(incident, guardian, accepted is not None, db) if share_position else {}),
    }


@router.get("/{external_id}/responder-contact")
def get_responder_contact(
    external_id: str, response: Response,
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    response.headers["Cache-Control"] = "no-store"
    return responder_details.get_phone_for_reporter(external_id, current_user, db)


@router.get("/active")
def get_active_reporter_sos(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Find the latest open app report owned by the signed-in reporter."""
    report = (
        db.query(Incident.external_id, Incident.type, Incident.status)
        .filter(
            Incident.creator_id == current_user.id,
            Incident.source == "APP",
            Incident.status.in_((IncidentStatus.ACTIVE, IncidentStatus.IN_PROGRESS)),
            Incident.external_id.isnot(None),
        )
        .order_by(Incident.created_at.desc(), Incident.id.desc())
        .first()
    )
    if report is None:
        return {"report": None}
    return {"report": {
        "reference": report.external_id,
        "type": report.type.value,
        "status": report.status.value,
    }}


@router.get("/activity")
def get_reporter_activity(
    limit: int = Query(20, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Read activity calculated from the signed-in reporter's own reports."""
    return reporter_activity(db, current_user.id, limit)


@router.get("/alerts")
def get_reporter_alerts(
    limit: int = Query(20, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Read recorded lifecycle updates for the reporter's own incidents."""
    return {"alerts": reporter_alerts(db, current_user.id, limit)}


@router.get("/{external_id}/status")
def get_sos_status(
    external_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """What happened to an alert. Only its creator, a dispatcher or an admin can read it."""
    incident = IncidentService.get_incident_by_external_id(external_id, db)
    is_staff = current_user.role in (UserRole.ADMIN, UserRole.DISPATCHER)
    is_creator = incident is not None and incident.creator_id is not None and incident.creator_id == current_user.id
    if incident is None or not (is_staff or is_creator):
        raise HTTPException(status_code=404, detail="Alert not found")
    return {
        "reference": incident.external_id,
        "type": incident.type.value,
        "status": incident.status.value,
        "created_at": incident.created_at.isoformat() if incident.created_at else None,
        "updated_at": incident.updated_at.isoformat() if incident.updated_at else None,
        "latitude": incident.latitude if is_creator else None,
        "longitude": incident.longitude if is_creator else None,
        **location_fields(incident),
        "severity_level": severity_fields(incident)["severity_level"],
        "guardian": _guardian_summary(incident, db, share_position=is_creator),
    }


@router.post("/{external_id}/safe")
def mark_sos_safe(
    external_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Close an app SOS when the reporter confirms they are safe."""
    incident, changed = IncidentService.close_reporter_sos(external_id, current_user.id, db)
    if incident is None:
        raise HTTPException(status_code=404, detail="Alert not found")

    status = incident.status.value
    if changed:
        publish(incident_ws, {
            "event": "INCIDENT_STATUS_CHANGED",
            "incident": {
                "id": incident.id,
                "external_id": incident.external_id,
                "type": incident.type.value,
                "status": status,
            },
            "changed_by": {"user_id": current_user.id},
        })

    if changed and incident.assigned_guardian is not None:
        publish(guardian_ws, {
            "event": "ASSIGNMENT_CLOSED",
            "incident_id": incident.id,
            "reason": "reporter_safe",
            "guardian_user_id": incident.assigned_guardian.user_id,
        })

    return {"reference": incident.external_id, "status": status}
