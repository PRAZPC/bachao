"""Applicant upload for a document requested through staff review."""
import logging
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from api import guardians, organizations, volunteers
from core.auth import get_current_user
from core.database import get_db
from model.database_models import User
from services.application_documents import DocumentRequestError, replace_document, replacement_target

router = APIRouter()
logger = logging.getLogger("bachao.api")


def directories():
    return {
        "guardian": guardians.CERT_UPLOAD_DIR,
        "volunteer": volunteers.VOLUNTEER_DOCUMENT_DIR,
        "organization": organizations.ORG_DOCUMENT_DIR,
    }


def remove_file(path):
    try:
        path.unlink(missing_ok=True)
    except OSError:
        logger.warning("Could not remove an application document")


@router.post("/{request_id}/replacement")
async def upload_replacement(
    request_id: int,
    document: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    data, extension = await organizations.read_document_image(document, label="Replacement")
    path = None
    try:
        kind, application, request = replacement_target(db, request_id, current_user.id)
        directory = Path(directories()[kind])
        directory.mkdir(parents=True, exist_ok=True)
        path = directory / f"{uuid4()}.{extension}"
        path.write_bytes(data)
        previous = replace_document(db, kind, application, request, path)
        db.commit()
    except DocumentRequestError as exc:
        db.rollback()
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except Exception as exc:
        db.rollback()
        if path is not None:
            remove_file(path)
        logger.exception("Could not save a document replacement")
        raise HTTPException(status_code=500, detail="Could not save the replacement. Try again.") from exc
    if previous:
        # Earlier applications store filenames or paths. Only remove a file in its own upload directory.
        name = Path(previous.replace("\\", "/")).name
        if name:
            remove_file(directory / name)
    return {"request_id": request_id, "message": "Replacement submitted for review"}
