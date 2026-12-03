import logging
from fastapi import APIRouter, File, UploadFile, Form, HTTPException, Depends
from sqlalchemy.orm import Session
from typing import Dict, Optional
from services.guardian_service import GuardianService
from services.incident_service import GuardianResponseService, GuardianResponseError, IncidentService
from ws.incidents import manager as incident_ws
from ws.guardians import manager as guardian_ws
from ws.publish import publish
from core.database import get_db
from core.auth import get_current_user
from model.database_models import User, UserRole
import os
import uuid
import shutil

router = APIRouter()

# Create uploads directory for guardian certificates
CERT_UPLOAD_DIR = "uploads/certificates"
os.makedirs(CERT_UPLOAD_DIR, exist_ok=True)

async def save_certificate_file(file: UploadFile) -> str:
    """Save uploaded certificate file"""
    file_extension = file.filename.split('.')[-1] if '.' in file.filename else ''
    unique_filename = f"{uuid.uuid4()}.{file_extension}"
    file_path = os.path.join(CERT_UPLOAD_DIR, unique_filename)
    
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    
    return file_path

@router.post('/register')
async def register_guardian(
        certificate_type: str = Form(...),
        certificate_photo: UploadFile = File(...),
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db)
):
    """Register user as a guardian (requires completed user registration)"""
    
    # Validate file type
    allowed_types = ["image/jpeg", "image/png", "image/jpg"]
    if certificate_photo.content_type not in allowed_types:
        raise HTTPException(
            status_code=400,
            detail="Certificate photo must be a JPEG or PNG image"
        )
    
    try:
        # Save certificate file
        certificate_path = await save_certificate_file(certificate_photo)
        
        # Create guardian profile
        guardian = GuardianService.create_guardian(
            user_id=current_user.id,
            certificate_type=certificate_type,
            certificate_photo_path=certificate_path,
            db=db
        )
        
        return {
            "message": "Guardian registration submitted successfully",
            "guardian_id": guardian.id,
            "status": "pending_approval",
            "certificate_type": guardian.certificate_type
        }
        
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logging.getLogger("bachao.api").exception("Unhandled error during guardian registration")
        raise HTTPException(status_code=500, detail="Internal server error")

@router.get('/profile')
async def get_guardian_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get current user's guardian profile"""
    guardian = GuardianService.get_guardian_by_user_id(current_user.id, db)
    
    if not guardian:
        raise HTTPException(status_code=404, detail="Guardian profile not found")
    
    return {
        "id": guardian.id,
        "certificate_type": guardian.certificate_type,
        "is_available": guardian.is_available,
        "is_approved": guardian.is_approved,
        "total_responses": guardian.total_responses,
        "successful_responses": guardian.successful_responses,
        "created_at": guardian.created_at.isoformat()
    }

@router.get('/my-alert')
def get_my_alert(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """The alert the signed-in guardian is working on, or null"""
    guardian = GuardianService.get_guardian_by_user_id(current_user.id, db)
    if not guardian:
        raise HTTPException(status_code=403, detail="User is not a registered guardian")
    if not guardian.is_approved:
        raise HTTPException(status_code=403, detail="Guardian not approved yet")

    current = GuardianResponseService.get_current_alert(guardian.id, db)
    if current is None:
        return {"alert": None}
    incident, stage, estimated_arrival = current
    return {
        "alert": {
            "id": incident.id,
            "external_id": incident.external_id,
            "type": incident.type.value,
            "latitude": incident.latitude,
            "longitude": incident.longitude,
            "creator": incident.creator.name if incident.creator else None,
            "created_at": incident.created_at.isoformat(),
            "stage": stage,
            "estimated_arrival_min": estimated_arrival,
        }
    }

@router.post('/respond/{incident_id}')
def respond_to_incident(
    incident_id: int,
    response_type: str = Form(...),  # "ACCEPTED", "DECLINED"
    estimated_arrival: Optional[int] = Form(None),  # minutes
    notes: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Guardian response to an incident"""
    
    # Check if user is an approved guardian
    guardian = GuardianService.get_guardian_by_user_id(current_user.id, db)
    if not guardian:
        raise HTTPException(status_code=403, detail="User is not a registered guardian")
    
    if not guardian.is_approved:
        raise HTTPException(status_code=403, detail="Guardian not approved yet")
    
    valid_responses = ["ACCEPTED", "DECLINED", "ARRIVED", "COMPLETED"]
    if response_type not in valid_responses:
        raise HTTPException(status_code=400, detail=f"Invalid response type. Valid: {valid_responses}")
    
    try:
        response = GuardianResponseService.create_response(
            incident_id=incident_id,
            guardian_id=guardian.id,
            response_type=response_type,
            estimated_arrival=estimated_arrival,
            response_lat=guardian.current_lat,
            response_lng=guardian.current_lng,
            notes=notes,
            db=db
        )
        
        incident = IncidentService.get_incident_by_id(incident_id, db)
        event = {
            "event": "GUARDIAN_RESPONDED",
            "response_type": response_type,
            "guardian_id": guardian.id,
            "estimated_arrival": estimated_arrival,
            "incident": {
                "id": incident.id,
                "external_id": incident.external_id,
                "status": incident.status.value,
            },
        }
        # Staff dashboards and other guardians see the change at once.
        publish(incident_ws, event)
        publish(guardian_ws, event)

        return {
            "message": f"Response '{response_type}' recorded successfully",
            "response_id": response.id,
            "incident_id": incident_id,
            "estimated_arrival": estimated_arrival
        }
        
    except GuardianResponseError as e:
        raise HTTPException(status_code=e.status_code, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.post('/location')
async def update_location(
    latitude: float = Form(...),
    longitude: float = Form(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Update guardian's current location"""
    
    guardian = GuardianService.get_guardian_by_user_id(current_user.id, db)
    if not guardian:
        raise HTTPException(status_code=403, detail="User is not a registered guardian")
    
    try:
        guardian = GuardianService.update_guardian_location(
            guardian.id, latitude, longitude, db
        )
        
        return {
            "message": "Location updated successfully",
            "latitude": guardian.current_lat,
            "longitude": guardian.current_lng,
            "last_update": guardian.last_location_update.isoformat()
        }
        
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.post('/availability')
async def set_availability(
    is_available: bool = Form(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Set guardian availability status"""
    
    guardian = GuardianService.get_guardian_by_user_id(current_user.id, db)
    if not guardian:
        raise HTTPException(status_code=403, detail="User is not a registered guardian")
    
    try:
        guardian = GuardianService.set_guardian_availability(
            guardian.id, is_available, db
        )
        
        return {
            "message": f"Availability set to {'available' if is_available else 'unavailable'}",
            "is_available": guardian.is_available
        }
        
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get('/pending')
async def get_pending_guardians(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get pending guardian applications (admin only)"""
    
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Admin access required")
    
    pending_guardians = GuardianService.get_pending_guardian_applications(db)
    
    return [
        {
            "id": guardian.id,
            "user_name": guardian.user.name,
            "user_email": guardian.user.email,
            "certificate_type": guardian.certificate_type,
            "created_at": guardian.created_at.isoformat()
        }
        for guardian in pending_guardians
    ]

@router.post('/approve/{guardian_id}')
async def approve_guardian(
    guardian_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Approve a guardian application (admin only)"""
    
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Admin access required")
    
    try:
        guardian = GuardianService.approve_guardian(guardian_id, db)
        
        return {
            "message": "Guardian approved successfully",
            "guardian_id": guardian.id,
            "user_name": guardian.user.name
        }
        
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))