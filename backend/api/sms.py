import logging

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from model.sms import SMSPayload
from services.decoder import decode_sms
from services.incident_service import IncidentService
from services.user_service import UserService
from core.database import get_db
from core.sms_auth import require_gateway_secret
from ws.incidents import manager as incident_ws
from ws.guardians import manager as guardian_ws
from ws.publish import publish
from services.guardian_service import GuardianService

router = APIRouter()
logger = logging.getLogger("bachao.sms")

@router.post("/ingress", dependencies=[Depends(require_gateway_secret)])
def sms_ingress(
    payload: SMSPayload,
    db: Session = Depends(get_db)
):
    """SMS ingress from Android gateway"""
    
    # Decode SMS to get incident data
    try:
        incident_data = decode_sms(payload.body, source="SMS")
    except ValueError:
        logger.warning("SMS ingress: rejected a message that is not a valid emergency SMS (%d characters)", len(payload.body))
        raise HTTPException(status_code=422, detail="Message is not a valid emergency SMS")
    
    # Check if sender is a registered user
    creator_id = None
    if payload.sender:
        user = UserService.get_user_by_phone(payload.sender, db)
        creator_id = user.id if user else None
    
    # Create incident in database
    incident = IncidentService.create_incident(
        incident_type=incident_data.type,
        latitude=incident_data.lat,
        longitude=incident_data.lng,
        source=incident_data.source,
        creator_id=creator_id,
        sender_phone=payload.sender or incident_data.sender,
        db=db
    )
    
    # Find nearest guardians
    guardians = GuardianService.find_nearest_guardians(
        incident.latitude, incident.longitude, db=db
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
            "status": incident.status.value,
            "created_at": incident.created_at.isoformat()
        },
        "guardians_notified": len(guardians)
    })
    
    publish(guardian_ws, {
        "event": "GUARDIANS_PINGED",
        "incident_id": incident.id,
        "incident": {
            "id": incident.id,
            "type": incident.type.value,
            "latitude": incident.latitude,
            "longitude": incident.longitude
        },
        "guardians": [{"id": g.id, "user_id": g.user_id} for g in guardians]
    })

    logger.info("SMS ingress: incident %s created, type %s, %d guardian(s) notified",
                incident.external_id, incident.type.value, len(guardians))

    return {
        "status": "received",
        "source": "sms",
        "incident_id": incident.external_id,
        "database_id": incident.id
    }
