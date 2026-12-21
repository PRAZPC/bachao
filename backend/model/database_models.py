from sqlalchemy import Column, Integer, String, Float, LargeBinary, DateTime, Boolean, Text, ForeignKey, Enum as SQLEnum, Index, UniqueConstraint, CheckConstraint, text
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from core.database import Base
import enum
from datetime import datetime

class UserRole(enum.Enum):
    USER = "user"
    GUARDIAN = "guardian"
    DISPATCHER = "dispatcher"
    ADMIN = "admin"

class IncidentStatus(enum.Enum):
    ACTIVE = "active"
    IN_PROGRESS = "in_progress"
    RESOLVED = "resolved"
    CANCELLED = "cancelled"

class IncidentType(enum.Enum):
    MEDICAL = "Medical"
    POLICE = "Police"
    FIRE = "Fire"
    GENERAL = "General"
    NATURAL_DISASTER = "Natural Disaster"
    ACCIDENT = "Accident"

class User(Base):
    __tablename__ = "users"
    
    id = Column(Integer, primary_key=True, index=True)
    phone_number = Column(String(15), unique=True, index=True, nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    name = Column(String(255), nullable=False)
    age = Column(Integer, nullable=False)
    nid = Column(String(50), nullable=True)
    role = Column(SQLEnum(UserRole), default=UserRole.USER)

    # Details from the profile form (all optional)
    emergency_contact_name = Column(String(100), nullable=True)
    emergency_contact_phone = Column(String(20), nullable=True)
    blood_group = Column(String(20), nullable=True)
    medical_allergies = Column(Text, nullable=True)
    medical_conditions = Column(Text, nullable=True)
    
    # Profile photos (stored as file paths)
    user_photo_path = Column(String(500), nullable=True)
    citizenship_front_path = Column(String(500), nullable=True)
    citizenship_back_path = Column(String(500), nullable=True)
    
    # Registration status
    is_verified = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    incidents_created = relationship("Incident", back_populates="creator", foreign_keys="Incident.creator_id")
    guardian_profile = relationship("Guardian", back_populates="user")

class EmergencyContact(Base):
    __tablename__ = "emergency_contacts"
    __table_args__ = (UniqueConstraint("user_id", "name", "phone_number"),)

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(100), nullable=False)
    phone_number = Column(String(20), nullable=False)


class Guardian(Base):
    __tablename__ = "guardians"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    # Guardian-specific fields
    certificate_type = Column(String(100), nullable=False)  # e.g., "Medical", "Fire", "Police"
    certificate_photo_path = Column(String(500), nullable=False)
    is_available = Column(Boolean, default=True)
    is_approved = Column(Boolean, default=False)  # Admin approval required
    rejection_reason = Column(String(500), nullable=True)
    alert_radius_km = Column(Integer, nullable=True)

    # Details from the application form (all optional)
    organization_name = Column(String(200), nullable=True)
    zone = Column(String(200), nullable=True)
    shift_preference = Column(String(100), nullable=True)
    specialization = Column(String(300), nullable=True)
    
    # Location for dispatch
    current_lat = Column(Float, nullable=True)
    current_lng = Column(Float, nullable=True)
    last_location_update = Column(DateTime(timezone=True), nullable=True)
    
    # Performance metrics
    total_responses = Column(Integer, default=0)
    successful_responses = Column(Integer, default=0)
    average_response_time = Column(Float, nullable=True)  # in minutes
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    user = relationship("User", back_populates="guardian_profile")
    responses = relationship("GuardianResponse", back_populates="guardian")

