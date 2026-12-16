import logging
from typing import Optional
from fastapi import APIRouter, Form, File, UploadFile, HTTPException, Depends
from fastapi.security import HTTPBearer
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from model.user import PhoneVerification, BasicInfo, MedicalIdUpdate
from services.user_service import UserService
from core.database import get_db
from core.auth import get_current_user
from model.database_models import User
import os
import uuid
import shutil

from core.dev_otp import otp_matches, VERIFY_PHONE_OTP, LOGIN_OTP, REGISTER_STEP1_OTP
from core.phone import canonicalize_phone
from api.emergency_contacts import router as emergency_contacts_router

router = APIRouter()
router.include_router(emergency_contacts_router, prefix="/profile/contacts")
security = HTTPBearer()

# Create uploads directory if it doesn't exist
UPLOAD_DIR = "uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)

async def save_uploaded_file(file: UploadFile, directory: str) -> str:
    """Save uploaded file and return the file path"""
    # Create directory if it doesn't exist
    full_dir = os.path.join(UPLOAD_DIR, directory)
    os.makedirs(full_dir, exist_ok=True)
    
    # Generate unique filename
    file_extension = file.filename.split('.')[-1] if '.' in file.filename else ''
    unique_filename = f"{uuid.uuid4()}.{file_extension}"
    file_path = os.path.join(full_dir, unique_filename)
    
    # Save file
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    
    return file_path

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

@router.post("/register/step1")
async def register_step1(data: PhoneVerification, db: Session = Depends(get_db)):
    """Step 1: Phone number verification"""
    try:
        # Simple OTP validation (in production, use real OTP service)
        if not otp_matches(data.otp, REGISTER_STEP1_OTP):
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
        
        session_id = UserService.create_registration_session(data.phone_number, db)
        
        return {
            "message": "Phone number verified successfully",
            "session_id": session_id,
            "next_step": 2,
            "is_new_user": True  # Indicate this is a new user registration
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
    """Step 3: Photo uploads and account completion"""
    try:
        # Check the optional profile values first so nothing is saved if they are bad
        extras = UserService.clean_profile_extras(
            emergency_contact_name, emergency_contact_phone, blood_group
        )
        # Validate image types
        allowed_types = ["image/jpeg", "image/png", "image/jpg"]
        
        for photo, field_name in [
            (user_photo, "user_photo"),
            (citizenship_photo_front, "citizenship_photo_front"),
            (citizenship_photo_back, "citizenship_photo_back")
        ]:
            if photo.content_type not in allowed_types:
                raise HTTPException(
                    status_code=400,
                    detail=f"{field_name} must be a JPEG or PNG image"
                )
        
        # Save uploaded files
        user_photo_path = await save_uploaded_file(user_photo, "user_photos")
        citizenship_front_path = await save_uploaded_file(citizenship_photo_front, "citizenship")
        citizenship_back_path = await save_uploaded_file(citizenship_photo_back, "citizenship")
        
        # Update registration session
        UserService.update_registration_step3(
            session_id, user_photo_path, citizenship_front_path, citizenship_back_path, db
        )
        
        # Complete registration and create user
        user = UserService.complete_user_registration(session_id, db, **extras)
        
        # Create access token
        access_token = UserService.create_user_token(user)
        
        return {
            "message": "Registration completed successfully",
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
        
    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logging.getLogger("bachao.api").exception("Unhandled error during registration")
        raise HTTPException(status_code=500, detail="Internal server error")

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
        # Simple OTP validation (in production, use real OTP service)
        if not otp_matches(data.otp, VERIFY_PHONE_OTP):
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
            session_id = UserService.create_registration_session(data.phone_number, db)
            
            return {
                "message": "Phone number verified successfully",
                "is_new_user": True,
                "user_exists": False,
                "session_id": session_id,
                "next_step": 2
            }
            
    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logging.getLogger("bachao.api").exception("Unhandled error in a user API request")
        raise HTTPException(status_code=500, detail="Internal server error")