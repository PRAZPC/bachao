from sqlalchemy.orm import Session
from sqlalchemy import and_
from model.database_models import User, RegistrationSession, UserRole
from core.auth import create_access_token
from core.config import settings
from core.phone import canonical_phone_or_none, canonicalize_phone
from datetime import datetime, timedelta, timezone
from typing import Optional
import uuid

REGISTRATION_SESSION_LIFETIME = timedelta(hours=24)


class UserService:
    
    @staticmethod
    def create_registration_session(phone_number: str, db: Session, *, expires_at: datetime | None = None) -> str:
        """Create a new registration session"""
        session_id = str(uuid.uuid4())
        if expires_at is None:
            expires_at = datetime.now(timezone.utc) + REGISTRATION_SESSION_LIFETIME
        
        # Canonical form first, so "98..." and "+977 98..." are the same user.
        # Creating a row must refuse garbage, so this one raises ValueError.
        phone_number = canonicalize_phone(phone_number)

        # Check if user already exists
        existing_user = db.query(User).filter(User.phone_number == phone_number).first()
        if existing_user:
            raise ValueError("User with this phone number already exists")
        
        # Delete any existing sessions for this phone number
        db.query(RegistrationSession).filter(RegistrationSession.phone_number == phone_number).delete()
        
        session = RegistrationSession(
            id=session_id,
            phone_number=phone_number,
            expires_at=expires_at
        )
        db.add(session)
        db.commit()
        
        return session_id
    
    @staticmethod
    def get_registration_session(session_id: str, db: Session, *, for_update: bool = False) -> Optional[RegistrationSession]:
        """Get registration session if valid"""
        query = db.query(RegistrationSession).filter(
            and_(
                RegistrationSession.id == session_id,
                RegistrationSession.expires_at > datetime.now(timezone.utc),
                RegistrationSession.is_completed == False
            )
        )
        if for_update:
            query = query.with_for_update()
        return query.first()

    @staticmethod
    def update_registration_step2(
        session_id: str, 
        name: str, 
        age: int, 
        email: str, 
        nid: str,
        db: Session
    ):
        """Update registration session with step 2 data"""
        session = UserService.get_registration_session(session_id, db)
        if not session:
            raise ValueError("Invalid or expired session")
        
        # Check if email already exists
        existing_user = db.query(User).filter(User.email == email).first()
        if existing_user:
            raise ValueError("User with this email already exists")
        
        session.name = name
        session.age = age
        session.email = email
        session.nid = nid
        session.step = 2
        
        db.commit()
        return session
    
    @staticmethod
    def clean_profile_extras(emergency_contact_name, emergency_contact_phone, blood_group) -> dict:
        """Trim and check the optional profile form values. Blank becomes None.
        Raises ValueError with a message the app can show."""
        import re

        def tidy(value):
            value = (value or "").strip()
            return value or None

        name = tidy(emergency_contact_name)
        phone = tidy(emergency_contact_phone)
        blood = tidy(blood_group)
        if name is not None and len(name) > 100:
            raise ValueError("Emergency contact name must be 100 characters or fewer")
        if phone is not None and not re.fullmatch(r"[0-9+\-() ]{7,20}", phone):
            raise ValueError("Emergency contact phone must be 7 to 20 characters: digits, spaces, + - ( )")
        if blood is not None and not re.fullmatch(r"[A-Za-z+\- ]{1,20}", blood):
            raise ValueError("Blood group must be up to 20 letters, spaces, + or -")
        return {
            "emergency_contact_name": name,
            "emergency_contact_phone": phone,
            "blood_group": blood,
        }

    @staticmethod
    def complete_user_registration(
        session: RegistrationSession,
        db: Session,
        *,
        user_photo_path: str,
        citizenship_front_path: str,
        citizenship_back_path: str,
        emergency_contact_name: Optional[str] = None,
        emergency_contact_phone: Optional[str] = None,
        blood_group: Optional[str] = None,
    ) -> User:
        """Stage account creation and record the final photos in the caller's transaction."""
        session.user_photo_path = user_photo_path
        session.citizenship_front_path = citizenship_front_path
        session.citizenship_back_path = citizenship_back_path
        session.step = 3
        
        # Create new user
        user = User(
            phone_number=session.phone_number,
            email=session.email,
            name=session.name,
            age=session.age,
            nid=session.nid,
            emergency_contact_name=emergency_contact_name,
            emergency_contact_phone=emergency_contact_phone,
            blood_group=blood_group,
            user_photo_path=session.user_photo_path,
            citizenship_front_path=session.citizenship_front_path,
            citizenship_back_path=session.citizenship_back_path,
            is_verified=True,  # Auto-verify for now
            role=UserRole.USER
        )
        
        db.add(user)
        
        # Mark session as completed
        session.is_completed = True
        
        db.flush()
        
        return user
    
    @staticmethod
    def authenticate_user_by_phone(phone_number: str, db: Session) -> Optional[User]:
        """Authenticate user by phone number (OTP already validated)"""
        phone_number = canonical_phone_or_none(phone_number)
        if phone_number is None:
            return None
        user = db.query(User).filter(User.phone_number == phone_number).first()
        
        if not user:
            return None
        
        if not user.is_active:
            raise ValueError("Account is deactivated")
            
        return user
    
    @staticmethod
    def create_user_token(user: User) -> str:
        """Create access token for user"""
        access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
        return create_access_token(
            data={"sub": str(user.id), "role": user.role.value},
            expires_delta=access_token_expires
        )
    
    @staticmethod
    def get_user_by_id(user_id: int, db: Session) -> Optional[User]:
        """Get user by ID"""
        return db.query(User).filter(User.id == user_id).first()
    
    @staticmethod
    def get_user_by_phone(phone_number: str, db: Session) -> Optional[User]:
        """Get user by phone number"""
        phone_number = canonical_phone_or_none(phone_number)
        if phone_number is None:
            return None
        return db.query(User).filter(User.phone_number == phone_number).first()