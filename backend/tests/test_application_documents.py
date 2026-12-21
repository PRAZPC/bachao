from base64 import b64decode
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import IsolatedAsyncioTestCase
from unittest.mock import patch

from fastapi import HTTPException, UploadFile
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session
from starlette.datastructures import Headers

from api import application_documents, dashboard, guardians, organizations, volunteers
from core.database import Base
from core.init_db import ensure_application_detail_columns
from model.database_models import (
    ApplicationDocumentRequest, Guardian, Organization, OrganizationStage, User, UserRole,
    VolunteerApplication, VolunteerDocument, VolunteerStage,
)
from services.application_documents import DocumentRequestError, create_request


PNG = b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jBagAAAAASUVORK5CYII=")


def upload(data=PNG):
    return UploadFile(BytesIO(data), filename="replacement.png", headers=Headers({"content-type": "image/png"}))


class ApplicationDocumentsTest(IsolatedAsyncioTestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        self.db = Session(engine)
        self.addCleanup(self.db.close)
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folders = {kind: Path(temp.name) / kind for kind in ("guardian", "volunteer", "organization")}
        for folder in self.folders.values():
            folder.mkdir()
        for module, name, kind in [
            (guardians, "CERT_UPLOAD_DIR", "guardian"),
            (volunteers, "VOLUNTEER_DOCUMENT_DIR", "volunteer"),
            (organizations, "ORG_DOCUMENT_DIR", "organization"),
        ]:
            patcher = patch.object(module, name, str(self.folders[kind]))
            patcher.start()
            self.addCleanup(patcher.stop)
        self.owner = User(name="Applicant", email="fixture1@example.test", age=30, phone_number="9800000001", role=UserRole.USER)
        self.other = User(name="Other applicant", email="fixture2@example.test", age=30, phone_number="9800000002", role=UserRole.USER)
        self.staff = User(name="Review admin", email="fixture3@example.test", age=30, phone_number="9800000003", role=UserRole.ADMIN)
        self.db.add_all((self.owner, self.other, self.staff))
        self.db.flush()

        def stored(kind, name):
            path = self.folders[kind] / name
            path.write_bytes(b"old photo")
            return str(path)

        self.guardian = Guardian(
            user_id=self.owner.id, certificate_type="First aid", certificate_photo_path=stored("guardian", "certificate.png"),
        )
        self.volunteer = VolunteerApplication(
            user_id=self.owner.id, stage=VolunteerStage.VERIFIED, license_number="QA", specialization="First aid",
        )
        self.volunteer.documents = [
            VolunteerDocument(slot="medical_id", file_name=Path(stored("volunteer", "licence.png")).name),
            VolunteerDocument(slot="profile_photo", file_name=Path(stored("volunteer", "profile.png")).name),
        ]
        self.organization = Organization(
            owner_id=self.owner.id, name="Community team", organization_type="Health",
            document_path=stored("organization", "registration.png"), stage=OrganizationStage.MEETING_SCHEDULED,
        )
        self.db.add_all((self.guardian, self.volunteer, self.organization))
        self.db.commit()

    def request(self, kind, model, slot):
        response = dashboard.request_application_document(
            kind=kind, application_id=model.id, slot=slot, note="Please use an unfolded copy.",
            db=self.db, staff=self.staff,
        )
        self.assertEqual(response.status_code, 303)
        return self.db.query(ApplicationDocumentRequest).order_by(ApplicationDocumentRequest.id.desc()).first()

    async def replace(self, request, owner=None, data=PNG):
        return await application_documents.upload_replacement(
            request.id, upload(data), current_user=owner or self.owner, db=self.db,
        )

    async def test_each_role_replaces_one_document_without_creating_an_application(self):
        profiles = [
            ("guardian", self.guardian, "certificate_photo", "certificate.png"),
            ("volunteer", self.volunteer, "medical_id", "licence.png"),
            ("organization", self.organization, "registration_document", "registration.png"),
        ]
        for kind, model, slot, old in profiles:
            with self.subTest(kind=kind):
                application_id = model.id
                request = self.request(kind, model, slot)
                request_id = request.id
                result = await self.replace(request)
                self.assertEqual(result["request_id"], request_id)
                self.assertEqual(self.db.query(type(model)).one().id, application_id)
                complete = self.db.get(ApplicationDocumentRequest, request_id)
                self.assertIsNone(complete.pending)
                self.assertIsNotNone(complete.replaced_at)
                self.assertFalse((self.folders[kind] / old).exists())
                self.assertIn(PNG, [entry.read_bytes() for entry in self.folders[kind].iterdir()])
        self.assertTrue((self.folders["volunteer"] / "profile.png").exists())
        self.assertEqual(self.volunteer.stage, VolunteerStage.SUBMITTED)
        self.assertEqual(self.organization.stage, OrganizationStage.SUBMITTED)
        self.assertFalse(self.guardian.is_approved)

    async def test_foreign_owner_invalid_image_and_repeat_upload_do_not_consume_request(self):
        request = self.request("volunteer", self.volunteer, "medical_id")
        for owner, image, status in [(self.other, PNG, 404), (self.owner, b"not an image", 400)]:
            with self.assertRaises(HTTPException) as failure:
                await self.replace(request, owner=owner, data=image)
            self.assertEqual(failure.exception.status_code, status)
            self.assertTrue(request.pending)
            self.assertTrue((self.folders["volunteer"] / "licence.png").exists())

        await self.replace(request)
        files = sorted(self.folders["volunteer"].iterdir())
        with self.assertRaises(HTTPException) as failure:
            await self.replace(request)
        self.assertEqual(failure.exception.status_code, 409)
        self.assertEqual(sorted(self.folders["volunteer"].iterdir()), files)

    async def test_application_and_old_document_survive_a_failed_commit(self):
        request = self.request("organization", self.organization, "registration_document")
        with patch.object(self.db, "commit", side_effect=RuntimeError("simulated commit error")):
            with patch.object(application_documents.logger, "exception"):
                with self.assertRaises(HTTPException) as failure:
                    await self.replace(request)
        self.assertEqual(failure.exception.status_code, 500)
        self.assertTrue(request.pending)
        self.assertEqual(Path(self.organization.document_path).name, "registration.png")
        self.assertEqual([entry.name for entry in self.folders["organization"].iterdir()], ["registration.png"])

    async def test_status_shows_request_to_owner_and_staff_cannot_approve_while_pending(self):
        request = self.request("guardian", self.guardian, "certificate_photo")
        profile = await guardians.get_guardian_profile(current_user=self.owner, db=self.db)
        self.assertTrue(profile["document_request"]["pending"])
        with self.assertRaises(HTTPException) as failure:
            await guardians.approve_guardian(self.guardian.id, self.staff, self.db)
        self.assertEqual(failure.exception.status_code, 409)
        self.db.rollback()
        with self.assertRaises(DocumentRequestError):
            create_request(self.db, "guardian", self.guardian.id, "certificate_photo", "Again", self.staff.id)
        self.db.rollback()
        await self.replace(request)
        await guardians.approve_guardian(self.guardian.id, self.staff, self.db)
        self.assertTrue(self.guardian.is_approved)

    async def test_dispatcher_has_no_staff_request_access(self):
        self.staff.role = UserRole.DISPATCHER
        with self.assertRaises(HTTPException) as failure:
            dashboard.request_application_document("guardian", self.guardian.id, "certificate_photo", "Please replace it.", self.db, self.staff)
        self.assertEqual(failure.exception.status_code, 403)
        self.assertEqual(self.db.query(ApplicationDocumentRequest).count(), 0)

    async def test_guardian_rejection_and_resubmission_preserve_application_and_approval_rules(self):
        guardian_id = self.guardian.id
        request = self.request("guardian", self.guardian, "certificate_photo")
        with self.assertRaises(HTTPException) as pending:
            dashboard.reject_guardian_from_dashboard(guardian_id, "Need a newer certificate", self.db, self.staff)
        self.assertEqual(pending.exception.status_code, 409)
        await self.replace(request)
        old_photo = Path(self.guardian.certificate_photo_path)
        with self.assertRaises(HTTPException) as denied:
            dashboard.reject_guardian_from_dashboard(guardian_id, 'Need a newer certificate', self.db, self.other)
        self.assertEqual(denied.exception.status_code, 403)
        dashboard.reject_guardian_from_dashboard(guardian_id, 'Need a newer certificate', self.db, self.staff)
        status = await guardians.get_guardian_profile(self.owner, self.db)
        self.assertEqual(status['application_status'], 'rejected')
        self.assertEqual(status['rejection_reason'], 'Need a newer certificate')
        self.assertFalse(status['is_approved'])
        self.assertEqual(await guardians.get_pending_guardians(self.staff, self.db), [])
        with self.assertRaises(HTTPException) as stale_approval:
            await guardians.approve_guardian(guardian_id, self.staff, self.db)
        self.assertEqual(stale_approval.exception.status_code, 409)

        submitted = await guardians.register_guardian(
            certificate_type='First aid', certificate_photo=upload(), organization_name=None,
            zone=None, shift_preference=None, specialization=None, current_user=self.owner, db=self.db,
        )
        self.assertEqual(submitted['guardian_id'], guardian_id)
        self.assertFalse(old_photo.exists())
        self.assertEqual(self.db.query(Guardian).count(), 1)
        status = await guardians.get_guardian_profile(self.owner, self.db)
        self.assertEqual(status['application_status'], 'pending_approval')
        self.assertIsNone(status['rejection_reason'])
        self.assertIsNone(status['document_request'])
        second_request = self.request("guardian", self.guardian, "certificate_photo")
        self.assertEqual((await guardians.get_guardian_profile(self.owner, self.db))["document_request"]["id"], second_request.id)
        await self.replace(second_request)
        self.assertFalse(status['is_approved'])
        self.assertEqual(len(await guardians.get_pending_guardians(self.staff, self.db)), 1)
        await guardians.approve_guardian(guardian_id, self.staff, self.db)
        self.assertEqual((await guardians.get_guardian_profile(self.owner, self.db))['application_status'], 'approved')


    async def test_existing_guardian_approval_survives_the_schema_upgrade(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        with engine.begin() as connection:
            connection.execute(text("CREATE TABLE guardians (id INTEGER PRIMARY KEY, is_approved BOOLEAN)"))
            connection.execute(text("INSERT INTO guardians (id, is_approved) VALUES (1, TRUE)"))
        self.assertIn("guardians.rejection_reason", ensure_application_detail_columns(engine))
        self.assertEqual(ensure_application_detail_columns(engine), [])
        with engine.connect() as connection:
            row = connection.execute(text("SELECT is_approved, rejection_reason FROM guardians")).one()
        self.assertEqual(tuple(row), (1, None))
