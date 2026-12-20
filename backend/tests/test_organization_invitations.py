from unittest import TestCase

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from api.organizations import get_my_organization
from core.database import Base
from model.database_models import Organization, OrganizationMember, OrganizationStage, User
from services.organization_service import OrganizationError, OrganizationService


class OrganizationInvitationTest(TestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        self.addCleanup(engine.dispose)
        self.db = Session(engine)
        self.addCleanup(self.db.close)
        self.owner, self.invitee, self.other = [
            User(name=f"Test user {i}", phone_number=f"980000001{i}", age=30, email=f"invitation-{i}@example.test", is_active=True)
            for i in range(3)
        ]
        self.db.add_all([self.owner, self.invitee, self.other])
        self.db.flush()
        self.org = Organization(owner_id=self.owner.id, name="Test rescue group", organization_type="NGO",
                                document_path="fixture.png", stage=OrganizationStage.APPROVED)
        self.db.add(self.org)
        self.db.commit()

    def test_only_invitee_can_accept_and_retry_does_not_duplicate_membership(self):
        self.assertIsNone(get_my_organization(self.invitee, self.db)["organization"])
        invitation = OrganizationService.invite_member(self.org.id, self.owner, self.invitee.phone_number, self.db)
        duplicate = OrganizationService.invite_member(self.org.id, self.owner, self.invitee.phone_number, self.db)
        self.assertEqual(invitation.id, duplicate.id)
        self.assertEqual(get_my_organization(self.invitee, self.db, include_accounts=True)["invitations"],
                         [{"id": invitation.id, "organization_id": self.org.id, "name": self.org.name}])
        self.assertEqual(self.db.query(OrganizationMember).count(), 0)
        with self.assertRaises(OrganizationError) as wrong_recipient:
            OrganizationService.respond_to_invitation(invitation.id, self.other, "accepted", self.db)
        self.assertEqual(wrong_recipient.exception.status_code, 404)
        for _ in range(2):
            OrganizationService.respond_to_invitation(invitation.id, self.invitee, "accepted", self.db)
        self.assertEqual(self.db.query(OrganizationMember).count(), 1)
        self.assertEqual(get_my_organization(self.invitee, self.db)["organization"]["id"], self.org.id)

    def test_decline_leaves_access_unchanged_and_permission_revocation_blocks_acceptance(self):
        with self.assertRaises(OrganizationError) as unauthorized:
            OrganizationService.invite_member(self.org.id, self.other, self.invitee.phone_number, self.db)
        self.assertEqual(unauthorized.exception.status_code, 403)
        invite = OrganizationService.invite_member(self.org.id, self.owner, self.invitee.phone_number, self.db)
        OrganizationService.respond_to_invitation(invite.id, self.invitee, "declined", self.db)
        self.assertIsNone(get_my_organization(self.invitee, self.db)["organization"])
        OrganizationService.invite_member(self.org.id, self.owner, self.invitee.phone_number, self.db)
        self.org.owner_id = self.other.id
        self.db.commit()
        with self.assertRaises(OrganizationError) as revoked:
            OrganizationService.respond_to_invitation(invite.id, self.invitee, "accepted", self.db)
        self.assertEqual(revoked.exception.status_code, 409)
        self.assertEqual(self.db.query(OrganizationMember).count(), 0)
