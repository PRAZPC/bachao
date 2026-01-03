from fastapi import APIRouter, Depends
from backend.model.sms import SMSPayload
from backend.core.security import verify_api_key
from backend.services.decoder import decode_sms
from backend.services.dispatcher import handle_incident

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
