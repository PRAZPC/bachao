from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from core.auth import get_current_user
from core.database import get_db
from core.phone import canonicalize_phone, canonical_phone_or_none
from model.database_models import EmergencyContact, LiveLocationRecipient, LiveLocationShare, User


router = APIRouter()


class ContactInput(BaseModel):
    name: str = Field(max_length=100)
    phone_number: str = Field(max_length=20)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        name = value.strip()
        if not name:
            raise ValueError("Enter a name.")
        return name

    @field_validator("phone_number")
    @classmethod
    def clean_phone(cls, value: str) -> str:
        return canonicalize_phone(value)


def contact_item(contact: EmergencyContact) -> dict:
    return {"id": str(contact.id), "name": contact.name, "phone_number": contact.phone_number}


def existing_contact(user: User) -> dict | None:
    if not (user.emergency_contact_name or user.emergency_contact_phone):
        return None
    return {
        "id": "primary",
        "name": user.emergency_contact_name or "",
        "phone_number": user.emergency_contact_phone or "",
    }


def owned_contact(contact_id: str, user_id: int, db: Session) -> EmergencyContact:
    if not contact_id.isascii() or not contact_id.isdecimal() or len(contact_id) > 10:
        raise HTTPException(status_code=404, detail="Contact not found")
    contact = (
        db.query(EmergencyContact)
        .filter(EmergencyContact.id == int(contact_id), EmergencyContact.user_id == user_id)
        .first()
    )
    if contact is None:
        raise HTTPException(status_code=404, detail="Contact not found")
    return contact


def revoke_contact_shares(contact_id, user_id, db):
    owned = select(LiveLocationShare.id).where(LiveLocationShare.owner_id == user_id)
    db.query(LiveLocationRecipient).filter(
        LiveLocationRecipient.contact_key == contact_id,
        LiveLocationRecipient.share_id.in_(owned),
    ).delete(synchronize_session=False)


@router.get("")
def list_contacts(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    contacts = (
        db.query(EmergencyContact)
        .filter(EmergencyContact.user_id == user.id)
        .order_by(EmergencyContact.id)
        .all()
    )
    primary = existing_contact(user)
    return {"contacts": ([primary] if primary else []) + [contact_item(contact) for contact in contacts]}


@router.post("", status_code=201)
def add_contact(body: ContactInput, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    contact = EmergencyContact(user_id=user.id, **body.model_dump())
    db.add(contact)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = (
            db.query(EmergencyContact)
            .filter_by(user_id=user.id, name=body.name, phone_number=body.phone_number)
            .one_or_none()
        )
        if existing is None:
            raise
        return contact_item(existing)
    db.refresh(contact)
    return contact_item(contact)


@router.put("/{contact_id}")
def edit_contact(contact_id: str, body: ContactInput, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if contact_id == "primary":
        if existing_contact(user) is None:
            raise HTTPException(status_code=404, detail="Contact not found")
        if canonical_phone_or_none(user.emergency_contact_phone) != body.phone_number:
            revoke_contact_shares(contact_id, user.id, db)
        user.emergency_contact_name = body.name
        user.emergency_contact_phone = body.phone_number
        db.commit()
        return existing_contact(user)

    contact = owned_contact(contact_id, user.id, db)
    if contact.phone_number != body.phone_number:
        revoke_contact_shares(contact_id, user.id, db)
    contact.name = body.name
    contact.phone_number = body.phone_number
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="This contact is already saved.")
    db.refresh(contact)
    return contact_item(contact)


@router.delete("/{contact_id}", status_code=204)
def remove_contact(contact_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if contact_id == "primary":
        if existing_contact(user) is None:
            raise HTTPException(status_code=404, detail="Contact not found")
        user.emergency_contact_name = None
        user.emergency_contact_phone = None
    else:
        db.delete(owned_contact(contact_id, user.id, db))
    revoke_contact_shares(contact_id, user.id, db)
    db.commit()
