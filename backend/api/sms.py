import logging
import threading

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from model.sms import SMSPayload
from services.decoder import decode_sms
from services.sms_intake import clean_sender, find_repeat, find_owned_receipt, phone_variants, reference_note
from services.incident_service import IncidentService
from services.user_service import UserService
from core.auth import get_current_user
from model.database_models import User
from core.database import get_db
from core.sms_auth import require_gateway_secret
from ws.incidents import manager as incident_ws
from ws.guardians import manager as guardian_ws
from ws.publish import publish
from services.guardian_service import GuardianService
from services.organization_alerts import notify_organizations
from services.severity import score_and_escalate

router = APIRouter()
logger = logging.getLogger("bachao.sms")

# One text may arrive twice at the same moment: check for a repeat and store the incident as one step.
_intake_lock = threading.Lock()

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
    
    # Link a registered user. Only the sender reported by the gateway is trusted for this.
    creator_id = None
    for number in phone_variants(clean_sender(payload.sender)):
        user = UserService.get_user_by_phone(number, db)
        if user:
            creator_id = user.id
            break

    # A forwarding app may deliver the same text again: answer with the first incident.
    sender = clean_sender(payload.sender or incident_data.sender)
    note = reference_note(payload.body)
    with _intake_lock:
        repeat = find_repeat(db, note, sender, incident_data)
        if repeat:
            logger.info("SMS ingress: repeated delivery for incident %s ignored", repeat.external_id)
            return {
                "status": "duplicate",
                "source": "sms",
                "incident_id": repeat.external_id,
                "database_id": repeat.id
            }

        # Create incident in database
        incident = IncidentService.create_incident(
            incident_type=incident_data.type,
            latitude=incident_data.lat,
            longitude=incident_data.lng,
            source=incident_data.source,
            creator_id=creator_id,
            sender_phone=sender,
            description=note,
            sub_type=incident_data.sub_type,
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

    notify_organizations(incident, db)

    # Severity and, for a critical one, escalation. Never raises.
    score_and_escalate(db, incident)

    logger.info("SMS ingress: incident %s created, type %s, %d guardian(s) notified",
                incident.external_id, incident.type.value, len(guardians))

    return {
        "status": "received",
        "source": "sms",
        "incident_id": incident.external_id,
        "database_id": incident.id
    }


@router.post("/receipt")
def get_sms_receipt(
    payload: SMSPayload,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Look up an existing gateway incident for the signed-in reporter."""
    try:
        data = decode_sms(payload.body, source="SMS")
    except ValueError:
        raise HTTPException(status_code=422, detail="Invalid emergency SMS packet")

    reference = find_owned_receipt(db, current_user.id, reference_note(payload.body), data)
    if reference is None:
        return {"status": "unconfirmed"}
    return {"status": "received", "reference": reference}
