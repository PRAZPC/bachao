from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from model.sos import SOSRequest
from services.incident_service import IncidentService
from services.guardian_service import GuardianService
from core.database import get_db
from core.auth import get_current_user
from model.database_models import User
from ws.incidents import manager as incident_ws
from ws.guardians import manager as guardian_ws

router = APIRouter()

@router.post("/")
def create_sos(
    payload: SOSRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Create SOS incident from mobile app"""
    
    # Create incident in database
    incident = IncidentService.create_incident(
        incident_type=payload.type,
        latitude=payload.lat,
        longitude=payload.lng,
        source="APP",
        creator_id=current_user.id,
        description=f"SOS request from device: {payload.device_id}",
        db=db
    )
    
    # Find nearest guardians
    guardians = GuardianService.find_nearest_guardians(
        incident.latitude, incident.longitude, db=db
    )
    
    # Broadcast to WebSocket connections
    incident_ws.broadcast({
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
        "guardians_notified": len(guardians)
    })
    
    guardian_ws.broadcast({
        "event": "GUARDIANS_PINGED",
        "incident_id": incident.id,
        "incident": {
            "id": incident.id,
            "type": incident.type.value,
            "latitude": incident.latitude,
            "longitude": incident.longitude,
            "creator": current_user.name
        },
        "guardians": [{"id": g.id, "user_id": g.user_id} for g in guardians]
    })
    
    return {
        "status": "created",
        "incident_id": incident.external_id,
        "database_id": incident.id,
        "guardians_notified": len(guardians)
    }
