import logging
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Form, File, UploadFile, HTTPException, Depends
from fastapi.security import HTTPBearer
from fastapi.responses import FileResponse
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from model.user import PhoneCodeRequest, PhoneVerification, BasicInfo, MedicalIdUpdate
from services.user_service import REGISTRATION_SESSION_LIFETIME, UserService
from core.database import get_db
from core.auth import get_current_user
from model.database_models import User
import os
import uuid
import shutil

from core.dev_otp import otp_matches, VERIFY_PHONE_OTP, LOGIN_OTP, REGISTER_STEP1_OTP
from core.phone import canonicalize_phone
from core.phone_codes import test_phone_codes
from api.emergency_contacts import router as emergency_contacts_router
from api.live_location import router as live_location_router

router = APIRouter()
router.include_router(emergency_contacts_router, prefix="/profile/contacts")
router.include_router(live_location_router, prefix="/location-shares")
security = HTTPBearer()

# Create uploads directory if it doesn't exist
UPLOAD_DIR = "uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)

async def registration_photo_extension(file: UploadFile, field_name: str) -> str:
    header = await file.read(8)
    await file.seek(0)
    if file.content_type == "image/png" and header == b"\x89PNG\r\n\x1a\n":
        return ".png"
    if file.content_type in ("image/jpeg", "image/jpg") and header.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    raise HTTPException(status_code=400, detail=f"{field_name} must be a JPEG or PNG image")


def save_registration_photo(file: UploadFile, directory: str, extension: str, paths: list[str]) -> str:
    directory = os.path.join(UPLOAD_DIR, directory)
    os.makedirs(directory, exist_ok=True)
    path = os.path.join(directory, f"{uuid.uuid4()}{extension}")
    with open(path, "xb") as output:
        paths.append(path)
        shutil.copyfileobj(file.file, output)
    return path


PHOTO_KINDS = {
    "photo": ("user_photo_path", "user_photos"),
    "citizenship_front": ("citizenship_front_path", "citizenship"),
    "citizenship_back": ("citizenship_back_path", "citizenship"),
}
IMAGE_TYPES = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png"}


def user_photo_response(user, kind: str):
    """Serve one stored image of a user. Only the file name of the stored path is used,
    so it cannot point outside the upload folder. Anything that is not a jpg or png is
    sent as a plain download, so an uploaded .html file can never render in a browser."""
    entry = PHOTO_KINDS.get(kind)
    if entry is None:
        raise HTTPException(status_code=404, detail="Photo not found")
    attr, folder = entry
    stored = getattr(user, attr, None)
    if not stored:
        raise HTTPException(status_code=404, detail="Photo not found")
    name = os.path.basename(stored.replace("\\", "/"))
    path = os.path.join(UPLOAD_DIR, folder, name)
    if not name or not os.path.isfile(path):
        raise HTTPException(status_code=404, detail="Photo not found")
    media_type = IMAGE_TYPES.get(os.path.splitext(name)[1].lower(), "application/octet-stream")
    return FileResponse(
        path,
        media_type=media_type,
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
    )

def start_registration(phone: str, db: Session) -> dict:
    expires_at = datetime.now(timezone.utc) + REGISTRATION_SESSION_LIFETIME
    return {
        "session_id": UserService.create_registration_session(phone, db, expires_at=expires_at),
        "session_expires_at": expires_at.isoformat(),
        "next_step": 2,
    }


@router.post("/phone-code")
async def request_phone_code(data: PhoneCodeRequest):
    return test_phone_codes.send(data.phone_number)


def verification_code_matches(data: PhoneVerification, development_code: int) -> bool:
    if data.challenge_id is not None:
        return test_phone_codes.verify(data.phone_number, data.challenge_id, data.otp)
    return otp_matches(data.otp, development_code)


@router.post("/register/step1")
async def register_step1(data: PhoneVerification, db: Session = Depends(get_db)):
    """Step 1: Phone number verification"""
    try:
        if not verification_code_matches(data, REGISTER_STEP1_OTP):
            raise HTTPException(status_code=400, detail="Invalid OTP")
        
        # Check if user already exists
        existing_user = UserService.get_user_by_phone(data.phone_number, db)
        if existing_user:
            # User exists, check if they're trying to login or re-register
            # For now, we'll treat this as a login attempt with valid OTP
            # You might want to add a flag to differentiate between login and registration
            raise HTTPException(
                status_code=409,  # Conflict
                detail="User already exists. Please use the login endpoint instead."
            )
        
        return {
            "message": "Phone number verified successfully",
            "is_new_user": True,
            **start_registration(data.phone_number, db),
        }
    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logging.getLogger("bachao.api").exception("Unhandled error in a user API request")
        raise HTTPException(status_code=500, detail="Internal server error")

