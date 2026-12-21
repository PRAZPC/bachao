import logging
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, File, UploadFile, Form, HTTPException, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from typing import Dict, Literal, Optional
from sqlalchemy import func, or_
from services.guardian_service import DEFAULT_DISPATCH_RADIUS_KM, GuardianService
from services import guardian_credentials, responder_details
from services.incident_service import GuardianResponseService, GuardianResponseError, IncidentService
from ws.incidents import manager as incident_ws
from ws.guardians import manager as guardian_ws
from ws.publish import publish
from services.guardian_tracking import STALE_AFTER_S, record_tracking, valid_position, apply_guardian_location, position_age_s
from services.routing import road_route
from services.severity import ESCALATION_RADIUS_KM
from core.database import get_db
from core.auth import get_current_user
from model.database_models import GuardianResponse, Incident, IncidentStatus, User, UserRole
import os
import uuid

from services.application_documents import status_details, DocumentRequestError

router = APIRouter()

# Create uploads directory for guardian certificates
CERT_UPLOAD_DIR = "uploads/certificates"
os.makedirs(CERT_UPLOAD_DIR, exist_ok=True)

MAX_CERTIFICATE_BYTES = 5 * 1024 * 1024
MAX_CERTIFICATE_TYPE_LENGTH = 50
IMAGE_SIGNATURES = ((b"\xff\xd8\xff", "jpg"), (b"\x89PNG\r\n\x1a\n", "png"))

def clean_guardian_field(value, label: str, max_len: int):
    """An optional text field of the application: trimmed, empty means not given, too long is a 400"""
    value = (value or "").strip()
    if len(value) > max_len:
        raise HTTPException(status_code=400, detail="%s must be at most %d characters" % (label, max_len))
    return value or None

async def read_certificate_image(file: UploadFile):
    """Return (bytes, extension) for a JPEG or PNG within the size limit, otherwise raise 400"""
    if file.content_type not in ("image/jpeg", "image/png", "image/jpg"):
        raise HTTPException(status_code=400, detail="Certificate photo must be a JPEG or PNG image")
    data = await file.read(MAX_CERTIFICATE_BYTES + 1)
    if len(data) > MAX_CERTIFICATE_BYTES:
        raise HTTPException(status_code=400, detail="Certificate photo must be 5 MB or smaller")
    for signature, extension in IMAGE_SIGNATURES:
        if data.startswith(signature):
            return data, extension
    raise HTTPException(status_code=400, detail="Certificate photo must be a JPEG or PNG image")

@router.post('/register')
async def register_guardian(
        certificate_type: str = Form(...),
        certificate_photo: UploadFile = File(...),
        organization_name: Optional[str] = Form(None),
        zone: Optional[str] = Form(None),
        shift_preference: Optional[str] = Form(None),
        specialization: Optional[str] = Form(None),
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db)
):
    """Apply to become a guardian (requires completed user registration)"""
    certificate_type = certificate_type.strip()
    if not certificate_type or len(certificate_type) > MAX_CERTIFICATE_TYPE_LENGTH:
        raise HTTPException(status_code=400, detail="Certificate type must be 1 to 50 characters")
    details = {
        "organization_name": clean_guardian_field(organization_name, "Organization", 200),
        "zone": clean_guardian_field(zone, "Zone", 200),
        "shift_preference": clean_guardian_field(shift_preference, "Shift preference", 100),
        "specialization": clean_guardian_field(specialization, "Specialization", 300),
    }
    existing = GuardianService.get_guardian_by_user_id(current_user.id, db)
    if existing and (existing.is_approved or not existing.rejection_reason):
        raise HTTPException(status_code=400, detail="User is already a guardian")

    data, extension = await read_certificate_image(certificate_photo)
    certificate_path = os.path.join(CERT_UPLOAD_DIR, f"{uuid.uuid4()}.{extension}")
    saved = False
    try:
        with open(certificate_path, "wb") as buffer:
            buffer.write(data)
        if existing:
            guardian, previous_photo = GuardianService.resubmit_guardian(
                existing.id, current_user.id, certificate_type, certificate_path, db, details,
            )
        else:
            guardian = GuardianService.create_guardian(
                user_id=current_user.id, certificate_type=certificate_type, certificate_photo_path=certificate_path,
                db=db, details=details,
            )
            previous_photo = None
        saved = True
        if previous_photo:
            try:
                os.remove(os.path.join(CERT_UPLOAD_DIR, os.path.basename(previous_photo.replace("\\", "/"))))
            except OSError:
                logging.getLogger("bachao.api").warning("Could not remove the previous Guardian certificate")
        return {
            "message": "Guardian registration submitted successfully",
            "guardian_id": guardian.id,
            "status": "pending_approval",
            "certificate_type": guardian.certificate_type
        }
    except DocumentRequestError as exc:
        db.rollback()
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logging.getLogger("bachao.api").exception("Unhandled error during guardian registration")
        raise HTTPException(status_code=500, detail="Internal server error")
    finally:
        # No application, no stored file.
        if not saved and os.path.exists(certificate_path):
            os.remove(certificate_path)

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
        "zone": guardian.zone,
        "alert_radius_km": guardian.alert_radius_km,
        "average_reply_minutes_30d": recent_guardian_reply_minutes(guardian.id, db) if guardian.is_approved else None,
        "is_available": guardian.is_available,
        "is_approved": guardian.is_approved,
        "total_responses": guardian.total_responses,
        "successful_responses": guardian.successful_responses,
        "application_status": "approved" if guardian.is_approved else "rejected" if guardian.rejection_reason else "pending_approval",
        "rejection_reason": guardian.rejection_reason,
        "document_request": None if guardian.rejection_reason else status_details(db, "guardian", guardian.id, guardian.created_at),
        "created_at": guardian.created_at.isoformat()
    }

