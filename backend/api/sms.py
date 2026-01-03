from fastapi import APIRouter
from model.sms import SMSPayload
from services.decoder import decode_sms
from services.dispatcher import handle_incident

router = APIRouter()

@router.post("/ingress")
def sms_ingress(
    payload: SMSPayload
):

    ## sms  forwarded by android gateway

    incident = decode_sms(payload.body, source="SMS")
    handle_incident(incident)

    return {
        "status": "received",
        "source": "sms",
        "incident_id": incident.id
    }
