"""Volunteer applications: staged approval by Bachao staff. An approved volunteer has a status only for now."""
import logging
import os
from typing import Optional
from sqlalchemy.orm import Session
from model.database_models import (
    VolunteerApplication, VolunteerDocument, VolunteerEvent, VolunteerStage as S, User
)

from services.application_documents import DOCUMENT_LABELS, DocumentRequestError, lock_application, require_no_pending_request

MAX_NOTE_LENGTH = 500

# Stages an application passes through, in order. Rejection is possible before approval.
OPEN_STAGES = (S.SUBMITTED, S.VERIFIED)

SLOT_LABELS = DOCUMENT_LABELS["volunteer"]


class VolunteerError(Exception):
    """A refused action; status_code is the HTTP status the route should answer with."""
    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


def _clean(value, label: str, max_len: int, required: bool = True) -> Optional[str]:
    value = (value or "").strip()
    if required and not value:
        raise VolunteerError(400, "%s is required" % label)
    if len(value) > max_len:
        raise VolunteerError(400, "%s must be at most %d characters" % (label, max_len))
    return value or None


def _review(application_id: int, db: Session) -> VolunteerApplication:
    application = lock_application(db, "volunteer", application_id)
    if application is None:
        raise VolunteerError(404, "Volunteer application not found")
    try:
        require_no_pending_request(db, "volunteer", application.id)
    except DocumentRequestError as error:
        raise VolunteerError(error.status_code, str(error)) from error
    return application


def _expect(application: VolunteerApplication, *stages):
    if application.stage not in stages:
        wanted = " or ".join(s.value for s in stages)
        raise VolunteerError(409, "Volunteer application is at stage '%s'; this step needs '%s'" % (application.stage.value, wanted))


def _event(application: VolunteerApplication, to_stage, actor_id, note, db: Session):
    db.add(VolunteerEvent(
        application_id=application.id,
        actor_id=actor_id,
        from_stage=application.stage.value if application.stage else None,
        to_stage=to_stage.value,
        note=(note or "")[:MAX_NOTE_LENGTH] or None,
    ))
    application.stage = to_stage


def remove_document_files(application: VolunteerApplication, directory: str) -> int:
    """Delete the stored photos of an application from directory and return how many were removed.
    Only the file name is used, so a stored value cannot point outside the folder. The database rows stay."""
    removed = 0
    for document in application.documents:
        name = os.path.basename((document.file_name or "").replace("\\", "/"))
        if not name:
            continue
        path = os.path.join(directory, name)
        try:
            if os.path.isfile(path):
                os.remove(path)
                removed += 1
        except OSError:
            logging.getLogger("bachao.api").warning("Could not remove volunteer photo %s", name)
    return removed


def clean_volunteer_details(license_number, specialization, years_of_experience=None,
                            organization_name=None, contact_phone=None) -> dict:
    """Check the details of an application and return them as column values. Empty optional values become None."""
    return {
        "license_number": _clean(license_number, "License number", 100),
        "specialization": _clean(specialization, "Specialization", 100),
        "years_of_experience": _clean(years_of_experience, "Years of experience", 50, required=False),
        "organization_name": _clean(organization_name, "Organization", 200, required=False),
        "contact_phone": _clean(contact_phone, "Phone number", 30, required=False),
    }


class VolunteerService:

    @staticmethod
    def create(user_id: int, details: dict, files, db: Session) -> VolunteerApplication:
        """files is a list of (slot, stored file name). The profile photo is required."""
        if not db.query(User).filter(User.id == user_id).first():
            raise VolunteerError(404, "User not found")
        slots = {}
        for slot, file_name in files:
            if slot not in SLOT_LABELS:
                raise VolunteerError(400, "Unknown document slot")
            slots[slot] = file_name
        if "profile_photo" not in slots:
            raise VolunteerError(400, "Profile photo is required")
        existing = db.query(VolunteerApplication).filter(
            VolunteerApplication.user_id == user_id, VolunteerApplication.stage != S.REJECTED
        ).first()
        if existing:
            raise VolunteerError(409, "You already have a volunteer application")
        application = VolunteerApplication(user_id=user_id, stage=S.SUBMITTED, **(details or {}))
        db.add(application)
        db.flush()
        for slot, file_name in slots.items():
            db.add(VolunteerDocument(application_id=application.id, slot=slot, file_name=file_name))
        db.add(VolunteerEvent(application_id=application.id, actor_id=user_id, from_stage=None,
                              to_stage=S.SUBMITTED.value, note="Application submitted"))
        db.commit()
        db.refresh(application)
        return application

    @staticmethod
    def verify(application_id: int, actor_id, note, db: Session) -> VolunteerApplication:
        application = _review(application_id, db)
        _expect(application, S.SUBMITTED)
        _event(application, S.VERIFIED, actor_id, _clean(note, "Note", MAX_NOTE_LENGTH, required=False), db)
        db.commit()
        return application

    @staticmethod
    def approve(application_id: int, actor_id, note, db: Session) -> VolunteerApplication:
        application = _review(application_id, db)
        _expect(application, S.VERIFIED)
        _event(application, S.APPROVED, actor_id, _clean(note, "Note", MAX_NOTE_LENGTH, required=False), db)
        db.commit()
        return application

    @staticmethod
    def reject(application_id: int, actor_id, reason, db: Session, document_dir: Optional[str] = None) -> VolunteerApplication:
        """Reject an open application. With document_dir, its photos are deleted from that folder (the rows and the audit trail stay)."""
        application = _review(application_id, db)
        _expect(application, *OPEN_STAGES)
        reason = _clean(reason, "Reason", MAX_NOTE_LENGTH)
        application.rejection_reason = reason
        _event(application, S.REJECTED, actor_id, reason, db)
        db.commit()
        if document_dir:
            try:
                remove_document_files(application, document_dir)
            except Exception:
                logging.getLogger("bachao.api").exception("Could not remove the photos of rejected volunteer application %s", application_id)
        return application

    @staticmethod
    def get_for_user(user_id: int, db: Session) -> Optional[VolunteerApplication]:
        """The user's latest application (any stage), or None."""
        return db.query(VolunteerApplication).filter(
            VolunteerApplication.user_id == user_id
        ).order_by(VolunteerApplication.id.desc()).first()
