from fastapi import APIRouter, Depends
from model.sms import SMSPayload
from core.security import verify_api_key
from services.decoder import decode_sms
from services.dispatcher import handle_incident

router = APIRouter()

@router.post("/ingress")
def sms_ingress(
    payload: SMSPayload,
    auth=Depends(verify_api_key)
):

    ## sms  forwarded by android gateway

    incident = decode_sms(payload.body, source="SMS")
    handle_incident(incident)

    return {
        "status": "received",
        "source": "sms",
        "incident_id": incident.id
    }