class Incident(Base):
    __tablename__ = "incidents"
    
    id = Column(Integer, primary_key=True, index=True)
    external_id = Column(String(50), unique=True, index=True)  # UUID from your original model
    
    # Incident details
    type = Column(SQLEnum(IncidentType), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    source = Column(String(50), nullable=False)  # "SMS", "APP", etc.
    
    # Reporter information
    creator_id = Column(Integer, ForeignKey("users.id"), nullable=True)  # Nullable for SMS reports
    sender_phone = Column(String(15), nullable=True)  # For SMS reports
    
    # Status and description
    status = Column(SQLEnum(IncidentStatus), default=IncidentStatus.ACTIVE)
    description = Column(Text, nullable=True)
    notes = Column(Text, nullable=True)  # Internal notes from dispatchers

    # Location quality (set for app reports; null means unknown, for example SMS)
    location_accuracy_m = Column(Float, nullable=True)
    location_age_s = Column(Integer, nullable=True)
    location_confidence = Column(String(16), nullable=True)
    search_radius_m = Column(Integer, nullable=True)

    # What the person picked on the SOS screen, when the app sends it (for example cardiac_arrest)
    sub_type = Column(String(40), nullable=True)

    # Severity, worked out by the server after the incident is saved (services/severity.py)
    severity_score = Column(Integer, nullable=True)
    severity_level = Column(String(16), nullable=True)
    severity_reasons = Column(Text, nullable=True)  # JSON list of short reasons
    escalated_at = Column(DateTime(timezone=True), nullable=True)
    
    # Response tracking
    assigned_guardian_id = Column(Integer, ForeignKey("guardians.id"), nullable=True)
    estimated_response_time = Column(Integer, nullable=True)  # in minutes
    actual_response_time = Column(Integer, nullable=True)  # in minutes
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    resolved_at = Column(DateTime(timezone=True), nullable=True)
    resolution_source = Column(String(16), nullable=True)
    
    # Relationships
    creator = relationship("User", back_populates="incidents_created", foreign_keys=[creator_id])
    assigned_guardian = relationship("Guardian")
    guardian_responses = relationship("GuardianResponse", back_populates="incident")

class GuardianResponse(Base):
    __tablename__ = "guardian_responses"
    
    id = Column(Integer, primary_key=True, index=True)
    incident_id = Column(Integer, ForeignKey("incidents.id"), nullable=False)
    guardian_id = Column(Integer, ForeignKey("guardians.id"), nullable=False)
    
    # Response details
    response_type = Column(String(50), nullable=False)  # "ACCEPTED", "DECLINED", "ARRIVED", "COMPLETED"
    response_time = Column(DateTime(timezone=True), server_default=func.now())
    estimated_arrival = Column(Integer, nullable=True)  # in minutes
    actual_arrival = Column(DateTime(timezone=True), nullable=True)
    
    # Location when responded
    response_lat = Column(Float, nullable=True)
    response_lng = Column(Float, nullable=True)
    
    # Additional notes
    notes = Column(Text, nullable=True)
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    incident = relationship("Incident", back_populates="guardian_responses")
    guardian = relationship("Guardian", back_populates="responses")

class GuardianResponseDetails(Base):
    __tablename__ = "guardian_response_details"

    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="CASCADE"), primary_key=True)
    guardian_id = Column(Integer, ForeignKey("guardians.id", ondelete="CASCADE"), primary_key=True)
    vehicle = Column(String(100), nullable=True)
    plate = Column(String(24), nullable=True)
    share_phone = Column(Boolean, nullable=False, default=False)


class GuardianCredential(Base):
    __tablename__ = "guardian_credentials"
    __table_args__ = (UniqueConstraint("guardian_id", "request_key", name="uq_guardian_credential_request"),)

    id = Column(Integer, primary_key=True)
    guardian_id = Column(Integer, ForeignKey("guardians.id"), nullable=False, index=True)
    request_key = Column(String(80), nullable=False)
    kind = Column(String(24), nullable=False)
    details = Column(String(120), nullable=False)
    document_name = Column(String(80), nullable=True)
    status = Column(String(16), nullable=False, default="pending", index=True)
    review_note = Column(String(250), nullable=True)
    reviewed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    guardian = relationship("Guardian")