def recent_guardian_reply_minutes(guardian_id: int, db: Session):
    """Average time from report creation to the guardian's first acceptance per report."""
    cutoff = datetime.now(timezone.utc) - timedelta(days=30)
    replies = (db.query(Incident.created_at, func.min(GuardianResponse.response_time))
               .join(GuardianResponse, GuardianResponse.incident_id == Incident.id)
               .filter(GuardianResponse.guardian_id == guardian_id,
                       GuardianResponse.response_type == "ACCEPTED",
                       GuardianResponse.response_time >= cutoff,
                       GuardianResponse.response_time >= Incident.created_at)
               .group_by(Incident.id, Incident.created_at).all())
    if not replies:
        return None
    minutes = [(accepted.replace(tzinfo=accepted.tzinfo or timezone.utc) - created.replace(tzinfo=created.tzinfo or timezone.utc)).total_seconds() / 60 for created, accepted in replies]
    return round(sum(minutes) / len(minutes), 1)


class AlertRadiusRequest(BaseModel):
    radius_km: Literal[1, 2, 5] | None


@router.put('/alert-radius')
def update_alert_radius(
    settings: AlertRadiusRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    guardian = GuardianService.get_guardian_by_user_id(current_user.id, db)
    if not guardian or not guardian.is_approved:
        raise HTTPException(status_code=403, detail="Only approved guardians can update their alert radius")
    guardian.alert_radius_km = settings.radius_km
    db.commit()
    return {"alert_radius_km": guardian.alert_radius_km}


def approved_guardian(db: Session, user: User):
    guardian = GuardianService.get_guardian_by_user_id(user.id, db)
    if not guardian or not guardian.is_approved:
        raise HTTPException(status_code=403, detail="Only approved guardians can manage credentials")
    return guardian


@router.get('/credentials')
def list_credentials(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    from model.database_models import GuardianCredential

    guardian = approved_guardian(db, current_user)
    rows = db.query(GuardianCredential).filter(
        GuardianCredential.guardian_id == guardian.id, GuardianCredential.status != "removed",
    ).order_by(GuardianCredential.id.desc()).limit(guardian_credentials.LIMIT).all()
    return {"credentials": [guardian_credentials.serialize(row) for row in rows]}


@router.post('/credentials')
async def submit_credential(
    kind: str = Form(...), details: str = Form(...), request_key: str = Form(...),
    document: UploadFile = File(...),
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    guardian = approved_guardian(db, current_user)
    details = clean_guardian_field(details, "Credential details", 120)
    if kind not in guardian_credentials.KINDS or not details or not 12 <= len(request_key) <= 80:
        raise HTTPException(400, "Choose a credential type and enter its details")
    existing = guardian_credentials.submitted(guardian.id, request_key, db)
    if existing is not None:
        return guardian_credentials.serialize(existing)
    data, extension = await read_certificate_image(document)
    row = guardian_credentials.create(guardian.id, request_key, kind, details, data, extension, db)
    return guardian_credentials.serialize(row)


@router.delete('/credentials/{credential_id}')
def remove_credential(
    credential_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    guardian = approved_guardian(db, current_user)
    guardian_credentials.remove(guardian.id, credential_id, db)
    return {"id": credential_id}


PROFILE_NEARBY_RADIUS_KM = 2.0


class NearbyCountRequest(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


@router.post('/nearby-count')
def get_nearby_guardian_count(
    location: NearbyCountRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Report the aggregate only, using the same approved and available guardians as dispatch."""
    cutoff = datetime.now(timezone.utc) - timedelta(seconds=STALE_AFTER_S)
    guardians = GuardianService.find_nearest_guardians(
        round(location.latitude, 2), round(location.longitude, 2),
        limit=None, max_distance_km=PROFILE_NEARBY_RADIUS_KM,
        db=db, exclude_user_id=current_user.id, location_since=cutoff,
    )
    return {'count': len(guardians), 'radius_km': PROFILE_NEARBY_RADIUS_KM}


@router.get('/alert-preview')
def guardian_alert_preview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """One current response or a summary of nearby open alerts, without reporter details."""
    guardian = GuardianService.get_guardian_by_user_id(current_user.id, db)
    if guardian is None or not guardian.is_approved:
        raise HTTPException(status_code=403, detail="Guardian approval required")

    def item(incident, distance_km=None):
        return {"id": incident.id, "type": incident.type.value, "sub_type": incident.sub_type,
                "created_at": incident.created_at.isoformat(), "distance_km": distance_km}

    current = GuardianResponseService.get_current_alert(guardian.id, db)
    if current:
        return {"state": "assigned", "count": 0, "alert": item(current[0])}
    if not guardian.is_available:
        return {"state": "off_duty", "count": 0, "alert": None}

    lat, lng = guardian.current_lat, guardian.current_lng
    age = position_age_s(guardian.last_location_update)
    if age is None or age > STALE_AFTER_S or not valid_position(lat, lng) or (lat, lng) == (0, 0):
        return {"state": "location_needed", "count": 0, "alert": None}
    margin = (guardian.alert_radius_km or ESCALATION_RADIUS_KM) / 110
    declined = db.query(GuardianResponse.incident_id).filter(
        GuardianResponse.guardian_id == guardian.id, GuardianResponse.response_type == "DECLINED",
    )
    candidates = (db.query(Incident.id, Incident.type, Incident.created_at, Incident.latitude,
                           Incident.longitude, Incident.escalated_at, Incident.sub_type)
                  .filter(Incident.status == IncidentStatus.ACTIVE, Incident.assigned_guardian_id.is_(None),
                          or_(Incident.creator_id.is_(None), Incident.creator_id != current_user.id),
                          Incident.latitude.between(lat - margin, lat + margin),
                          ~Incident.id.in_(declined))
                  .order_by(Incident.created_at.desc(), Incident.id.desc()))
    count, newest = 0, None
    for incident in candidates:
        if not valid_position(incident.latitude, incident.longitude):
            continue
        km = GuardianService.calculate_distance(lat, lng, incident.latitude, incident.longitude)
        dispatch_radius = ESCALATION_RADIUS_KM if incident.escalated_at else DEFAULT_DISPATCH_RADIUS_KM
        if km <= min(dispatch_radius, guardian.alert_radius_km or dispatch_radius):
            count += 1
            if newest is None:
                newest = item(incident, round(km, 1))
    return {"state": "ready", "count": count, "alert": newest}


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
    # The road route from the guardian's stored position to the alert, only while on the way.
    route = None
    if stage == "ACCEPTED" and guardian.current_lat is not None and guardian.current_lng is not None:
        route = road_route(guardian.current_lat, guardian.current_lng, incident.latitude, incident.longitude)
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
            "route": route,
        }
    }

@router.get("/response-details/{incident_id}")
def get_response_details(
    incident_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    return responder_details.get_mine(incident_id, current_user, db)


@router.put("/response-details/{incident_id}")
def save_response_details(
    incident_id: int, body: responder_details.ResponseDetailsInput,
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    return responder_details.save(incident_id, body, current_user, db)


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
def update_location(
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
        guardian, previous = apply_guardian_location(guardian, latitude, longitude, db)
        
        tracking = record_tracking(guardian, previous, db)
        return {
            "message": "Location updated successfully",
            "latitude": guardian.current_lat,
            "longitude": guardian.current_lng,
            "last_update": guardian.last_location_update.isoformat(),
            "next_update_in_s": tracking["next_update_in_s"],
            "tracking": tracking["tracking"]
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
        
    except DocumentRequestError as e:
        raise HTTPException(status_code=e.status_code, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
