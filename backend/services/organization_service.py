"""Organization onboarding: staged approval by Bachao staff, then members managed by the owner."""
from datetime import datetime, timezone
from typing import Optional
from sqlalchemy.orm import Session
from core.phone import canonical_phone_or_none
from model.database_models import (
    Organization, OrganizationMember, OrganizationEvent, OrganizationInvitation, OrganizationStage as S, User
)
from services.user_service import UserService

MAX_NAME_LENGTH = 200
MAX_TYPE_LENGTH = 100
from services.application_documents import DocumentRequestError, lock_application, require_no_pending_request

MAX_NOTE_LENGTH = 500
MAX_TEXT_LENGTH = 2000
MAX_MEMBERS = 50
MAX_STAFF_COUNT = 100000

# Stages an application passes through, in order. Rejection is possible before approval.
OPEN_STAGES = (S.SUBMITTED, S.VERIFIED, S.MEETING_SCHEDULED, S.TERMS_AGREED)


class OrganizationError(Exception):
    """A refused action; status_code is the HTTP status the route should answer with."""
    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


def _clean(value, label: str, max_len: int, required: bool = True) -> Optional[str]:
    value = (value or "").strip()
    if required and not value:
        raise OrganizationError(400, "%s is required" % label)
    if len(value) > max_len:
        raise OrganizationError(400, "%s must be at most %d characters" % (label, max_len))
    return value or None


def _get(org_id: int, db: Session, *, lock: bool = False) -> Organization:
    query = db.query(Organization).filter(Organization.id == org_id)
    org = (query.with_for_update() if lock else query).first()
    if not org:
        raise OrganizationError(404, "Organization not found")
    return org


def _review(org_id: int, db: Session) -> Organization:
    application = lock_application(db, "organization", org_id)
    if application is None:
        raise OrganizationError(404, "Organization not found")
    try:
        require_no_pending_request(db, "organization", application.id)
    except DocumentRequestError as error:
        raise OrganizationError(error.status_code, str(error)) from error
    return application


def _expect(org: Organization, *stages):
    if org.stage not in stages:
        wanted = " or ".join(s.value for s in stages)
        raise OrganizationError(409, "Organization is at stage '%s'; this step needs '%s'" % (org.stage.value, wanted))


def _event(org: Organization, to_stage, actor_id, note, db: Session):
    db.add(OrganizationEvent(
        organization_id=org.id,
        actor_id=actor_id,
        from_stage=org.stage.value if org.stage else None,
        to_stage=to_stage.value,
        note=(note or "")[:MAX_NOTE_LENGTH] or None,
    ))
    org.stage = to_stage


def clean_application_details(zone=None, is_public=None, staff_count=None, shift_hours=None,
                              specialization=None, emergency_vehicles=None, additional_details=None,
                              contact_phone=None) -> dict:
    """Check the optional details of an application and return them as column values. Empty means not given."""
    count = str(staff_count).strip() if staff_count is not None else ""
    staff = None
    if count:
        if not (count.isascii() and count.isdigit()) or int(count) > MAX_STAFF_COUNT:
            raise OrganizationError(400, "Number of staff must be a whole number up to %d" % MAX_STAFF_COUNT)
        staff = int(count)
    phone = None
    raw_phone = (contact_phone or "").strip()
    if raw_phone:
        phone = canonical_phone_or_none(raw_phone)
        if phone is None:
            raise OrganizationError(400, "Contact phone must be 10 digits (the +977 country code is optional)")
    return {
        "zone": _clean(zone, "Zone", MAX_NAME_LENGTH, required=False),
        "is_public": is_public if isinstance(is_public, bool) else None,
        "staff_count": staff,
        "shift_hours": _clean(shift_hours, "Shift hours", 100, required=False),
        "specialization": _clean(specialization, "Specialization", 300, required=False),
        "emergency_vehicles": _clean(emergency_vehicles, "Vehicles and equipment", 300, required=False),
        "additional_details": _clean(additional_details, "Additional details", MAX_TEXT_LENGTH, required=False),
        "contact_phone": phone,
    }


