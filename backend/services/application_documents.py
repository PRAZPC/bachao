"""Document corrections keep the applicant, application ID, and other uploads intact."""
from datetime import datetime, timezone

from sqlalchemy import func
from sqlalchemy.exc import IntegrityError

from model.database_models import (
    ApplicationDocumentRequest, Guardian, Organization, OrganizationEvent, OrganizationStage,
    VolunteerApplication, VolunteerDocument, VolunteerEvent, VolunteerStage,
)


class DocumentRequestError(ValueError):
    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code


MODELS = {
    "guardian": (Guardian, ApplicationDocumentRequest.guardian_id, Guardian.user_id),
    "volunteer": (VolunteerApplication, ApplicationDocumentRequest.volunteer_id, VolunteerApplication.user_id),
    "organization": (Organization, ApplicationDocumentRequest.organization_id, Organization.owner_id),
}
DOCUMENT_LABELS = {
    "guardian": {"certificate_photo": "Guardian certificate"},
    "volunteer": {
        "profile_photo": "Profile photo", "medical_id": "Medical ID / licence", "police_id": "Police ID",
        "certifications": "Certifications", "additional_cert_1": "Additional certificate 1",
        "additional_cert_2": "Additional certificate 2",
    },
    "organization": {"registration_document": "Organization registration document"},
}


def lock_application(db, kind, application_id, owner_id=None):
    """Serialize corrections and review actions, including in SQLite."""
    model, _, owner = MODELS[kind]
    query = db.query(model).filter(model.id == application_id)
    if owner_id is not None:
        query = query.filter(owner == owner_id)
    values = {model.id: model.id}
    if hasattr(model, "updated_at"):
        values[model.updated_at] = model.updated_at
    if not query.update(values, synchronize_session=False):
        return None
    return query.populate_existing().one()


def latest_request(db, kind, application_id, since=None):
    _, field, _ = MODELS[kind]
    query = db.query(ApplicationDocumentRequest).filter(field == application_id)
    if since is not None:
        query = query.filter(ApplicationDocumentRequest.created_at >= since)
    return query.order_by(ApplicationDocumentRequest.id.desc()).first()


def request_details(kind, request):
    if request is None:
        return None
    return {
        "id": request.id,
        "document_label": DOCUMENT_LABELS[kind][request.slot],
        "note": request.note,
        "pending": request.pending is True,
    }


def status_details(db, kind, application_id, since=None):
    return request_details(kind, latest_request(db, kind, application_id, since))


def dashboard_requests(db, kind, applications):
    if not applications:
        return {}
    _, field, _ = MODELS[kind]
    ids = [application.id for application in applications]
    latest_ids = db.query(func.max(ApplicationDocumentRequest.id)).filter(field.in_(ids)).group_by(field)
    if kind == "guardian":
        latest_ids = latest_ids.join(Guardian, field == Guardian.id).filter(
            ApplicationDocumentRequest.created_at >= Guardian.created_at,
        )
    requests = db.query(ApplicationDocumentRequest).filter(ApplicationDocumentRequest.id.in_(latest_ids)).all()
    return {getattr(request, field.key): request_details(kind, request) for request in requests}


def require_no_pending_request(db, kind, application_id):
    request = latest_request(db, kind, application_id)
    if request is not None and request.pending:
        raise DocumentRequestError(409, "Wait for the applicant to replace the requested document.")


def is_open(kind, application):
    if kind == "guardian":
        return not application.is_approved and not application.rejection_reason
    return application.stage.value not in {"approved", "rejected"}


def create_request(db, kind, application_id, slot, note, staff_id):
    if kind not in MODELS or slot not in DOCUMENT_LABELS[kind]:
        raise DocumentRequestError(400, "Choose a document from this application.")
    note = note.strip()
    if not note or len(note) > 500:
        raise DocumentRequestError(400, "Explain what needs to change in 1 to 500 characters.")
    application = lock_application(db, kind, application_id)
    if application is None:
        raise DocumentRequestError(404, "Application not found.")
    if not is_open(kind, application):
        raise DocumentRequestError(409, "Only applications still in review can receive a document request.")
    require_no_pending_request(db, kind, application_id)
    _, field, _ = MODELS[kind]
    request = ApplicationDocumentRequest(
        **{field.key: application_id}, requested_by=staff_id, slot=slot, note=note, pending=True,
        created_at=datetime.now(timezone.utc),
    )
    db.add(request)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise DocumentRequestError(409, "This application already has an open document request.") from exc
    return request


def replacement_target(db, request_id, owner_id):
    request = db.get(ApplicationDocumentRequest, request_id)
    if request is None:
        raise DocumentRequestError(404, "Document request not found.")
    for kind, (_, field, _) in MODELS.items():
        application_id = getattr(request, field.key)
        if application_id is not None:
            break
    application = lock_application(db, kind, application_id, owner_id)
    if application is None:
        raise DocumentRequestError(404, "Document request not found.")
    db.refresh(request)
    if not request.pending or not is_open(kind, application):
        raise DocumentRequestError(409, "This document request is no longer open.")
    return kind, application, request


def replace_document(db, kind, application, request, path):
    if kind == "guardian":
        previous = application.certificate_photo_path
        application.certificate_photo_path = str(path)
    elif kind == "organization":
        previous = application.document_path
        application.document_path = str(path)
        db.add(OrganizationEvent(
            organization_id=application.id, actor_id=application.owner_id,
            from_stage=application.stage.value, to_stage=OrganizationStage.SUBMITTED.value,
            note="Requested registration document replaced",
        ))
        application.stage = OrganizationStage.SUBMITTED
    else:
        document = next((item for item in application.documents if item.slot == request.slot), None)
        previous = document.file_name if document is not None else None
        if document is None:
            db.add(VolunteerDocument(application_id=application.id, slot=request.slot, file_name=path.name))
        else:
            document.file_name = path.name
        db.add(VolunteerEvent(
            application_id=application.id, actor_id=application.user_id,
            from_stage=application.stage.value, to_stage=VolunteerStage.SUBMITTED.value,
            note="Requested volunteer document replaced",
        ))
        application.stage = VolunteerStage.SUBMITTED
    request.pending = None
    request.replaced_at = datetime.now(timezone.utc)
    return previous
