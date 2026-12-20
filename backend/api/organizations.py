from base64 import b64encode
import logging
import os
import uuid
from typing import Literal, Optional
from fastapi import APIRouter, File, UploadFile, Form, HTTPException, Depends, Response
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from core.database import get_db
from core.auth import get_current_user
from model.database_models import User, Organization, OrganizationLogo, OrganizationStage
from services.organization_service import OrganizationService, OrganizationError, OPEN_STAGES, clean_application_details
from services.ability_service import can_manage_members
from api.guardians import MAX_CERTIFICATE_BYTES, IMAGE_SIGNATURES

from services.application_documents import status_details

router = APIRouter()

# The folder is created when the first document arrives, not at import.
ORG_DOCUMENT_DIR = "uploads/organization_documents"


async def read_document_image(file: UploadFile, label: str = "Registration document"):
    """Return (bytes, extension) for a JPEG or PNG within the size limit, otherwise raise 400"""
    if file.content_type not in ("image/jpeg", "image/png", "image/jpg"):
        raise HTTPException(status_code=400, detail=f"{label} must be a JPEG or PNG image")
    data = await file.read(MAX_CERTIFICATE_BYTES + 1)
    if len(data) > MAX_CERTIFICATE_BYTES:
        raise HTTPException(status_code=400, detail=f"{label} must be 5 MB or smaller")
    for signature, extension in IMAGE_SIGNATURES:
        if data.startswith(signature):
            return data, extension
    raise HTTPException(status_code=400, detail=f"{label} must be a JPEG or PNG image")


def serialize_organization(org, viewer_id: int) -> dict:
    is_owner = org.owner_id == viewer_id
    data = {
        "id": org.id,
        "name": org.name,
        "organization_type": org.organization_type,
        "zone": org.zone,
        "stage": org.stage.value,
        "is_owner": is_owner,
        "created_at": org.created_at.isoformat() if org.created_at else None,
    }
    if is_owner:
        data["contact_phone"] = org.contact_phone
        if org.rejection_reason:
            data["rejection_reason"] = org.rejection_reason
        if org.meeting_at:
            data["meeting_at"] = org.meeting_at.isoformat()
            data["meeting_details"] = org.meeting_details
        if org.needs:
            data["needs"] = org.needs
            data["agreed_terms"] = org.agreed_terms
    if org.stage == OrganizationStage.APPROVED:
        data["members"] = [
            {"user_id": m.user_id, "name": m.user.name if m.user else None,
             "phone_number": m.user.phone_number if m.user else None, "role": m.role}
            for m in org.members if m.is_active
        ]
    return data


def _refuse(error: OrganizationError):
    raise HTTPException(status_code=error.status_code, detail=error.message)