@router.post("/register/step2")
async def register_step2(
        session_id: str = Form(...),
        name: str = Form(...),
        age: int = Form(...),
        email: str = Form(...),
        nid: Optional[str] = Form(None),
        db: Session = Depends(get_db)
):
    try:
        # Validate data using Pydantic model

        basic_info = BasicInfo(
            name=name,
            age=age,
            email=email,
            nid=nid
        )
        
        UserService.update_registration_step2(
            session_id, name, age, email, nid or "", db
        )
        
        return {
            "message": "Basic information saved successfully",
            "session_id": session_id,
            "next_step": 3
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logging.getLogger("bachao.api").exception("Unhandled error while saving basic registration information")
        raise HTTPException(status_code=400, detail="Could not save the basic information")

@router.post("/register/step3")
async def register_step3(
        session_id: str = Form(...),
        user_photo: UploadFile = File(...),
        citizenship_photo_front: UploadFile = File(...),
        citizenship_photo_back: UploadFile = File(...),
        emergency_contact_name: Optional[str] = Form(None),
        emergency_contact_phone: Optional[str] = Form(None),
        blood_group: Optional[str] = Form(None),
        db: Session = Depends(get_db)
):
    """Step 3: Photo uploads and account completion."""
    paths: list[str] = []
    committed = False
    try:
        extras = UserService.clean_profile_extras(emergency_contact_name, emergency_contact_phone, blood_group)
        session = UserService.get_registration_session(session_id, db, for_update=True)
        if session is None or session.step < 2:
            raise ValueError("Invalid session or incomplete previous steps")

        photos = (
            (user_photo, "user_photo", "user_photos"),
            (citizenship_photo_front, "citizenship_photo_front", "citizenship"),
            (citizenship_photo_back, "citizenship_photo_back", "citizenship"),
        )
        extensions = [await registration_photo_extension(photo, field) for photo, field, _ in photos]
        user_path, front_path, back_path = [
            save_registration_photo(photo, directory, extension, paths)
            for (photo, _, directory), extension in zip(photos, extensions)
        ]
        user = UserService.complete_user_registration(
            session, db, user_photo_path=user_path, citizenship_front_path=front_path,
            citizenship_back_path=back_path, **extras,
        )
        result = {
            "message": "Registration completed successfully",
            "access_token": UserService.create_user_token(user),
            "token_type": "bearer",
            "user": {
                "id": user.id,
                "name": user.name,
                "email": user.email,
                "phone_number": user.phone_number,
                "role": user.role.value,
            },
        }
        db.commit()
        committed = True
        return result
    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except IntegrityError:
        raise HTTPException(status_code=409, detail="This phone number or email already has an account.")
    except Exception:
        logging.getLogger("bachao.api").exception("Unhandled error during registration")
        raise HTTPException(status_code=500, detail="Internal server error")
    finally:
        if not committed:
            db.rollback()
            for path in paths:
                try:
                    os.remove(path)
                except OSError:
                    logging.getLogger("bachao.api").warning("Could not clean up an incomplete registration photo", exc_info=True)


@router.post("/login")
async def login(
        phone_number: str = Form(...),
        otp: int = Form(...),
        db: Session = Depends(get_db)
):
    """User login with OTP"""
    try:
        # Simple OTP validation (in production, use real OTP service)
        if not otp_matches(otp, LOGIN_OTP):
            raise HTTPException(status_code=400, detail="Invalid OTP")
        
        phone_number = canonicalize_phone(phone_number)
        user = UserService.authenticate_user_by_phone(phone_number, db)
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        
        access_token = UserService.create_user_token(user)
        
        return {
            "access_token": access_token,
            "token_type": "bearer",
            "user": {
                "id": user.id,
                "name": user.name,
                "email": user.email,
                "phone_number": user.phone_number,
                "role": user.role.value
            }
        }
        
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/profile")
async def get_user_profile(current_user: User = Depends(get_current_user)):
    """Get current user profile"""
    return {
        "id": current_user.id,
        "name": current_user.name,
        "email": current_user.email,
        "phone_number": current_user.phone_number,
        "age": current_user.age,
        "emergency_contact_name": current_user.emergency_contact_name,
        "emergency_contact_phone": current_user.emergency_contact_phone,
        "blood_group": current_user.blood_group,
        "medical_allergies": current_user.medical_allergies,
        "medical_conditions": current_user.medical_conditions,
        "role": current_user.role.value,
        "is_verified": current_user.is_verified,
        "created_at": current_user.created_at
    }

@router.put("/profile/medical-id")
async def update_medical_id(
    body: MedicalIdUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Save private medical details owned by the signed-in user."""
    blood = (body.blood_group or "").strip().upper().replace("−", "-")
    if blood and blood not in {"A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"}:
        raise HTTPException(status_code=422, detail="Choose a listed blood group.")
    current_user.blood_group = blood or None
    current_user.medical_allergies = (body.allergies or "").strip() or None
    current_user.medical_conditions = (body.conditions or "").strip() or None
    db.commit()
    return {
        "blood_group": current_user.blood_group,
        "medical_allergies": current_user.medical_allergies,
        "medical_conditions": current_user.medical_conditions,
    }


@router.get("/profile/photo/{kind}")
async def get_own_photo(kind: str, current_user: User = Depends(get_current_user)):
    """The signed-in user's own profile photo or citizenship image (owner only)"""
    return user_photo_response(current_user, kind)

@router.post("/verify-phone")
async def verify_phone(data: PhoneVerification, db: Session = Depends(get_db)):
    """Unified phone verification for both login and registration"""
    try:
        if not verification_code_matches(data, VERIFY_PHONE_OTP):
            raise HTTPException(status_code=400, detail="Invalid OTP")
        
        # Check if user already exists
        existing_user = UserService.authenticate_user_by_phone(data.phone_number, db)
        
        if existing_user:
            # User exists - this is a login
            return {
                "message": "Login successful",
                "is_new_user": False,
                "user_exists": True,
                "user_id": existing_user.id,
                "access_token": UserService.create_user_token(existing_user)
            }
        else:
            # User doesn't exist - this is a registration
            return {
                "message": "Phone number verified successfully",
                "is_new_user": True,
                "user_exists": False,
                **start_registration(data.phone_number, db),
            }
            
    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logging.getLogger("bachao.api").exception("Unhandled error in a user API request")
        raise HTTPException(status_code=500, detail="Internal server error")