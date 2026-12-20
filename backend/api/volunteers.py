import logging
import os
import uuid
from typing import Optional
from fastapi import APIRouter, File, UploadFile, Form, HTTPException, Depends
from sqlalchemy.orm import Session
from core.database import get_db
from core.auth import get_current_user
from model.database_models import User
from services.volunteer_service import VolunteerService, VolunteerError, clean_volunteer_details
from api.organizations import read_document_image

from services.application_documents import status_details

router = APIRouter()

# The folder is created when the first photo arrives, not at import.
VOLUNTEER_DOCUMENT_DIR = "uploads/volunteer_documents"


def serialize_volunteer(application) -> dict:
    data = {
        "id": application.id,
        "stage": application.stage.value,
        "license_number": application.license_number,
        "specialization": application.specialization,
        "years_of_experience": application.years_of_experience,
        "organization_name": application.organization_name,
        "created_at": application.created_at.isoformat() if application.created_at else None,
    }
    if application.rejection_reason:
        data["rejection_reason"] = application.rejection_reason
    return data


def _refuse(error: VolunteerError):
    raise HTTPException(status_code=error.status_code, detail=error.message)


@router.post('/register')
async def register_volunteer(
    license_number: str = Form(...),
    specialization: str = Form(...),
    years_of_experience: Optional[str] = Form(None),
    organization_name: Optional[str] = Form(None),
    contact_phone: Optional[str] = Form(None),
    profile_photo: Optional[UploadFile] = File(None),
    medical_id: Optional[UploadFile] = File(None),
    police_id: Optional[UploadFile] = File(None),
    certifications: Optional[UploadFile] = File(None),
    additional_cert_1: Optional[UploadFile] = File(None),
    additional_cert_2: Optional[UploadFile] = File(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Apply to be a volunteer; staff verify and approve it. The profile photo is required, the other photos are optional"""
    try:
        details = clean_volunteer_details(
            license_number, specialization, years_of_experience, organization_name, contact_phone
        )
    except VolunteerError as e:
        _refuse(e)
    uploads = {
        "profile_photo": profile_photo, "medical_id": medical_id, "police_id": police_id,
        "certifications": certifications, "additional_cert_1": additional_cert_1,
        "additional_cert_2": additional_cert_2,
    }
    if uploads["profile_photo"] is None:
        raise HTTPException(status_code=400, detail="Profile photo is required")
    # Every photo is checked before anything is written.
    images = []
    for slot, upload in uploads.items():
        if upload is None:
            continue
        data, extension = await read_document_image(upload)
        images.append((slot, data, extension))
    os.makedirs(VOLUNTEER_DOCUMENT_DIR, exist_ok=True)
    written = []
    saved = False
    try:
        files = []
        for slot, data, extension in images:
            name = "%s.%s" % (uuid.uuid4(), extension)
            path = os.path.join(VOLUNTEER_DOCUMENT_DIR, name)
            with open(path, "wb") as buffer:
                buffer.write(data)
            written.append(path)
            files.append((slot, name))
        application = VolunteerService.create(current_user.id, details, files, db)
        saved = True
        return {
            "message": "Volunteer application submitted",
            "volunteer_id": application.id,
            "stage": application.stage.value,
        }
    except VolunteerError as e:
        _refuse(e)
    except Exception:
        logging.getLogger("bachao.api").exception("Unhandled error during volunteer registration")
        raise HTTPException(status_code=500, detail="Internal server error")
    finally:
        # No application, no stored files.
        if not saved:
            for path in written:
                if os.path.exists(path):
                    os.remove(path)


@router.get('/mine')
def get_my_volunteer(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """The signed-in user's latest volunteer application, or null"""
    application = VolunteerService.get_for_user(current_user.id, db)
    data = serialize_volunteer(application) if application else None
    if data is not None:
        data["document_request"] = status_details(db, "volunteer", application.id)
    return {"volunteer": data}
