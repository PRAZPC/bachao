"""Details a guardian chooses to share for one active response."""

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.exc import IntegrityError

from core.phone import canonical_phone_or_none
from model.database_models import Guardian, GuardianResponseDetails, Incident, IncidentStatus, User

OPEN_STATUSES = (IncidentStatus.ACTIVE, IncidentStatus.IN_PROGRESS)


class ResponseDetailsInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    vehicle: str = Field(default="", max_length=100)
    plate: str = Field(default="", max_length=24)
    share_phone: bool = False


def account_phone(user):
    number = canonical_phone_or_none(user.phone_number) if user and user.is_active and user.is_verified else None
    return "+977" + number if number else None


def my_response(incident_id, user, db, lock=False):
    query = db.query(Incident).join(Guardian, Guardian.id == Incident.assigned_guardian_id).filter(
        Incident.id == incident_id, Incident.status.in_(OPEN_STATUSES), Incident.creator_id.isnot(None),
        Guardian.user_id == user.id, Guardian.is_approved.is_(True),
    )
    if lock:
        query = query.with_for_update()
    incident = query.first()
    if incident is None:
        raise HTTPException(status_code=404, detail="This response is no longer available.")
    return incident


def owner_view(details, user):
    can_share_phone = account_phone(user) is not None
    return {
        "vehicle": (details.vehicle or "") if details else "",
        "plate": (details.plate or "") if details else "",
        "share_phone": bool(details and details.share_phone and can_share_phone),
        "can_share_phone": can_share_phone,
    }


def get_mine(incident_id, user, db):
    incident = my_response(incident_id, user, db)
    return owner_view(db.get(GuardianResponseDetails, (incident.id, incident.assigned_guardian_id)), user)


def save(incident_id, body, user, db):
    if body.plate and not body.vehicle:
        raise HTTPException(status_code=422, detail="Enter the vehicle before adding its plate.")
    if body.share_phone and not account_phone(user):
        raise HTTPException(status_code=422, detail="A verified account number is required to offer calls.")
    incident = my_response(incident_id, user, db, lock=True)
    details = db.get(GuardianResponseDetails, (incident.id, incident.assigned_guardian_id))
    if details is None:
        details = GuardianResponseDetails(incident_id=incident.id, guardian_id=incident.assigned_guardian_id)
        db.add(details)
    details.vehicle = body.vehicle or None
    details.plate = body.plate or None
    details.share_phone = body.share_phone
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Response details changed. Try saving again.") from exc
    return owner_view(details, user)


def active_guardian(incident, guardian):
    return (incident.status in OPEN_STATUSES and guardian and guardian.is_approved and
            guardian.user and guardian.user.is_active)


def public_details(incident, guardian, accepted, db):
    if not active_guardian(incident, guardian):
        return {}
    details = db.get(GuardianResponseDetails, (incident.id, guardian.id))
    return {
        "vehicle": details.vehicle if details else None,
        "vehicle_plate": details.plate if details else None,
        "can_call": bool(details and details.share_phone and account_phone(guardian.user)),
        "assignment_reason": "This guardian accepted your report." if accepted else None,
    }


def get_phone_for_reporter(external_id, user: User, db):
    incident = db.query(Incident).filter_by(external_id=external_id, creator_id=user.id).first()
    if incident is not None and active_guardian(incident, incident.assigned_guardian):
        guardian = incident.assigned_guardian
        details = db.get(GuardianResponseDetails, (incident.id, guardian.id))
        if details and details.share_phone:
            number = account_phone(guardian.user)
            if number:
                return {"phone": number}
    raise HTTPException(status_code=404, detail="A direct number is unavailable for this response.")
