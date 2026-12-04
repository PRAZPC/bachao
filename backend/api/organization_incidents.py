from fastapi import APIRouter, Depends, Form, HTTPException
from sqlalchemy.orm import Session
from core.database import get_db
from core.auth import get_current_user
from model.database_models import User, Incident, IncidentStatus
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
    db: Session = Depends(get_db)
):
    """What the signed-in member may do in an emergency (the app uses it to choose its screen and actions)"""
    for org, abilities in ability_service.member_abilities(current_user.id, db):
        if "receive_alerts" not in abilities:
            continue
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
    db: Session = Depends(get_db)
):
    """Active incidents the member's organization may see (needs the receive-alerts ability)"""
    for org, abilities in ability_service.member_abilities(current_user.id, db):
        if "receive_alerts" not in abilities:
            continue
        types = abilities["receive_alerts"].get("incident_types") or []
        with_details = "view_incident_details" in abilities
        rows = (db.query(Incident)
                .filter(Incident.status.in_([IncidentStatus.ACTIVE, IncidentStatus.IN_PROGRESS]))
                .order_by(Incident.id.desc()).limit(200).all())
        items = [_incident_item(i, with_details) for i in rows if not types or i.type.value in types][:50]
        return {"organization": {"id": org.id, "name": org.name}, "incidents": items}
    raise HTTPException(status_code=403, detail="Your organization role cannot receive alerts")


@router.post("/incidents/{incident_id}/status")
def change_incident_status(
    incident_id: int,
    status: str = Form(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Set an incident's status (needs the update-status and receive-alerts abilities)"""
    incident = IncidentService.get_incident_by_id(incident_id, db)
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found")
    chosen = None
    for org, abilities in ability_service.member_abilities(current_user.id, db):
        if "update_incident_status" not in abilities or "receive_alerts" not in abilities:
            continue
        types = abilities["receive_alerts"].get("incident_types") or []
        if types and incident.type.value not in types:
            continue
        chosen = (org, abilities)
        break
    if chosen is None:
        raise HTTPException(status_code=403, detail="Your organization cannot update this incident")
    if status not in SETTABLE_STATUSES:
        raise HTTPException(status_code=400, detail="Status must be one of: " + ", ".join(SETTABLE_STATUSES))
    org, abilities = chosen
    if status not in abilities["update_incident_status"].get("allowed_statuses", []):
        raise HTTPException(status_code=403, detail="Your organization may not set that status")
    IncidentService.update_incident_status(incident.id, SETTABLE_STATUSES[status], db)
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
