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
        sub_type: Optional[str] = None,
        external_id: Optional[str] = None,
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
            external_id=external_id or str(uuid.uuid4()),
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
            sub_type=sub_type,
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
    def close_reporter_sos(
        external_id: str, reporter_id: int, db: Session
    ) -> tuple[Optional[Incident], bool]:
        """Resolve the reporter's app SOS and release its guardian in one transaction."""
        incident = (
            db.query(Incident)
            .filter(
                Incident.external_id == external_id,
                Incident.creator_id == reporter_id,
                Incident.source == "APP",
            )
            .with_for_update()
            .first()
        )
        if incident is None:
            return None, False
        if incident.status not in (IncidentStatus.ACTIVE, IncidentStatus.IN_PROGRESS):
            return incident, False

        guardian = None
        if incident.assigned_guardian_id is not None:
            guardian = (
                db.query(Guardian)
                .filter(Guardian.id == incident.assigned_guardian_id)
                .with_for_update()
                .first()
            )

        incident.status = IncidentStatus.RESOLVED
        incident.resolved_at = datetime.utcnow()
        incident.resolution_source = "reporter"
        if guardian is not None:
            other_response = (
                db.query(Incident.id)
                .filter(
                    Incident.id != incident.id,
                    Incident.assigned_guardian_id == guardian.id,
                    Incident.status == IncidentStatus.IN_PROGRESS,
                )
                .first()
            )
            if other_response is None:
                guardian.is_available = True

        db.commit()
        db.refresh(incident)
        return incident, True

    @staticmethod
    def get_all_incidents(db: Session, limit: int = 100) -> List[Incident]:
        """Get all incidents ordered by creation time"""
        return db.query(Incident).order_by(desc(Incident.created_at)).limit(limit).all()
    
    @staticmethod
    def get_active_incidents(db: Session) -> List[Incident]:
        """Get all active incidents"""
        return db.query(Incident).filter(Incident.status == IncidentStatus.ACTIVE).order_by(desc(Incident.created_at)).all()
    
    @staticmethod
    def update_incident_status(incident_id: int, status: IncidentStatus, db: Session, *, commit: bool = True) -> Incident:
        """Update incident status"""
        incident = db.query(Incident).filter(Incident.id == incident_id).populate_existing().with_for_update().first()
        if not incident:
            raise ValueError("Incident not found")

        if incident.status != status:
            incident.status = status
            if status in (IncidentStatus.RESOLVED, IncidentStatus.CANCELLED):
                incident.resolved_at = datetime.utcnow()
                incident.resolution_source = "responder"
            else:
                incident.resolved_at = None
                incident.resolution_source = None
        
        if commit:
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

class GuardianResponseError(ValueError):
    """A guardian response that cannot be accepted. status_code is the HTTP code the route answers with."""

    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.status_code = status_code