@router.post('/register')
async def register_organization(
    name: str = Form(...),
    organization_type: str = Form(...),
    document: UploadFile = File(...),
    zone: Optional[str] = Form(None),
    is_public: Optional[bool] = Form(None),
    staff_count: Optional[str] = Form(None),
    shift_hours: Optional[str] = Form(None),
    specialization: Optional[str] = Form(None),
    emergency_vehicles: Optional[str] = Form(None),
    additional_details: Optional[str] = Form(None),
    contact_phone: Optional[str] = Form(None),
    responsibility_acknowledged: Optional[bool] = Form(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Apply to register an organization; the signed-in user becomes its owner once Bachao approves it"""
    try:
        details = clean_application_details(
            zone, is_public, staff_count, shift_hours, specialization, emergency_vehicles, additional_details,
            contact_phone
        )
    except OrganizationError as e:
        _refuse(e)
    if responsibility_acknowledged is False:
        raise HTTPException(status_code=400, detail="Confirm responsibility for verifying organization members")
    data, extension = await read_document_image(document)
    os.makedirs(ORG_DOCUMENT_DIR, exist_ok=True)
    path = os.path.join(ORG_DOCUMENT_DIR, f"{uuid.uuid4()}.{extension}")
    saved = False
    try:
        with open(path, "wb") as buffer:
            buffer.write(data)
        org = OrganizationService.create(current_user.id, name, organization_type, path, db, details=details,
                                         responsibility_acknowledged=responsibility_acknowledged is True)
        saved = True
        return {
            "message": "Organization application submitted",
            "organization_id": org.id,
            "stage": org.stage.value,
        }
    except OrganizationError as e:
        _refuse(e)
    except Exception:
        logging.getLogger("bachao.api").exception("Unhandled error during organization registration")
        raise HTTPException(status_code=500, detail="Internal server error")
    finally:
        # No application, no stored file.
        if not saved and os.path.exists(path):
            os.remove(path)


@router.get('/mine')
def get_my_organization(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    organization_id: int | None = None,
    include_accounts: bool = False,
):
    """The signed-in user's organization (as owner or active member), or null"""
    accounts = OrganizationService.accounts_for_user(current_user.id, db, organization_id)
    org = next(iter(accounts), None)
    if organization_id is not None and org is None:
        raise HTTPException(status_code=404, detail="Organization not found")
    data = serialize_organization(org, current_user.id) if org else None
    if data is not None and data["is_owner"]:
        data["document_request"] = status_details(db, "organization", org.id)
    if data is not None and org.stage == OrganizationStage.APPROVED:
        # Tells the app whether to show the add and remove controls
        data["can_manage_members"] = can_manage_members(org, current_user.id, db)
        if data["can_manage_members"]:
            data["assignable_roles"] = OrganizationService.assignable_roles(db)
    result = {"organization": data}
    if include_accounts and organization_id is None:
        result["accounts"] = [
            {
                "id": item.id,
                "name": item.name,
                "stage": item.stage.value,
                "is_owner": item.owner_id == current_user.id,
                "member_role": next((member.role for member in item.members
                                     if member.user_id == current_user.id and member.is_active), None)
                if item.owner_id != current_user.id else "owner",
            }
            for item in accounts
        ]
        result["can_apply"] = not any(item.owner_id == current_user.id and item.stage in OPEN_STAGES for item in accounts)
        result["invitations"] = [
            {"id": invite.id, "organization_id": invite.organization_id, "name": name}
            for invite, name in OrganizationService.pending_invitations(current_user.id, db)
        ]
    return result


MAX_LOGO_BYTES = 512 * 1024


def logo_organization(organization_id: int, actor: User, db: Session, *, write: bool = False):
    query = db.query(Organization).filter(Organization.id == organization_id, Organization.stage == OrganizationStage.APPROVED)
    org = (query.with_for_update() if write else query).first()
    if not org or (actor.id != org.owner_id and (write or not any(
        member.is_active and member.user_id == actor.id for member in org.members
    ))):
        raise HTTPException(status_code=404, detail="Organization not found")
    return org


def logo_payload(logo: OrganizationLogo | None) -> dict:
    uri = f"data:{logo.content_type};base64,{b64encode(logo.content).decode('ascii')}" if logo else None
    return {"logo": uri}


@router.get('/{organization_id}/logo')
def get_organization_logo(
    organization_id: int,
    response: Response,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    logo_organization(organization_id, current_user, db)
    response.headers["Cache-Control"] = "private, no-store"
    return logo_payload(db.get(OrganizationLogo, organization_id))


@router.post('/{organization_id}/logo')
async def set_organization_logo(
    organization_id: int,
    response: Response,
    image: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    logo_organization(organization_id, current_user, db, write=True)
    content = await image.read(MAX_LOGO_BYTES + 1)
    if len(content) > MAX_LOGO_BYTES:
        raise HTTPException(status_code=400, detail="Logo must be 512 KB or smaller")
    content_type = next(("image/png" if extension == "png" else "image/jpeg"
                         for signature, extension in IMAGE_SIGNATURES if content.startswith(signature)), None)
    if content_type is None:
        raise HTTPException(status_code=400, detail="Choose a JPEG or PNG logo")
    logo = db.get(OrganizationLogo, organization_id) or OrganizationLogo(organization_id=organization_id)
    logo.content_type = content_type
    logo.content = content
    db.add(logo)
    db.commit()
    response.headers["Cache-Control"] = "private, no-store"
    return logo_payload(logo)


class OrganizationDetailsRequest(BaseModel):
    name: str = Field(max_length=200)
    zone: str | None = Field(default=None, max_length=200)
    contact_phone: str | None = Field(default=None, max_length=30)


@router.put('/{organization_id}/details')
def update_organization_details(
    organization_id: int,
    details: OrganizationDetailsRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        org = OrganizationService.update_profile(
            organization_id, current_user, details.name, details.zone, details.contact_phone, db,
        )
    except OrganizationError as error:
        _refuse(error)
    return {"organization_id": org.id, "name": org.name, "zone": org.zone, "contact_phone": org.contact_phone}


@router.delete('/{organization_id}/membership')
def leave_organization(
    organization_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        OrganizationService.leave(organization_id, current_user, db)
    except OrganizationError as error:
        _refuse(error)
    return {"organization_id": organization_id}


@router.post('/{organization_id}/invitations')
def invite_organization_member(
    organization_id: int,
    phone_number: str = Form(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        invitation = OrganizationService.invite_member(organization_id, current_user, phone_number, db)
    except OrganizationError as error:
        _refuse(error)
    return {"id": invitation.id}


class InvitationResponse(BaseModel):
    decision: Literal["accepted", "declined"]


@router.post('/invitations/{invitation_id}/response')
def respond_to_organization_invitation(
    invitation_id: int,
    response: InvitationResponse,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        invitation = OrganizationService.respond_to_invitation(invitation_id, current_user, response.decision, db)
    except OrganizationError as error:
        _refuse(error)
    return {"organization_id": invitation.organization_id, "status": invitation.status}


@router.post('/{organization_id}/members')
def add_organization_member(
    organization_id: int,
    phone_number: str = Form(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Add a registered user to an approved organization by phone number (the owner, or a member whose role and organization have manage_members)"""
    try:
        member = OrganizationService.add_member(organization_id, current_user, phone_number, db)
    except OrganizationError as e:
        _refuse(e)
    return {"message": "Member added", "user_id": member.user_id}


@router.delete('/{organization_id}/members/{user_id}')
def remove_organization_member(
    organization_id: int,
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Remove a member (the owner, or a member whose role and organization have manage_members; the owner cannot be removed)"""
    try:
        OrganizationService.remove_member(organization_id, current_user, user_id, db)
    except OrganizationError as e:
        _refuse(e)
    return {"message": "Member removed"}


@router.post('/{organization_id}/members/{user_id}/role')
def set_organization_member_role(
    organization_id: int,
    user_id: int,
    role: str = Form(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Change a member's role (whoever may manage members; never to or from owner)"""
    try:
        member = OrganizationService.set_member_role(organization_id, current_user, user_id, role, db)
    except OrganizationError as e:
        _refuse(e)
    return {"message": "Role changed", "user_id": member.user_id, "role": member.role}
