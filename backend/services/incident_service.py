from sqlalchemy.orm import Session
from sqlalchemy import and_, desc
from model.database_models import Incident, Guardian, GuardianResponse, User, IncidentStatus, IncidentType
from typing import List, Optional
import uuid
from datetime import datetime

class IncidentService:
    
    @staticmethod
    def create_incident(
        incident_type: str,
        latitude: float,
        longitude: float,
        source: str,
        creator_id: Optional[int] = None,
        sender_phone: Optional[str] = None,
        description: Optional[str] = None,
        location_accuracy_m: Optional[float] = None,
        location_age_s: Optional[int] = None,
        location_confidence: Optional[str] = None,
        search_radius_m: Optional[int] = None,
        db: Session = None
    ) -> Incident:
        """Create a new incident"""
        
        # Map string type to enum
        incident_type_enum = None
        # Accept "Natural Disaster", "NaturalDisaster", "natural_disaster", "medical", etc.
        def _key(text) -> str:
            return "".join(ch for ch in str(text).lower() if ch.isalnum())

        for enum_type in IncidentType:
            if _key(enum_type.value) == _key(incident_type):
                incident_type_enum = enum_type
                break
        
        if not incident_type_enum:
            raise ValueError(f"Invalid incident type: {incident_type}")
        
        incident = Incident(
            external_id=str(uuid.uuid4()),
            type=incident_type_enum,
            latitude=latitude,
            longitude=longitude,
            source=source,
            creator_id=creator_id,
            sender_phone=sender_phone,
            description=description,
            location_accuracy_m=location_accuracy_m,
            location_age_s=location_age_s,
            location_confidence=location_confidence,
            search_radius_m=search_radius_m,
            status=IncidentStatus.ACTIVE
        )
        
        db.add(incident)
        db.commit()
        db.refresh(incident)
        
        return incident
    
    @staticmethod
    def get_incident_by_id(incident_id: int, db: Session) -> Optional[Incident]:
        """Get incident by ID"""
        return db.query(Incident).filter(Incident.id == incident_id).first()
    
    @staticmethod
    def get_incident_by_external_id(external_id: str, db: Session) -> Optional[Incident]:
        """Get incident by external UUID"""
        return db.query(Incident).filter(Incident.external_id == external_id).first()
    
    @staticmethod
    def get_all_incidents(db: Session, limit: int = 100) -> List[Incident]:
        """Get all incidents ordered by creation time"""
        return db.query(Incident).order_by(desc(Incident.created_at)).limit(limit).all()
    
    @staticmethod
    def get_active_incidents(db: Session) -> List[Incident]:
        """Get all active incidents"""
        return db.query(Incident).filter(Incident.status == IncidentStatus.ACTIVE).all()
    
    @staticmethod
    def update_incident_status(incident_id: int, status: IncidentStatus, db: Session) -> Incident:
        """Update incident status"""
        incident = db.query(Incident).filter(Incident.id == incident_id).first()
        if not incident:
            raise ValueError("Incident not found")
        
        incident.status = status
        if status == IncidentStatus.RESOLVED:
            incident.resolved_at = datetime.utcnow()
        
        db.commit()
        db.refresh(incident)
        return incident
    
    @staticmethod
    def assign_guardian_to_incident(incident_id: int, guardian_id: int, db: Session) -> Incident:
        """Assign a guardian to an incident"""
        incident = db.query(Incident).filter(Incident.id == incident_id).first()
        if not incident:
            raise ValueError("Incident not found")
        
        guardian = db.query(Guardian).filter(Guardian.id == guardian_id).first()
        if not guardian:
            raise ValueError("Guardian not found")
        
        incident.assigned_guardian_id = guardian_id
        incident.status = IncidentStatus.IN_PROGRESS
        
        db.commit()
        db.refresh(incident)
        return incident
    
    @staticmethod
    def get_incidents_for_user(user_id: int, db: Session) -> List[Incident]:
        """Get incidents created by a specific user"""
        return db.query(Incident).filter(Incident.creator_id == user_id).order_by(desc(Incident.created_at)).all()

class GuardianResponseService:
    
    @staticmethod
    def create_response(
        incident_id: int,
        guardian_id: int,
        response_type: str,
        estimated_arrival: Optional[int] = None,
        response_lat: Optional[float] = None,
        response_lng: Optional[float] = None,
        notes: Optional[str] = None,
        db: Session = None
    ) -> GuardianResponse:
        """Create a guardian response to an incident"""
        
        response = GuardianResponse(
            incident_id=incident_id,
            guardian_id=guardian_id,
            response_type=response_type,
            estimated_arrival=estimated_arrival,
            response_lat=response_lat,
            response_lng=response_lng,
            notes=notes
        )
        
        db.add(response)
        
        # If guardian accepted, assign them to the incident
        if response_type == "ACCEPTED":
            IncidentService.assign_guardian_to_incident(incident_id, guardian_id, db)
        
        db.commit()
        db.refresh(response)
        
        return response
    
    @staticmethod
    def get_responses_for_incident(incident_id: int, db: Session) -> List[GuardianResponse]:
        """Get all guardian responses for an incident"""
        return db.query(GuardianResponse).filter(GuardianResponse.incident_id == incident_id).all()
    
    @staticmethod
    def get_responses_for_guardian(guardian_id: int, db: Session) -> List[GuardianResponse]:
        """Get all responses by a guardian"""
        return db.query(GuardianResponse).filter(GuardianResponse.guardian_id == guardian_id).all()