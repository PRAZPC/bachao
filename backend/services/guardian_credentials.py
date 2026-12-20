"""Private supplemental guardian credentials and staff review."""
from datetime import datetime, timezone
from pathlib import Path
import logging
import re
import uuid

from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from model.database_models import GuardianCredential

DOCUMENT_DIR = Path("uploads/guardian_credentials")
KINDS = frozenset(("First aid", "Vehicle", "Licence", "Other"))
LIMIT = 20
logger = logging.getLogger("bachao.guardian_credentials")


def document_path(name: str | None) -> Path:
    if not name or not re.fullmatch(r"[0-9a-f]{32}\.(jpg|png)", name):
        raise HTTPException(404, "Credential photo not found")
    return DOCUMENT_DIR / name


def serialize(credential: GuardianCredential) -> dict:
    return {
        "id": credential.id,
        "kind": credential.kind,
        "details": credential.details,
        "status": credential.status,
        "reference": f"CR-{credential.id:06d}",
        "created_at": credential.created_at.isoformat(),
        "reviewed_at": credential.reviewed_at.isoformat() if credential.reviewed_at else None,
        "review_note": credential.review_note,
    }


def find(credential_id: int, db: Session, guardian_id: int | None = None) -> GuardianCredential:
    query = db.query(GuardianCredential).filter(
        GuardianCredential.id == credential_id, GuardianCredential.status != "removed",
    )
    if guardian_id is not None:
        query = query.filter(GuardianCredential.guardian_id == guardian_id)
    row = query.one_or_none()
    if row is None:
        raise HTTPException(404, "Credential not found")
    return row


def submitted(guardian_id: int, request_key: str, db: Session) -> GuardianCredential | None:
    row = db.query(GuardianCredential).filter_by(guardian_id=guardian_id, request_key=request_key).one_or_none()
    if row and row.status == "removed":
        raise HTTPException(409, "This credential was removed. Start a new submission.")
    return row


def create(guardian_id: int, request_key: str, kind: str, details: str,
           data: bytes, extension: str, db: Session) -> GuardianCredential:
    existing = submitted(guardian_id, request_key, db)
    if existing is not None:
        return existing
    count = db.query(GuardianCredential).filter(
        GuardianCredential.guardian_id == guardian_id, GuardianCredential.status != "removed",
    ).count()
    if count >= LIMIT:
        raise HTTPException(409, "Credential limit reached")
    name = uuid.uuid4().hex + "." + extension
    path = document_path(name)
    path.parent.mkdir(parents=True, exist_ok=True)
    try:
        with path.open("xb") as uploaded:
            uploaded.write(data)
        row = GuardianCredential(guardian_id=guardian_id, request_key=request_key, kind=kind,
                                 details=details, document_name=name, status="pending")
        db.add(row)
        db.commit()
    except IntegrityError:
        db.rollback()
        path.unlink(missing_ok=True)
        duplicate = submitted(guardian_id, request_key, db)
        if duplicate is not None:
            return duplicate
        raise
    except Exception:
        db.rollback()
        path.unlink(missing_ok=True)
        raise
    db.refresh(row)
    return row


def remove(guardian_id: int, credential_id: int, db: Session) -> None:
    row = find(credential_id, db, guardian_id)
    old_document = row.document_name
    row.document_name = None
    row.status = "removed"
    db.commit()
    if old_document:
        try:
            document_path(old_document).unlink(missing_ok=True)
        except (OSError, HTTPException):
            logger.warning("Could not remove credential photo for credential %s", credential_id)


def review(credential_id: int, staff_id: int, decision: str, note: str, db: Session) -> None:
    if decision not in ("approved", "rejected"):
        raise HTTPException(400, "Choose Approve or Decline")
    note = note.strip()
    if len(note) > 250 or (decision == "rejected" and not note):
        raise HTTPException(400, "Enter a review note up to 250 characters when declining a credential")
    row = find(credential_id, db)
    changed = db.query(GuardianCredential).filter_by(id=row.id, status="pending").update({
        "status": decision, "review_note": note or None, "reviewed_by": staff_id,
        "reviewed_at": datetime.now(timezone.utc),
    })
    if not changed:
        raise HTTPException(409, "This credential has already been reviewed")
    db.commit()