class RegistrationSession(Base):
    __tablename__ = "registration_sessions"
    
    id = Column(String(50), primary_key=True)  # UUID
    phone_number = Column(String(15), nullable=False)
    step = Column(Integer, default=1)
    
    # Step 2 data
    name = Column(String(255), nullable=True)
    age = Column(Integer, nullable=True)
    email = Column(String(255), nullable=True)
    nid = Column(String(50), nullable=True)
    
    # Step 3 data (file paths)
    user_photo_path = Column(String(500), nullable=True)
    citizenship_front_path = Column(String(500), nullable=True)
    citizenship_back_path = Column(String(500), nullable=True)
    
    # Guardian registration data
    certificate_type = Column(String(100), nullable=True)
    certificate_photo_path = Column(String(500), nullable=True)
    
    # Status
    is_completed = Column(Boolean, default=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    
    # Timestamps
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

from sqlalchemy import UniqueConstraint


class OrganizationStage(enum.Enum):
    SUBMITTED = "submitted"
    VERIFIED = "verified"
    MEETING_SCHEDULED = "meeting_scheduled"
    TERMS_AGREED = "terms_agreed"
    APPROVED = "approved"
    REJECTED = "rejected"


class Organization(Base):
    __tablename__ = "organizations"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), nullable=False)
    organization_type = Column(String(100), nullable=False)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    document_path = Column(String(500), nullable=False)
    stage = Column(SQLEnum(OrganizationStage), nullable=False, default=OrganizationStage.SUBMITTED)
    rejection_reason = Column(String(500), nullable=True)

    # Filled in by Bachao staff during onboarding
    meeting_at = Column(DateTime, nullable=True)
    meeting_details = Column(String(500), nullable=True)
    needs = Column(Text, nullable=True)
    agreed_terms = Column(Text, nullable=True)

    # Details from the application form (all optional)
    zone = Column(String(200), nullable=True)
    is_public = Column(Boolean, nullable=True)
    staff_count = Column(Integer, nullable=True)
    shift_hours = Column(String(100), nullable=True)
    specialization = Column(String(300), nullable=True)
    emergency_vehicles = Column(String(300), nullable=True)
    contact_phone = Column(String(30), nullable=True)
    additional_details = Column(Text, nullable=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    owner = relationship("User", foreign_keys=[owner_id])
    members = relationship("OrganizationMember", back_populates="organization")
    events = relationship("OrganizationEvent", back_populates="organization", order_by="OrganizationEvent.id")


class OrganizationMember(Base):
    __tablename__ = "organization_members"
    __table_args__ = (UniqueConstraint("organization_id", "user_id", name="uq_organization_member"),)

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    role = Column(String(20), nullable=False, default="member")  # "owner" or "member"
    is_active = Column(Boolean, default=False)  # the owner link turns active on approval
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    organization = relationship("Organization", back_populates="members")
    user = relationship("User")


class OrganizationInvitation(Base):
    __tablename__ = "organization_invitations"
    __table_args__ = (UniqueConstraint("organization_id", "invitee_id", name="uq_org_invitation_recipient"),)

    id = Column(Integer, primary_key=True)
    organization_id = Column(Integer, ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False)
    invitee_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    invited_by = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    status = Column(String(16), nullable=False, default="pending")
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())


class OrganizationLogo(Base):
    __tablename__ = "organization_logos"

    organization_id = Column(Integer, ForeignKey("organizations.id", ondelete="CASCADE"), primary_key=True)
    content_type = Column(String(16), nullable=False)
    content = Column(LargeBinary, nullable=False)


