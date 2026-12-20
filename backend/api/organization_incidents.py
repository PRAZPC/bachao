from fastapi import APIRouter, Depends, Form, HTTPException
from sqlalchemy.orm import Session
from core.database import get_db
from core.auth import get_current_user
from model.database_models import User, Incident, IncidentStatus, IncidentType, OrganizationIncidentAction
from services import ability_service
from services.incident_service import IncidentService
from ws.incidents import manager as incident_ws
from ws.publish import publish

router = APIRouter()

SETTABLE_STATUSES = {s.value: s for s in (IncidentStatus.IN_PROGRESS, IncidentStatus.RESOLVED, IncidentStatus.CANCELLED)}


def _incident_item(incident: Incident, with_details: bool) -> dict:
    item = {
        "id": incident.id,
        "external_id": incident.external_id,
        "type": incident.type.value,
        "status": incident.status.value,
        "latitude": incident.latitude,
        "longitude": incident.longitude,
        "location_confidence": incident.location_confidence,
        "search_radius_m": incident.search_radius_m,
        "created_at": incident.created_at.isoformat() if incident.created_at else None,
    }
    if with_details:
        item["description"] = incident.description
        item["reported_by"] = incident.creator.name if incident.creator else None
    return item


@router.get("/mine/abilities")
def my_abilities(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    organization_id: int | None = None,
):
    """What the signed-in member may do in an emergency (the app uses it to choose its screen and actions)"""
    acting = ability_service.acting_membership(current_user.id, db, organization_id)
    if acting is not None:
        org, abilities = acting
        can_update = "update_incident_status" in abilities
        allowed = abilities["update_incident_status"].get("allowed_statuses", []) if can_update else []
        return {
            "organization": {"id": org.id, "name": org.name},
            "can_receive_alerts": True,
            "can_view_details": "view_incident_details" in abilities,
            "can_update_status": can_update and bool(allowed),
            "allowed_statuses": [s for s in SETTABLE_STATUSES if s in allowed],
            "incident_types": abilities["receive_alerts"].get("incident_types") or [],
        }
    return {"organization": None, "can_receive_alerts": False, "can_view_details": False,
            "can_update_status": False, "allowed_statuses": [], "incident_types": []}


@router.get("/mine/incidents")
def list_my_incidents(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    organization_id: int | None = None,
):
    """Active incidents the member's organization may see (needs the receive-alerts ability)"""
    acting = ability_service.acting_membership(current_user.id, db, organization_id)
    if acting is not None:
        org, abilities = acting
        types = abilities["receive_alerts"].get("incident_types") or []
        with_details = "view_incident_details" in abilities
        active = db.query(Incident).filter(Incident.status.in_([IncidentStatus.ACTIVE, IncidentStatus.IN_PROGRESS]))
        if types:
            active = active.filter(Incident.type.in_([kind for kind in IncidentType if kind.value in types]))
        rows = active.order_by(Incident.id.desc()).limit(50).all()
        handled = (db.query(OrganizationIncidentAction.incident_id)
                   .filter(OrganizationIncidentAction.organization_id == org.id,
                           OrganizationIncidentAction.status == IncidentStatus.RESOLVED.value)
                   .distinct().count())
        return {
            "organization": {"id": org.id, "name": org.name},
            "incidents": [_incident_item(row, with_details) for row in rows],
            "active_count": active.count(),
            "handled_count": handled,
        }
    raise HTTPException(status_code=403, detail="Your organization role cannot receive alerts")


@router.post("/incidents/{incident_id}/status")
def change_incident_status(
    incident_id: int,
    status: str = Form(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    organization_id: int | None = None,
):
    """Set an incident's status (needs the update-status and receive-alerts abilities)"""
    acting = ability_service.acting_membership(current_user.id, db, organization_id)
    if acting is None or "update_incident_status" not in acting[1]:
        raise HTTPException(status_code=403, detail="Your organization cannot update incidents")
    org, abilities = acting
    incident = db.query(Incident).filter(Incident.id == incident_id).with_for_update().first()
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found")
    types = abilities["receive_alerts"].get("incident_types") or []
    if types and incident.type.value not in types:
        raise HTTPException(status_code=403, detail="Your organization cannot update this incident")
    if status not in SETTABLE_STATUSES:
        raise HTTPException(status_code=400, detail="Status must be one of: " + ", ".join(SETTABLE_STATUSES))
    if status not in abilities["update_incident_status"].get("allowed_statuses", []):
        raise HTTPException(status_code=403, detail="Your organization may not set that status")
    if incident.status == SETTABLE_STATUSES[status]:
        return {"incident_id": incident.id, "status": status}
    IncidentService.update_incident_status(incident.id, SETTABLE_STATUSES[status], db, commit=False)
    db.add(OrganizationIncidentAction(
        organization_id=org.id, incident_id=incident.id, actor_id=current_user.id, status=status,
    ))
    note = "Status set to %s by %s (user %d)" % (status, org.name, current_user.id)
    incident.notes = ((incident.notes + "\n") if incident.notes else "") + note
    db.commit()
    # Live event for staff on the existing staff channel
    publish(incident_ws, {
        "event": "INCIDENT_STATUS_CHANGED",
        "incident": {"id": incident.id, "external_id": incident.external_id,
                     "type": incident.type.value, "status": status},
        "changed_by": {"organization": org.name, "user_id": current_user.id},
    })
    return {"incident_id": incident.id, "status": status}
