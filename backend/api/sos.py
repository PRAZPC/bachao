from fastapi import APIRouter, Depends
from backend.model.sos import SOSRequest
from backend.core.security import verify_api_key
from backend.services.dispatcher import handle_incident
from backend.model.incident import Incident

router = APIRouter()

@router.post("/")
def create_sos(
    payload: SOSRequest,
    auth=Depends(verify_api_key)
):

    incident = Incident(
        type=payload.type,
        lat=payload.lat,
        lng=payload.lng,
        source="APP"
    )

    handle_incident(incident)
    print(incident)
    print(incident.id)
    return {
        "status": "created",
        "incident_id": incident.id
    }