class OrganizationIncidentAction(Base):
    __tablename__ = "organization_incident_actions"

    id = Column(Integer, primary_key=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False, index=True)
    incident_id = Column(Integer, ForeignKey("incidents.id"), nullable=False, index=True)
    actor_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    status = Column(String(24), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class OrganizationEvent(Base):
    """One row per stage change: who did it, when, and a note."""
    __tablename__ = "organization_events"

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False, index=True)
    actor_id = Column(Integer, nullable=True)
    from_stage = Column(String(30), nullable=True)
    to_stage = Column(String(30), nullable=False)
    note = Column(String(500), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    organization = relationship("Organization", back_populates="events")


class VolunteerStage(enum.Enum):
    SUBMITTED = "submitted"
    VERIFIED = "verified"
    APPROVED = "approved"
    REJECTED = "rejected"


class VolunteerApplication(Base):
    """A person's application to be a volunteer. One open application per user; a rejected user may apply again."""
    __tablename__ = "volunteer_applications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    stage = Column(SQLEnum(VolunteerStage), nullable=False, default=VolunteerStage.SUBMITTED)
    rejection_reason = Column(String(500), nullable=True)

    # Details from the application form
    license_number = Column(String(100), nullable=False)
    specialization = Column(String(100), nullable=False)
    years_of_experience = Column(String(50), nullable=True)
    organization_name = Column(String(200), nullable=True)
    contact_phone = Column(String(30), nullable=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    user = relationship("User", foreign_keys=[user_id])
    documents = relationship("VolunteerDocument", back_populates="application", order_by="VolunteerDocument.id")
    events = relationship("VolunteerEvent", back_populates="application", order_by="VolunteerEvent.id")


class VolunteerDocument(Base):
    """One photo of an application. Only the generated file name is stored, never a path."""
    __tablename__ = "volunteer_documents"

    id = Column(Integer, primary_key=True, index=True)
    application_id = Column(Integer, ForeignKey("volunteer_applications.id"), nullable=False, index=True)
    slot = Column(String(30), nullable=False)
    file_name = Column(String(100), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    application = relationship("VolunteerApplication", back_populates="documents")


class VolunteerEvent(Base):
    """One row per stage change: who did it, when, and a note."""
    __tablename__ = "volunteer_events"

    id = Column(Integer, primary_key=True, index=True)
    application_id = Column(Integer, ForeignKey("volunteer_applications.id"), nullable=False, index=True)
    actor_id = Column(Integer, nullable=True)
    from_stage = Column(String(30), nullable=True)
    to_stage = Column(String(30), nullable=False)
    note = Column(String(500), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    application = relationship("VolunteerApplication", back_populates="events")


class ApplicationDocumentRequest(Base):
    """A staff request and its eventual replacement on the original application."""

    __tablename__ = "application_document_requests"
    __table_args__ = (
        CheckConstraint(
            "(CASE WHEN guardian_id IS NULL THEN 0 ELSE 1 END + "
            "CASE WHEN volunteer_id IS NULL THEN 0 ELSE 1 END + "
            "CASE WHEN organization_id IS NULL THEN 0 ELSE 1 END) = 1",
            name="ck_application_document_request_target",
        ),
        UniqueConstraint("guardian_id", "pending", name="uq_pending_guardian_document_request"),
        UniqueConstraint("volunteer_id", "pending", name="uq_pending_volunteer_document_request"),
        UniqueConstraint("organization_id", "pending", name="uq_pending_organization_document_request"),
    )

    id = Column(Integer, primary_key=True)
    guardian_id = Column(Integer, ForeignKey("guardians.id", ondelete="CASCADE"), index=True)
    volunteer_id = Column(Integer, ForeignKey("volunteer_applications.id", ondelete="CASCADE"), index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id", ondelete="CASCADE"), index=True)
    requested_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    slot = Column(String(30), nullable=False)
    note = Column(String(500), nullable=False)
    # NULL frees the unique pending slot while preserving completed requests for review.
    pending = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    replaced_at = Column(DateTime(timezone=True), nullable=True)


class ReplayExecution(Base):
    """Durable attempt metadata; retained when disposable synthetic fixtures are cleaned."""
    __tablename__ = "replay_executions"
    __table_args__ = (
        Index("uq_replay_active_fixture", "fixture_reference", unique=True,
              sqlite_where=text("status = 'running'")).ddl_if(dialect="sqlite"),
    )
    id = Column(String(36), primary_key=True)
    # Legacy audit rows may lack a provable fixture reference.
    fixture_reference = Column(String(50), nullable=True, index=True)
    lease_expires_at = Column(DateTime(timezone=True), nullable=True)
    incident_id = Column(Integer, nullable=True, index=True)
    guardian_id = Column(Integer, nullable=True, index=True)
    status = Column(String(20), nullable=False, default="running")
    current_state = Column(String(20), nullable=False, default="UNASSIGNED")
    started_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    retry_count = Column(Integer, nullable=False, default=0)
    previous_execution_id = Column(String(36), nullable=True)
    cleanup_status = Column(String(20), nullable=False, default="retained")
    failure = Column(Text, nullable=True)


class ReplayEvent(Base):
    __tablename__ = "replay_events"
    id = Column(Integer, primary_key=True)
    execution_id = Column(String(36), ForeignKey("replay_executions.id"), nullable=False, index=True)
    event = Column(String(30), nullable=False)
    result = Column(String(20), nullable=False)
    occurred_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    details = Column(Text, nullable=True)


class LiveLocationShare(Base):
    __tablename__ = "live_location_shares"
    __table_args__ = (UniqueConstraint("owner_id", "active"),)

    id = Column(Integer, primary_key=True)
    owner_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    incident_id = Column(Integer, ForeignKey("incidents.id", ondelete="SET NULL"), nullable=True)
    duration = Column(String(20), nullable=False)
    # NULL leaves the owner's active slot free while preserving the last shared position.
    active = Column(Boolean, nullable=True, default=True)
    started_at = Column(DateTime(timezone=True), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=True)
    updated_at = Column(DateTime(timezone=True), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    accuracy = Column(Float, nullable=True)


class LiveLocationRecipient(Base):
    __tablename__ = "live_location_recipients"

    share_id = Column(Integer, ForeignKey("live_location_shares.id", ondelete="CASCADE"), primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True)
    contact_key = Column(String(12), nullable=False)