class GuardianResponseService:
    
    VALID_RESPONSES = ("ACCEPTED", "DECLINED", "ARRIVED", "COMPLETED")
    MAX_ARRIVAL_MINUTES = 24 * 60
    MAX_NOTES_LENGTH = 1000

    @staticmethod
    def create_response(
        incident_id: int,
        guardian_id: int,
        response_type: str,
        estimated_arrival: Optional[int] = None,
        response_lat: Optional[float] = None,
        response_lng: Optional[float] = None,
        notes: Optional[str] = None,
        db: Session = None,
        *,
        commit: bool = True,
    ) -> GuardianResponse:
        """Record a guardian response and keep the incident and the guardian in step.

        ACCEPTED claims an open incident (only one guardian can win), marks the guardian busy and
        counts the response. DECLINED is only for an open incident. ARRIVED and COMPLETED are only
        for the guardian the incident is assigned to; COMPLETED resolves it and frees the guardian.
        Callers using commit=False own the transaction and must roll it back on failure.
        """
        if response_type not in GuardianResponseService.VALID_RESPONSES:
            raise GuardianResponseError(
                "Invalid response type. Valid: " + ", ".join(GuardianResponseService.VALID_RESPONSES), 400
            )
        if estimated_arrival is not None and not (0 <= estimated_arrival <= GuardianResponseService.MAX_ARRIVAL_MINUTES):
            raise GuardianResponseError("estimated_arrival must be between 0 and 1440 minutes", 400)
        if notes is not None and len(notes) > GuardianResponseService.MAX_NOTES_LENGTH:
            raise GuardianResponseError("notes are too long (at most 1000 characters)", 400)

        incident = db.query(Incident).filter(Incident.id == incident_id).with_for_update().first()
        if incident is None:
            raise GuardianResponseError("Incident not found", 404)
        guardian = db.query(Guardian).filter(Guardian.id == guardian_id).with_for_update().first()
        if guardian is None:
            raise GuardianResponseError("Guardian not found", 404)

        if response_type == "ACCEPTED" and incident.creator_id is not None and incident.creator_id == guardian.user_id:
            raise GuardianResponseError("You cannot accept your own alert", 403)

        if response_type in ("ACCEPTED", "DECLINED"):
            if incident.status != IncidentStatus.ACTIVE or incident.assigned_guardian_id is not None:
                raise GuardianResponseError("This alert has already been taken or closed", 409)
        else:
            if incident.assigned_guardian_id != guardian_id:
                raise GuardianResponseError("This alert is not assigned to you", 403)
            if incident.status != IncidentStatus.IN_PROGRESS:
                raise GuardianResponseError("This alert is no longer in progress", 409)

        if response_type == "ACCEPTED":
            # One conditional update: if another guardian got there first, no row changes.
            claimed = (
                db.query(Incident)
                .filter(
                    Incident.id == incident_id,
                    Incident.status == IncidentStatus.ACTIVE,
                    Incident.assigned_guardian_id.is_(None),
                )
                .update(
                    {
                        "assigned_guardian_id": guardian_id,
                        "status": IncidentStatus.IN_PROGRESS,
                        "estimated_response_time": estimated_arrival,
                    },
                    synchronize_session=False,
                )
            )
            if claimed != 1:
                if commit:
                    db.rollback()
                raise GuardianResponseError("This alert has already been taken or closed", 409)
            guardian.is_available = False
            guardian.total_responses = (guardian.total_responses or 0) + 1
        elif response_type == "COMPLETED":
            incident.status = IncidentStatus.RESOLVED
            incident.resolved_at = datetime.utcnow()
            incident.resolution_source = "responder"
            guardian.is_available = True
            guardian.successful_responses = (guardian.successful_responses or 0) + 1

        response = GuardianResponse(
            incident_id=incident_id,
            guardian_id=guardian_id,
            response_type=response_type,
            estimated_arrival=estimated_arrival,
            response_lat=response_lat,
            response_lng=response_lng,
            notes=notes
        )
        if response_type == "ARRIVED":
            response.actual_arrival = datetime.utcnow()
        db.add(response)

        if commit:
            db.commit()
            db.refresh(response)
        else:
            db.flush()

        return response

    @staticmethod
    def get_current_alert(guardian_id: int, db: Session):
        """The newest in-progress incident assigned to this guardian that they have not completed.

        Returns (incident, stage, estimated_arrival), or None when there is none.
        """
        incidents = (
            db.query(Incident)
            .filter(
                Incident.assigned_guardian_id == guardian_id,
                Incident.status == IncidentStatus.IN_PROGRESS,
            )
            .order_by(desc(Incident.id))
            .all()
        )
        for incident in incidents:
            responses = (
                db.query(GuardianResponse)
                .filter(
                    GuardianResponse.incident_id == incident.id,
                    GuardianResponse.guardian_id == guardian_id,
                )
                .order_by(desc(GuardianResponse.id))
                .all()
            )
            latest = responses[0].response_type if responses else None
            if latest == "COMPLETED":
                continue
            stage = "ARRIVED" if latest == "ARRIVED" else "ACCEPTED"
            accepted = next((r for r in responses if r.response_type == "ACCEPTED"), None)
            return incident, stage, accepted.estimated_arrival if accepted else None
        return None

    @staticmethod
    def get_responses_for_incident(incident_id: int, db: Session) -> List[GuardianResponse]:
        """Get all guardian responses for an incident"""
        return db.query(GuardianResponse).filter(GuardianResponse.incident_id == incident_id).all()
    
    @staticmethod
    def get_responses_for_guardian(guardian_id: int, db: Session) -> List[GuardianResponse]:
        """Get all responses by a guardian"""
        return db.query(GuardianResponse).filter(GuardianResponse.guardian_id == guardian_id).all()
