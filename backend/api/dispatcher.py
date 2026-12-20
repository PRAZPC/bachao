from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from services.incident_service import IncidentService
from core.database import get_db
from core.auth import get_current_user
from model.database_models import User, UserRole
from core.location_confidence import location_fields
from services.severity import severity_fields
from services.guardian_service import GuardianService

router = APIRouter()


def _require_approved_guardian(user: User, db: Session):
    """The GUARDIAN role only counts together with an approved guardian record."""
    guardian = GuardianService.get_guardian_by_user_id(user.id, db)
    if guardian is None or not guardian.is_approved:
        raise HTTPException(status_code=403, detail="Guardian not approved")

@router.get("/incidents")
def list_incidents(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get all incidents (requires authentication)"""
    
    # Only dispatchers and admins can view all incidents
    if current_user.role in [UserRole.DISPATCHER, UserRole.ADMIN]:
        incidents = IncidentService.get_all_incidents(db)
    elif current_user.role == UserRole.GUARDIAN:
        # Guardians can see active incidents
        _require_approved_guardian(current_user, db)
        incidents = IncidentService.get_active_incidents(db)
    else:
        # Regular users can only see their own incidents
        incidents = IncidentService.get_incidents_for_user(current_user.id, db)
    
    show_reporter = current_user.role != UserRole.GUARDIAN
    return [
        {
            "id": incident.id,
            "external_id": incident.external_id,
            "type": incident.type.value,
            "latitude": incident.latitude,
            "longitude": incident.longitude,
            "source": incident.source,
            "status": incident.status.value,
            "creator": incident.creator.name if show_reporter and incident.creator else None,
            "sender_phone": incident.sender_phone if show_reporter else None,
            "created_at": incident.created_at.isoformat(),
            "updated_at": incident.updated_at.isoformat() if incident.updated_at else None,
            **location_fields(incident),
            **severity_fields(incident)
        }
        for incident in incidents
    ]

@router.get("/incidents/active")
def list_active_incidents(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get active incidents (requires authentication)"""
    # Same visibility rules as /incidents, limited to active incidents.
    if current_user.role == UserRole.GUARDIAN:
        _require_approved_guardian(current_user, db)
    if current_user.role in [UserRole.DISPATCHER, UserRole.ADMIN, UserRole.GUARDIAN]:
        incidents = IncidentService.get_active_incidents(db)
    else:
        # Regular users only see their own incidents that are still active
        active_ids = {i.id for i in IncidentService.get_active_incidents(db)}
        incidents = [
            i for i in IncidentService.get_incidents_for_user(current_user.id, db)
            if i.id in active_ids
        ]
    
    show_reporter = current_user.role != UserRole.GUARDIAN
    if not show_reporter:
        incidents = [incident for incident in incidents if incident.creator_id != current_user.id]
    return [
        {
            "id": incident.id,
            "external_id": incident.external_id,
            "type": incident.type.value,
            "latitude": incident.latitude,
            "longitude": incident.longitude,
            "source": incident.source,
            "creator": incident.creator.name if show_reporter and incident.creator else None,
            "created_at": incident.created_at.isoformat(),
            **location_fields(incident),
            **severity_fields(incident)
        }
        for incident in incidents
    ]
