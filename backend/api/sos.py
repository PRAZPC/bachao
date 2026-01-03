from fastapi import APIRouter
from model.sos import SOSRequest
from services.dispatcher import handle_incident
from model.incident import Incident

router = APIRouter()

@router.post("/")
def create_sos(
    payload: SOSRequest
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
