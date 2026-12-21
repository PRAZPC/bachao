from asyncio import run
from io import BytesIO
from datetime import datetime, timedelta, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

from fastapi import HTTPException, Response, UploadFile
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from api.guardians import AlertRadiusRequest, guardian_alert_preview, recent_guardian_reply_minutes, update_alert_radius
from api.organization_incidents import change_incident_status, list_my_incidents, my_abilities
from api.organizations import MAX_LOGO_BYTES, get_my_organization, get_organization_logo, set_organization_logo
from core.database import Base
from model.database_models import (
    Guardian, GuardianResponse, Incident, IncidentStatus, IncidentType, Organization, OrganizationIncidentAction,
    OrganizationMember, OrganizationStage, User,
)
from services import ability_service, guardian_credentials
from services.guardian_service import GuardianService
from services.incident_service import GuardianResponseError, GuardianResponseService
from services.organization_service import OrganizationError, OrganizationService


class ProfileWorkspaceTest(TestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        self.addCleanup(engine.dispose)
        self.db = Session(engine)
        self.addCleanup(self.db.close)
        self.owner = self.user(1)
        self.member = self.user(2)
        self.guardian = Guardian(
            user_id=self.member.id, certificate_type="First aid", certificate_photo_path="fixture.png",
            is_approved=True, is_available=True, current_lat=27.7, current_lng=85.3,
        )
        self.org = Organization(
            owner_id=self.owner.id, name="Community Rescue", organization_type="NGO",
            document_path="fixture.png", stage=OrganizationStage.APPROVED,
        )
        self.db.add_all([self.guardian, self.org])
        self.db.flush()
        self.db.add(OrganizationMember(
            organization_id=self.org.id, user_id=self.member.id, role="member", is_active=True,
        ))
        self.db.commit()

    def user(self, suffix):
        user = User(name=f"Member {suffix}", phone_number=f"980000000{suffix}", email=f"u{suffix}@example.test", age=30)
        self.db.add(user)
        self.db.flush()
        return user

    def test_radius_is_opt_in_and_reset_preserves_dispatch_default(self):
        def nearest():
            return GuardianService.find_nearest_guardians(27.7, 85.33, db=self.db)
        self.assertEqual(nearest(), [self.guardian])
        self.assertEqual(update_alert_radius(AlertRadiusRequest(radius_km=2), self.member, self.db), {"alert_radius_km": 2})
        self.assertEqual(nearest(), [])
        update_alert_radius(AlertRadiusRequest(radius_km=5), self.member, self.db)
        self.assertEqual(nearest(), [self.guardian])
        update_alert_radius(AlertRadiusRequest(radius_km=None), self.member, self.db)
        self.assertEqual(nearest(), [self.guardian])
        with self.assertRaises(ValidationError):
            AlertRadiusRequest(radius_km=3)
        with self.assertRaises(HTTPException) as denied:
            update_alert_radius(AlertRadiusRequest(radius_km=1), self.owner, self.db)
        self.assertEqual(denied.exception.status_code, 403)

    def test_recent_reply_counts_first_acceptance_and_ignores_old_reports(self):
        now = datetime.now(timezone.utc)
        for reference, days, replies in (("recent", 1, [4, 9]), ("older", 40, [40]), ("recent-two", 2, [8])):
            created = now - timedelta(days=days)
            incident = Incident(external_id=reference, type=IncidentType.MEDICAL, latitude=27.7, longitude=85.3,
                                source="APP", creator_id=self.owner.id, created_at=created)
            self.db.add(incident)
            self.db.flush()
            for minutes in replies:
                self.db.add(GuardianResponse(incident_id=incident.id, guardian_id=self.guardian.id, response_type="ACCEPTED",
                                             response_time=created + timedelta(minutes=minutes)))
        self.db.flush()
        self.assertEqual(recent_guardian_reply_minutes(self.guardian.id, self.db), 6)

    def test_only_owner_can_edit_and_only_non_owner_can_leave(self):
        for actor, expected in ((self.member, 403), (self.owner, 400)):
            with self.assertRaises(OrganizationError) as denied:
                OrganizationService.update_profile(self.org.id, actor, "", "Balkot", None, self.db)
            self.assertEqual(denied.exception.status_code, expected)
        updated = OrganizationService.update_profile(self.org.id, self.owner, " Rescue team ", "Balkot", "9801234567", self.db)
        self.assertEqual((updated.name, updated.zone, updated.contact_phone), ("Rescue team", "Balkot", "9801234567"))
        with self.assertRaises(OrganizationError) as denied:
            OrganizationService.leave(self.org.id, self.owner, self.db)
        self.assertEqual(denied.exception.status_code, 409)
        OrganizationService.leave(self.org.id, self.member, self.db)
        self.assertIsNone(OrganizationService.get_for_user(self.member.id, self.db))


    def test_credential_retry_review_privacy_and_removal(self):
        with TemporaryDirectory() as folder, patch.object(guardian_credentials, "DOCUMENT_DIR", Path(folder)):
            row = guardian_credentials.create(self.guardian.id, "test-credential-key", "Licence", "Demo licence",
                                              b"fixture", "png", self.db)
            duplicate = guardian_credentials.create(self.guardian.id, "test-credential-key", "Licence", "Demo licence",
                                                    b"fixture", "png", self.db)
            self.assertEqual(row.id, duplicate.id)
            file = guardian_credentials.document_path(row.document_name)
            self.assertTrue(file.is_file())
            self.assertNotIn("document_name", guardian_credentials.serialize(row))
            with self.assertRaises(HTTPException) as denied:
                guardian_credentials.find(row.id, self.db, self.guardian.id + 1)
            self.assertEqual(denied.exception.status_code, 404)
            guardian_credentials.review(row.id, self.owner.id, "approved", "", self.db)
            self.assertEqual(guardian_credentials.find(row.id, self.db).status, "approved")
            with self.assertRaises(HTTPException):
                guardian_credentials.review(row.id, self.owner.id, "rejected", "Too late", self.db)
            guardian_credentials.remove(self.guardian.id, row.id, self.db)
            self.assertFalse(file.exists())
            with self.assertRaises(HTTPException):
                guardian_credentials.find(row.id, self.db)


    def test_workspace_counts_only_its_resolutions_and_does_not_double_count_retries(self):
        incident = Incident(external_id="workspace-report", type=IncidentType.MEDICAL, latitude=27.7, longitude=85.3,
                            status=IncidentStatus.ACTIVE, source="APP", creator_id=self.member.id)
        other = Organization(owner_id=self.member.id, name="Another team", organization_type="NGO",
                             document_path="fixture.png", stage=OrganizationStage.APPROVED)
        self.db.add_all([incident, other])
        self.db.commit()
        abilities = {
            "receive_alerts": {"incident_types": [IncidentType.MEDICAL.value]},
            "update_incident_status": {"allowed_statuses": [IncidentStatus.RESOLVED.value]},
        }
        with patch("api.organization_incidents.ability_service.acting_membership", return_value=(self.org, abilities)) as membership, \
                patch("api.organization_incidents.publish"):
            self.assertEqual(list_my_incidents(self.owner, self.db)["active_count"], 1)
            for _ in range(2):
                change_incident_status(incident.id, IncidentStatus.RESOLVED.value, self.owner, self.db)
            counts = list_my_incidents(self.owner, self.db)
            self.assertEqual((counts["active_count"], counts["handled_count"]), (0, 1))
            history = list_my_incidents(self.owner, self.db, include_closed=True)
            self.assertEqual([row["id"] for row in history["closed_incidents"]], [incident.id])
            self.assertNotIn("closed_incidents", counts)
            self.assertEqual(self.db.query(OrganizationIncidentAction).count(), 1)
            membership.return_value = (other, abilities)
            unrelated = list_my_incidents(self.member, self.db, include_closed=True)
            self.assertEqual(unrelated["handled_count"], 0)
            self.assertEqual(unrelated["closed_incidents"], [])

    def test_organization_logo_is_owner_written_and_active_members_can_view(self):
        response = Response()
        self.assertIsNone(get_organization_logo(self.org.id, response, self.member, self.db)["logo"])
        image = bytes.fromhex("89504E470D0A1A0A") + b"fixture"
        def upload(actor, content):
            return run(set_organization_logo(self.org.id, response, UploadFile(BytesIO(content)), actor, self.db))
        for actor, content, status in ((self.member, image, 404), (self.owner, b"invalid", 400),
                                        (self.owner, image + bytes(MAX_LOGO_BYTES), 400)):
            with self.assertRaises(HTTPException) as denied:
                upload(actor, content)
            self.assertEqual(denied.exception.status_code, status)
        saved = upload(self.owner, image)
        self.assertTrue(saved["logo"].startswith("data:image/png;base64,"))
        self.assertEqual(get_organization_logo(self.org.id, response, self.member, self.db), saved)
        self.assertEqual(response.headers["Cache-Control"], "private, no-store")
        OrganizationService.leave(self.org.id, self.member, self.db)
        with self.assertRaises(HTTPException) as denied:
            get_organization_logo(self.org.id, response, self.member, self.db)
        self.assertEqual(denied.exception.status_code, 404)


    def test_selected_organization_controls_reads_writes_and_pending_application(self):
        self.org.organization_type = "Medical Center"
        self.db.add(OrganizationMember(organization_id=self.org.id, user_id=self.owner.id, role="owner", is_active=True))
        second_owner = self.user(3)
        second = Organization(owner_id=second_owner.id, name="Second team", organization_type="Medical Center",
                              document_path="fixture.png", stage=OrganizationStage.APPROVED)
        self.db.add(second)
        self.db.flush()
        self.db.add(OrganizationMember(organization_id=second.id, user_id=self.owner.id, role="member", is_active=True))
        self.db.commit()
        ability_service.seed_defaults(self.db)
        accounts = get_my_organization(self.owner, self.db, include_accounts=True)
        self.assertEqual([account["id"] for account in accounts["accounts"]], [self.org.id, second.id])
        self.assertEqual([account["member_role"] for account in accounts["accounts"]], ["owner", "member"])
        self.assertTrue(accounts["can_apply"])
        self.assertEqual(get_my_organization(self.owner, self.db, second.id)["organization"]["name"], "Second team")
        self.assertTrue(my_abilities(self.owner, self.db, self.org.id)["can_update_status"])
        self.assertFalse(my_abilities(self.owner, self.db, second.id)["can_update_status"])
        self.assertEqual(list_my_incidents(self.owner, self.db, second.id)["organization"]["id"], second.id)
        # The owner permission in the first organization must not carry over to the second.
        with self.assertRaises(HTTPException) as denied:
            change_incident_status(1, "resolved", self.owner, self.db, second.id)
        self.assertEqual(denied.exception.status_code, 403)
        with self.assertRaises(HTTPException) as denied:
            get_my_organization(self.member, self.db, second.id)
        self.assertEqual(denied.exception.status_code, 404)
        OrganizationService.create(self.owner.id, "New workspace", "Medical Center", "fixture.png", self.db)
        self.assertFalse(get_my_organization(self.owner, self.db, include_accounts=True)["can_apply"])
        with self.assertRaises(OrganizationError) as pending:
            OrganizationService.create(self.owner.id, "Duplicate pending", "Medical Center", "fixture.png", self.db)
        self.assertEqual(pending.exception.status_code, 409)


    def test_guardian_alert_preview_filters_radius_closed_declined_and_own_reports(self):
        self.guardian.last_location_update = datetime.now(timezone.utc)
        self.guardian.alert_radius_km = 2

        def report(ref, longitude, actor, status=IncidentStatus.ACTIVE):
            incident = Incident(external_id=ref, type=IncidentType.MEDICAL, latitude=27.7, longitude=longitude,
                                status=status, source="APP", creator_id=actor.id)
            self.db.add(incident)
            self.db.flush()
            return incident

        nearby = report("near", 85.31, self.owner)
        nearby.sub_type = "medical.heart"
        report("far", 85.34, self.owner)
        report("own", 85.31, self.member)
        report("closed", 85.31, self.owner, IncidentStatus.RESOLVED)
        declined = report("declined", 85.31, self.owner)
        self.db.add(GuardianResponse(guardian_id=self.guardian.id, incident_id=declined.id, response_type="DECLINED"))
        self.db.flush()
        preview = guardian_alert_preview(self.member, self.db)
        self.assertEqual((preview["state"], preview["count"], preview["alert"]["id"]), ("ready", 1, nearby.id))
        self.assertEqual(preview["alert"]["sub_type"], "medical.heart")
        self.assertNotIn("latitude", preview["alert"])
        self.guardian.last_location_update -= timedelta(hours=1)
        self.assertEqual(guardian_alert_preview(self.member, self.db)["state"], "location_needed")
        self.guardian.is_available = False
        self.assertEqual(guardian_alert_preview(self.member, self.db)["state"], "off_duty")
        with self.assertRaises(HTTPException):
            guardian_alert_preview(self.owner, self.db)


    def test_closed_or_claimed_alert_cannot_take_a_second_response(self):
        other_guardian = Guardian(user_id=self.user(3).id, certificate_type="First aid",
                                  certificate_photo_path="fixture.png", is_approved=True, is_available=True)
        claimed = Incident(external_id="QA-CLAIMED", type=IncidentType.MEDICAL, latitude=27.7,
                           longitude=85.3, status=IncidentStatus.ACTIVE, creator_id=self.owner.id, source="APP")
        closed = Incident(external_id="QA-SAFE", type=IncidentType.MEDICAL, latitude=27.7,
                          longitude=85.3, status=IncidentStatus.RESOLVED, creator_id=self.owner.id,
                          source="APP", resolution_source="reporter")
        self.db.add_all([other_guardian, claimed, closed])
        self.db.commit()
        GuardianResponseService.create_response(claimed.id, other_guardian.id, "ACCEPTED", db=self.db)
        for incident in (claimed, closed):
            for response in ("ACCEPTED", "DECLINED"):
                with self.assertRaises(GuardianResponseError) as unavailable:
                    GuardianResponseService.create_response(incident.id, self.guardian.id, response, db=self.db)
                self.assertEqual(unavailable.exception.status_code, 409)
                self.db.rollback()
        self.assertEqual(claimed.assigned_guardian_id, other_guardian.id)
        self.assertEqual(closed.status, IncidentStatus.RESOLVED)
        self.assertTrue(self.guardian.is_available)
