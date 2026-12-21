"""Explicit, account-scoped live location shares with emergency contacts."""

from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from api.emergency_contacts import list_contacts
from core.auth import get_current_user
from core.database import get_db
from core.phone import canonical_phone_or_none
from model.database_models import Incident, IncidentStatus, LiveLocationRecipient, LiveLocationShare, User

router = APIRouter()
OPEN_REPORTS = (IncidentStatus.ACTIVE, IncidentStatus.IN_PROGRESS)


class Position(BaseModel):
    latitude: float = Field(ge=-90, le=90, allow_inf_nan=False)
    longitude: float = Field(ge=-180, le=180, allow_inf_nan=False)
    accuracy: float | None = Field(default=None, ge=0, allow_inf_nan=False)


class StartShare(BaseModel):
    contact_ids: list[str] = Field(min_length=1, max_length=20)
    duration: Literal["hour", "manual", "report"]
    reference: str | None = Field(default=None, max_length=64)
    position: Position


def utc(value):
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


def is_live(share, db, now):
    if not share.active or (share.expires_at and utc(share.expires_at) <= now):
        return False
    if share.duration != "report":
        return True
    incident = db.get(Incident, share.incident_id) if share.incident_id is not None else None
    return bool(incident and incident.status in OPEN_REPORTS)


def contact_accounts(owner, db):
    contacts = list_contacts(owner, db)["contacts"]
    phones = {canonical_phone_or_none(contact["phone_number"]) for contact in contacts}
    phones.discard(None)
    numbers = [variant for phone in phones for variant in (phone, "+977" + phone, "977" + phone)]
    accounts = {
        canonical_phone_or_none(account.phone_number): account.id
        for account in db.query(User).filter(
            User.phone_number.in_(numbers), User.id != owner.id, User.is_active.is_(True),
        )
    }
    return {contact["id"]: (contact["name"], accounts.get(canonical_phone_or_none(contact["phone_number"])))
            for contact in contacts}


def payload(share, db, now):
    return {
        "id": share.id, "active": is_live(share, db, now),
        "duration": share.duration, "expires_at": utc(share.expires_at).isoformat() if share.expires_at else None,
        "started_at": utc(share.started_at).isoformat(), "updated_at": utc(share.updated_at).isoformat(),
        "latitude": share.latitude, "longitude": share.longitude, "accuracy": share.accuracy,
    }


def sender_payload(share, user, db, now):
    contacts = contact_accounts(user, db)
    names = [
        contacts[row.contact_key][0]
        for row in db.query(LiveLocationRecipient).filter_by(share_id=share.id)
        if row.contact_key in contacts and contacts[row.contact_key][1] == row.user_id
    ]
    result = payload(share, db, now)
    return {**result, "active": result["active"] and bool(names), "recipients": names}


def owned_share(share_id, user, db):
    share = db.query(LiveLocationShare).filter_by(id=share_id, owner_id=user.id).with_for_update().first()
    if share is None:
        raise HTTPException(status_code=404, detail="Location share not found")
    return share


@router.get("/recipients")
def recipients(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"contacts": [
        {"id": key, "name": name, "available": account is not None}
        for key, (name, account) in contact_accounts(user, db).items()
    ]}


@router.get("/mine")
def mine(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    share = db.query(LiveLocationShare).filter_by(owner_id=user.id).order_by(LiveLocationShare.id.desc()).first()
    return {"share": sender_payload(share, user, db, datetime.now(timezone.utc)) if share else None}


@router.post("", status_code=201)
def start(body: StartShare, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    contacts = contact_accounts(user, db)
    selected = {}
    for key in body.contact_ids:
        _, account = contacts.get(key, ("", None))
        if account is None:
            raise HTTPException(status_code=400, detail="Choose saved contacts with a Bachao account.")
        selected[account] = key

    incident = None
    if body.duration == "report":
        incident = db.query(Incident).filter(
            Incident.external_id == body.reference, Incident.creator_id == user.id,
            Incident.status.in_(OPEN_REPORTS),
        ).first()
        if incident is None:
            raise HTTPException(status_code=409, detail="This report is no longer active.")

    current = db.query(LiveLocationShare).filter_by(owner_id=user.id, active=True).with_for_update().first()
    if current:
        if sender_payload(current, user, db, now)["active"]:
            raise HTTPException(status_code=409, detail="Stop the current share before starting another.")
        current.active = None
        db.flush()

    share = LiveLocationShare(owner_id=user.id, incident_id=incident.id if incident else None,
                              duration=body.duration, active=True, started_at=now, updated_at=now,
                              expires_at=now + timedelta(hours=1) if body.duration == "hour" else None,
                              **body.position.model_dump())
    try:
        db.add(share)
        db.flush()
        db.add_all([LiveLocationRecipient(share_id=share.id, user_id=account, contact_key=key)
                    for account, key in selected.items()])
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="A location share is already active.") from exc
    return sender_payload(share, user, db, now)


@router.put("/{share_id}/position")
def position(share_id: int, body: Position, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    share = owned_share(share_id, user, db)
    now = datetime.now(timezone.utc)
    if not sender_payload(share, user, db, now)["active"]:
        raise HTTPException(status_code=409, detail="Location sharing has ended.")
    # The conditional write also prevents a stale update after Stop on SQLite.
    changed = db.query(LiveLocationShare).filter_by(id=share.id, active=True).update(
        {**body.model_dump(), "updated_at": now}, synchronize_session=False,
    )
    if not changed:
        raise HTTPException(status_code=409, detail="Location sharing has ended.")
    db.commit()
    return {"updated_at": now.isoformat()}


@router.post("/{share_id}/stop")
def stop(share_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    share = owned_share(share_id, user, db)
    share.active = None
    db.commit()
    return sender_payload(share, user, db, datetime.now(timezone.utc))


@router.get("/received")
def received(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(LiveLocationShare, LiveLocationRecipient, User).join(
        LiveLocationRecipient, LiveLocationRecipient.share_id == LiveLocationShare.id,
    ).join(User, User.id == LiveLocationShare.owner_id).filter(
        LiveLocationRecipient.user_id == user.id, User.is_active.is_(True),
    ).order_by(LiveLocationShare.id.desc()).all()
    now = datetime.now(timezone.utc)
    shares = []
    seen = set()
    for share, recipient, owner in rows:
        if owner.id in seen:
            continue
        seen.add(owner.id)
        contact = contact_accounts(owner, db).get(recipient.contact_key)
        if contact and contact[1] == user.id:
            shares.append({**payload(share, db, now), "sender": owner.name})
    return {"shares": shares}