class OrganizationService:

    @staticmethod
    def create(owner_id: int, name: str, organization_type: str, document_path: str, db: Session,
               details: Optional[dict] = None, *, responsibility_acknowledged: bool = False) -> Organization:
        name = _clean(name, "Organization name", MAX_NAME_LENGTH)
        organization_type = _clean(organization_type, "Organization type", MAX_TYPE_LENGTH)
        if not db.query(User.id).filter(User.id == owner_id).with_for_update().first():
            raise OrganizationError(404, "User not found")
        existing = db.query(Organization).filter(
            Organization.owner_id == owner_id, Organization.stage.in_(OPEN_STAGES)
        ).first()
        if existing:
            raise OrganizationError(409, "You already have an organization application under review")
        org = Organization(
            name=name, organization_type=organization_type, owner_id=owner_id,
            document_path=document_path, stage=S.SUBMITTED, **(details or {}),
        )
        db.add(org)
        db.flush()
        # The owner link stays inactive until Bachao approves the organization.
        db.add(OrganizationMember(organization_id=org.id, user_id=owner_id, role="owner", is_active=False))
        db.add(OrganizationEvent(organization_id=org.id, actor_id=owner_id, from_stage=None,
                                 to_stage=S.SUBMITTED.value, note=(
                                     "Application submitted. Applicant acknowledged responsibility for verifying members."
                                     if responsibility_acknowledged else "Application submitted"
                                 )))
        db.commit()
        db.refresh(org)
        return org

    @staticmethod
    def verify(org_id: int, actor_id, note, db: Session) -> Organization:
        org = _review(org_id, db)
        _expect(org, S.SUBMITTED)
        _event(org, S.VERIFIED, actor_id, _clean(note, "Note", MAX_NOTE_LENGTH, required=False), db)
        db.commit()
        return org

    @staticmethod
    def schedule_meeting(org_id: int, actor_id, meeting_at, details, db: Session) -> Organization:
        """Set the online meeting. Allowed again while the stage is meeting_scheduled (a reschedule)."""
        org = _review(org_id, db)
        _expect(org, S.VERIFIED, S.MEETING_SCHEDULED)
        if not isinstance(meeting_at, datetime):
            raise OrganizationError(400, "Meeting date and time are required")
        details = _clean(details, "Meeting details", MAX_NOTE_LENGTH)
        org.meeting_at = meeting_at
        org.meeting_details = details
        _event(org, S.MEETING_SCHEDULED, actor_id, "Meeting set for %s" % meeting_at.strftime("%Y-%m-%d %H:%M"), db)
        db.commit()
        return org

    @staticmethod
    def record_terms(org_id: int, actor_id, needs, terms, db: Session) -> Organization:
        org = _review(org_id, db)
        _expect(org, S.MEETING_SCHEDULED)
        org.needs = _clean(needs, "Needs", MAX_TEXT_LENGTH)
        org.agreed_terms = _clean(terms, "Agreed terms", MAX_TEXT_LENGTH)
        _event(org, S.TERMS_AGREED, actor_id, "Needs and terms recorded after the meeting", db)
        db.commit()
        return org

    @staticmethod
    def approve(org_id: int, actor_id, note, db: Session) -> Organization:
        org = _review(org_id, db)
        _expect(org, S.TERMS_AGREED)
        _event(org, S.APPROVED, actor_id, _clean(note, "Note", MAX_NOTE_LENGTH, required=False), db)
        owner_link = db.query(OrganizationMember).filter(
            OrganizationMember.organization_id == org.id, OrganizationMember.user_id == org.owner_id
        ).first()
        if owner_link:
            owner_link.is_active = True
        db.commit()
        return org

    @staticmethod
    def reject(org_id: int, actor_id, reason, db: Session) -> Organization:
        org = _review(org_id, db)
        _expect(org, *OPEN_STAGES)
        reason = _clean(reason, "Reason", MAX_NOTE_LENGTH)
        org.rejection_reason = reason
        _event(org, S.REJECTED, actor_id, reason, db)
        db.commit()
        return org

    @staticmethod
    def accounts_for_user(user_id: int, db: Session, organization_id: int | None = None) -> list[Organization]:
        owned = db.query(Organization).filter(Organization.owner_id == user_id)
        memberships = db.query(OrganizationMember).join(Organization).filter(
            OrganizationMember.user_id == user_id, OrganizationMember.is_active.is_(True),
            Organization.stage == S.APPROVED,
        )
        if organization_id is not None:
            owned = owned.filter(Organization.id == organization_id)
            memberships = memberships.filter(OrganizationMember.organization_id == organization_id)
        accounts = {org.id: org for org in owned.order_by(Organization.id.desc()).all()}
        accounts.update((link.organization_id, link.organization) for link in memberships.order_by(OrganizationMember.id)
                        if link.organization_id not in accounts)
        return list(accounts.values())

    @staticmethod
    def get_for_user(user_id: int, db: Session, organization_id: int | None = None) -> Optional[Organization]:
        """The selected accessible workspace, or the user's default workspace when no ID is given."""
        return next(iter(OrganizationService.accounts_for_user(user_id, db, organization_id)), None)

    @staticmethod
    def update_profile(org_id: int, actor: User, name: str, zone: str | None,
                       contact_phone: str | None, db: Session) -> Organization:
        org = _get(org_id, db)
        if org.owner_id != actor.id:
            raise OrganizationError(403, "Only the organization owner can edit its details")
        _expect(org, S.APPROVED)
        values = clean_application_details(zone=zone, contact_phone=contact_phone)
        org.name = _clean(name, "Organization name", MAX_NAME_LENGTH)
        org.zone = values["zone"]
        org.contact_phone = values["contact_phone"]
        db.commit()
        db.refresh(org)
        return org

    @staticmethod
    def leave(org_id: int, actor: User, db: Session) -> None:
        org = _get(org_id, db, lock=True)
        if org.owner_id == actor.id:
            raise OrganizationError(409, "The organization owner cannot leave")
        link = db.query(OrganizationMember).filter_by(
            organization_id=org.id, user_id=actor.id, is_active=True,
        ).first()
        if link is None:
            raise OrganizationError(404, "You are not an active member of this organization")
        db.delete(link)
        db.commit()

    @staticmethod
    def add_member(org_id: int, actor: User, phone_number: str, db: Session) -> OrganizationMember:
        org, user = OrganizationService.member_candidate(org_id, actor, phone_number, db)
        member = OrganizationService.activate_member(org, user, db)
        db.commit()
        db.refresh(member)
        return member

    @staticmethod
    def member_candidate(org_id: int, actor: User, phone_number: str, db: Session) -> tuple[Organization, User]:
        from services.ability_service import can_manage_members

        org = _get(org_id, db, lock=True)
        if not can_manage_members(org, actor.id, db):
            raise OrganizationError(403, "You may not add members to this organization")
        _expect(org, S.APPROVED)
        canonical = canonical_phone_or_none(phone_number)
        if canonical is None:
            raise OrganizationError(400, "Phone number must be 10 digits (the +977 country code is optional)")
        user = UserService.get_user_by_phone(canonical, db)
        if not user or not user.is_active:
            raise OrganizationError(404, "No registered user with that phone number")
        if org.owner_id == user.id or db.query(OrganizationMember).filter_by(organization_id=org.id, user_id=user.id).first():
            raise OrganizationError(409, "That user is already a member")
        return org, user

    @staticmethod
    def activate_member(org: Organization, user: User, db: Session) -> OrganizationMember:
        active = db.query(OrganizationMember).filter_by(organization_id=org.id, is_active=True).count()
        if active >= MAX_MEMBERS:
            raise OrganizationError(409, "Member limit reached")
        member = OrganizationMember(organization_id=org.id, user_id=user.id, role="member", is_active=True)
        db.add(member)
        return member

    @staticmethod
    def invite_member(org_id: int, actor: User, phone_number: str, db: Session) -> OrganizationInvitation:
        org, user = OrganizationService.member_candidate(org_id, actor, phone_number, db)
        row = db.query(OrganizationInvitation).filter_by(organization_id=org.id, invitee_id=user.id).first()
        if row is None:
            row = OrganizationInvitation(organization_id=org.id, invitee_id=user.id, invited_by=actor.id, status="pending")
            db.add(row)
        elif row.status != "pending" or row.invited_by != actor.id:
            row.status = "pending"
            row.invited_by = actor.id
            row.created_at = datetime.now(timezone.utc)
        db.commit()
        return row

    @staticmethod
    def pending_invitations(user_id: int, db: Session):
        return (db.query(OrganizationInvitation, Organization.name).join(Organization)
                .filter(OrganizationInvitation.invitee_id == user_id, OrganizationInvitation.status == "pending",
                        Organization.stage == S.APPROVED)
                .order_by(OrganizationInvitation.id.desc()).all())

    @staticmethod
    def respond_to_invitation(invite_id: int, actor: User, decision: str, db: Session) -> OrganizationInvitation:
        from services.ability_service import can_manage_members

        query = db.query(OrganizationInvitation).filter_by(id=invite_id, invitee_id=actor.id)
        invitation = query.first()
        if invitation is None:
            raise OrganizationError(404, "Invitation not found")
        org = _get(invitation.organization_id, db, lock=True)
        invitation = query.populate_existing().with_for_update().one()
        if invitation.status == decision:
            return invitation
        if invitation.status != "pending":
            raise OrganizationError(409, "This invitation has already been answered")
        if decision == "accepted":
            _expect(org, S.APPROVED)
            if not can_manage_members(org, invitation.invited_by, db):
                raise OrganizationError(409, "The person who sent this invitation can no longer add members")
            membership = db.query(OrganizationMember).filter_by(organization_id=org.id, user_id=actor.id).first()
            if membership is None:
                OrganizationService.activate_member(org, actor, db)
            elif not membership.is_active:
                raise OrganizationError(409, "This membership is no longer active")
        invitation.status = decision
        db.commit()
        return invitation

    @staticmethod
    def remove_member(org_id: int, actor: User, user_id: int, db: Session) -> None:
        org = _get(org_id, db, lock=True)
        from services.ability_service import can_manage_members
        if not can_manage_members(org, actor.id, db):
            raise OrganizationError(403, "You may not remove members from this organization")
        link = db.query(OrganizationMember).filter(
            OrganizationMember.organization_id == org.id, OrganizationMember.user_id == user_id
        ).first()
        if not link:
            raise OrganizationError(404, "That user is not a member")
        if link.role == "owner":
            raise OrganizationError(409, "The owner cannot be removed")
        db.delete(link)
        db.commit()

    @staticmethod
    def assignable_roles(db: Session) -> list:
        """Role names a member can be given: every role except owner."""
        from services.ability_service import OrganizationRole
        return sorted(r.name for r in db.query(OrganizationRole).all() if r.name != "owner")

    @staticmethod
    def set_member_role(org_id: int, actor: User, user_id: int, role: str, db: Session) -> OrganizationMember:
        org = _get(org_id, db, lock=True)
        from services.ability_service import can_manage_members
        if not can_manage_members(org, actor.id, db):
            raise OrganizationError(403, "You may not change roles in this organization")
        _expect(org, S.APPROVED)
        link = db.query(OrganizationMember).filter(
            OrganizationMember.organization_id == org.id, OrganizationMember.user_id == user_id
        ).first()
        if not link:
            raise OrganizationError(404, "That user is not a member")
        if link.role == "owner" or link.user_id == org.owner_id:
            raise OrganizationError(409, "The owner's role cannot be changed")
        name = str(role or "").strip().lower()
        if name not in OrganizationService.assignable_roles(db):
            raise OrganizationError(400, "That role cannot be assigned")
        link.role = name
        db.commit()
        db.refresh(link)
        return link
