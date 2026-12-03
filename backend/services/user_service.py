from sqlalchemy.orm import Session
from sqlalchemy import and_
from model.database_models import User, RegistrationSession, UserRole
from core.auth import create_access_token
from core.config import settings
from core.phone import canonical_phone_or_none, canonicalize_phone
from datetime import datetime, timedelta
from typing import Optional
import uuid

class UserService:
    
    @staticmethod
    def create_registration_session(phone_number: str, db: Session) -> str:
        """Create a new registration session"""
        session_id = str(uuid.uuid4())
        expires_at = datetime.utcnow() + timedelta(hours=24)  # 24 hour expiry
        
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
    def get_registration_session(session_id: str, db: Session) -> Optional[RegistrationSession]:
        """Get registration session if valid"""
        session = db.query(RegistrationSession).filter(
            and_(
                RegistrationSession.id == session_id,
                RegistrationSession.expires_at > datetime.utcnow(),
                RegistrationSession.is_completed == False
            )
        ).first()
        return session
    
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
    def update_registration_step3(
        session_id: str,
        user_photo_path: str,
        citizenship_front_path: str,
        citizenship_back_path: str,
        db: Session
    ):
        """Update registration session with step 3 data"""
        session = UserService.get_registration_session(session_id, db)
        if not session or session.step < 2:
            raise ValueError("Invalid session or incomplete previous steps")
        
        session.user_photo_path = user_photo_path
        session.citizenship_front_path = citizenship_front_path
        session.citizenship_back_path = citizenship_back_path
        session.step = 3
        
        db.commit()
        return session
    
    @staticmethod
    def complete_user_registration(session_id: str, db: Session) -> User:
        """Complete user registration and create user account"""
        session = UserService.get_registration_session(session_id, db)
        if not session or session.step < 3:
            raise ValueError("Registration session incomplete")
        
        # Create new user
        user = User(
            phone_number=session.phone_number,
            email=session.email,
            name=session.name,
            age=session.age,
            nid=session.nid,
            user_photo_path=session.user_photo_path,
            citizenship_front_path=session.citizenship_front_path,
            citizenship_back_path=session.citizenship_back_path,
            is_verified=True,  # Auto-verify for now
            role=UserRole.USER
        )
        
        db.add(user)
        
        # Mark session as completed
        session.is_completed = True
        
        db.commit()
        db.refresh(user)
        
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