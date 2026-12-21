from sqlalchemy.orm import Session
from sqlalchemy import and_, func
from model.database_models import Guardian, User, UserRole
from typing import List, Optional
from datetime import datetime, timezone
import math

from services.application_documents import DocumentRequestError, lock_application, require_no_pending_request

DEFAULT_DISPATCH_RADIUS_KM = 50.0

class GuardianService:
    
    @staticmethod
    def create_guardian(
        user_id: int,
        certificate_type: str,
        certificate_photo_path: str,

        db: Session,
        details: Optional[dict] = None
    ) -> Guardian:
        """Create a guardian profile for a user"""
        
        # Check if user exists and is not already a guardian
        user = db.query(User).filter(User.id == user_id).first()
        if not user:
            raise ValueError("User not found")
        
        existing_guardian = db.query(Guardian).filter(Guardian.user_id == user_id).first()
        if existing_guardian:
            raise ValueError("User is already a guardian")
        
        guardian = Guardian(
            user_id=user_id,
            certificate_type=certificate_type,
            certificate_photo_path=certificate_photo_path,
            is_available=False,
            is_approved=False,  # Requires admin approval
            **(details or {})
        )
        
        db.add(guardian)
        
        db.commit()
        db.refresh(guardian)
        
        return guardian
    
    @staticmethod
    def resubmit_guardian(guardian_id, user_id, certificate_type, certificate_photo_path, db, details):
        guardian = lock_application(db, "guardian", guardian_id, user_id)
        if guardian is None or guardian.is_approved or not guardian.rejection_reason:
            raise DocumentRequestError(409, "Only a rejected Guardian application can be submitted again.")
        require_no_pending_request(db, "guardian", guardian_id)
        previous_photo = guardian.certificate_photo_path
        guardian.certificate_type = certificate_type
        guardian.certificate_photo_path = certificate_photo_path
        guardian.rejection_reason = None
        guardian.created_at = datetime.now(timezone.utc)
        for field, value in details.items():
            setattr(guardian, field, value)
        db.commit()
        return guardian, previous_photo

    @staticmethod
    def reject_guardian(guardian_id: int, reason: str, db: Session):
        reason = reason.strip()
        if not reason or len(reason) > 500:
            raise DocumentRequestError(400, "Enter a reason in 1 to 500 characters.")
        guardian = lock_application(db, "guardian", guardian_id)
        if guardian is None:
            raise DocumentRequestError(404, "Guardian application not found.")
        if guardian.is_approved or guardian.rejection_reason:
            raise DocumentRequestError(409, "Only a pending Guardian application can be rejected.")
        require_no_pending_request(db, "guardian", guardian_id)
        guardian.is_available = False
        guardian.rejection_reason = reason
        db.commit()

    @staticmethod
    def get_guardian_by_user_id(user_id: int, db: Session) -> Optional[Guardian]:
        """Get guardian profile by user ID"""
        return db.query(Guardian).filter(Guardian.user_id == user_id).first()
    
    @staticmethod
    def get_guardian_by_id(guardian_id: int, db: Session) -> Optional[Guardian]:
        """Get guardian by ID"""
        return db.query(Guardian).filter(Guardian.id == guardian_id).first()
    
    @staticmethod
    def get_all_guardians(db: Session) -> List[Guardian]:
        """Get all guardians"""
        return db.query(Guardian).all()
    
    @staticmethod
    def get_available_guardians(db: Session, location_since: Optional[datetime] = None) -> List[Guardian]:
        """Get available and approved guardians, optionally with a recent position."""
        query = db.query(Guardian).filter(
            and_(Guardian.is_available == True, Guardian.is_approved == True)
        )
        if location_since is not None:
            query = query.filter(Guardian.last_location_update >= location_since)
        return query.all()

    @staticmethod
    def find_nearest_guardians(
        latitude: float, 
        longitude: float, 
        limit: Optional[int] = 5,
        max_distance_km: float = DEFAULT_DISPATCH_RADIUS_KM,
        db: Session = None,
        exclude_user_id: Optional[int] = None,
        location_since: Optional[datetime] = None,
    ) -> List[Guardian]:
        """Find nearest available guardians using Haversine formula"""
        
        available_guardians = GuardianService.get_available_guardians(db, location_since)
        
        guardians_with_distance = []
        
        for guardian in available_guardians:
            if guardian.user_id == exclude_user_id:
                continue
            if guardian.current_lat is not None and guardian.current_lng is not None:
                distance = GuardianService.calculate_distance(
                    latitude, longitude,
                    guardian.current_lat, guardian.current_lng
                )
                
                personal_radius = getattr(guardian, "alert_radius_km", None)
                radius = min(max_distance_km, personal_radius) if personal_radius is not None else max_distance_km
                if distance <= radius:
                    guardians_with_distance.append((guardian, distance))
        
        # Sort by distance and return top N
        guardians_with_distance.sort(key=lambda x: x[1])
        return [guardian for guardian, _ in guardians_with_distance[:limit]]
    
    @staticmethod
    def calculate_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
        """Calculate distance between two points using Haversine formula"""
        R = 6371  # Earth's radius in kilometers
        
        lat1_rad = math.radians(lat1)
        lat2_rad = math.radians(lat2)
        delta_lat = math.radians(lat2 - lat1)
        delta_lon = math.radians(lon2 - lon1)
        
        a = (math.sin(delta_lat / 2) * math.sin(delta_lat / 2) +
             math.cos(lat1_rad) * math.cos(lat2_rad) *
             math.sin(delta_lon / 2) * math.sin(delta_lon / 2))
        
        c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
        distance = R * c
        
        return distance
    
    @staticmethod
    def update_guardian_location(
        guardian_id: int,
        latitude: float,
        longitude: float,
        db: Session,
        *,
        commit: bool = True,
    ) -> Guardian:
        """Update guardian's current location"""
        guardian = db.query(Guardian).filter(Guardian.id == guardian_id).first()
        if not guardian:
            raise ValueError("Guardian not found")
        
        guardian.current_lat = latitude
        guardian.current_lng = longitude
        guardian.last_location_update = datetime.utcnow()
        
        if commit:
            db.commit()
            db.refresh(guardian)
        else:
            db.flush()
        
        return guardian
    
    @staticmethod
    def set_guardian_availability(guardian_id: int, is_available: bool, db: Session) -> Guardian:
        """Set guardian availability status"""
        guardian = db.query(Guardian).filter(Guardian.id == guardian_id).first()
        if not guardian:
            raise ValueError("Guardian not found")
        
        guardian.is_available = is_available
        
        db.commit()
        db.refresh(guardian)
        
        return guardian
    
    @staticmethod
    def approve_guardian(guardian_id: int, db: Session) -> Guardian:
        """Approve a guardian (admin action)"""
        guardian = lock_application(db, "guardian", guardian_id)
        if not guardian:
            raise ValueError("Guardian not found")
        
        if guardian.rejection_reason:
            raise DocumentRequestError(409, "Wait for the applicant to submit the application again.")
        require_no_pending_request(db, "guardian", guardian_id)
        guardian.is_approved = True
        # The role comes with approval; staff roles are left as they are.
        if guardian.user and guardian.user.role == UserRole.USER:
            guardian.user.role = UserRole.GUARDIAN
        
        db.commit()
        db.refresh(guardian)
        
        return guardian
    
    @staticmethod
    def get_pending_guardian_applications(db: Session) -> List[Guardian]:
        """Get guardians pending approval"""
        return db.query(Guardian).filter(Guardian.is_approved == False, Guardian.rejection_reason.is_(None)).all()
