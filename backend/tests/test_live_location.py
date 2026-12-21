from datetime import datetime, timedelta, timezone
from unittest import TestCase

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from api import emergency_contacts, live_location
from core.database import Base
from model.database_models import EmergencyContact, Incident, IncidentStatus, IncidentType, LiveLocationShare, User


class LiveLocationTests(TestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        self.db = Session(engine)
        self.addCleanup(self.db.close)
        self.sender = self.user(1)
        self.recipient = self.user(2)
        self.other = self.user(3)
        self.contact = EmergencyContact(user_id=self.sender.id, name="Saved contact",
                                        phone_number=self.recipient.phone_number)
        self.db.add(self.contact)
        self.db.commit()
        self.point = live_location.Position(latitude=27.71, longitude=85.32, accuracy=16)

    def user(self, number):
        user = User(phone_number=f"980000000{number}", name=f"Test account {number}",
                    age=30, email=f"live{number}@example.test")
        self.db.add(user)
        self.db.flush()
        return user

    def start(self, duration="hour", reference=None, contacts=None):
        return live_location.start(live_location.StartShare(
            contact_ids=contacts or [str(self.contact.id)], duration=duration,
            reference=reference, position=self.point,
        ), self.sender, self.db)

    def test_only_selected_accounts_receive_position_and_stop_preserves_only_last_point(self):
        share = self.start()
        self.assertEqual(share["recipients"], ["Saved contact"])
        visible = live_location.received(self.recipient, self.db)["shares"][0]
        self.assertEqual((visible["sender"], visible["latitude"]), (self.sender.name, self.point.latitude))
        self.assertNotIn("recipients", visible)
        self.assertNotIn("incident_id", visible)
        self.assertEqual(live_location.received(self.other, self.db)["shares"], [])
        with self.assertRaises(HTTPException) as denied:
            live_location.stop(share["id"], self.recipient, self.db)
        self.assertEqual(denied.exception.status_code, 404)
        other_point = live_location.Position(latitude=27.72, longitude=85.33)
        live_location.position(share["id"], other_point, self.sender, self.db)
        result = live_location.stop(share["id"], self.sender, self.db)
        self.assertFalse(result["active"])
        self.assertEqual(live_location.received(self.recipient, self.db)["shares"][0]["latitude"], 27.72)
        with self.assertRaises(HTTPException) as stopped:
            live_location.position(share["id"], self.point, self.sender, self.db)
        self.assertEqual(stopped.exception.status_code, 409)

    def test_sharing_requires_saved_recipient_and_removing_contact_revokes_access(self):
        with self.assertRaises(HTTPException):
            self.start(contacts=["999123"])
        share = self.start()
        self.db.delete(self.contact)
        self.db.commit()
        self.assertEqual(live_location.received(self.recipient, self.db)["shares"], [])
        with self.assertRaises(HTTPException):
            live_location.position(share["id"], self.point, self.sender, self.db)

    def test_only_own_open_report_can_be_linked_and_closure_ends_sharing(self):
        report = Incident(external_id="share-fixture", latitude=27.71, longitude=85.32,
                          type=IncidentType.MEDICAL, status=IncidentStatus.ACTIVE, source="APP",
                          creator_id=self.other.id)
        self.db.add(report)
        self.db.commit()
        with self.assertRaises(HTTPException):
            self.start("report", "share-fixture")
        report.creator_id = self.sender.id
        self.db.commit()
        share = self.start("report", "share-fixture")
        report.status = IncidentStatus.RESOLVED
        self.db.commit()
        self.assertFalse(live_location.mine(self.sender, self.db)["share"]["active"])
        self.assertFalse(live_location.received(self.recipient, self.db)["shares"][0]["active"])
        with self.assertRaises(HTTPException):
            live_location.position(share["id"], self.point, self.sender, self.db)
        self.assertTrue(self.start("manual")["active"])

    def test_duplicate_share_is_rejected_and_hourly_share_expires(self):
        share = self.start()
        with self.assertRaises(HTTPException) as duplicate:
            self.start()
        self.assertEqual(duplicate.exception.status_code, 409)
        record = self.db.get(LiveLocationShare, share["id"])
        record.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
        self.db.commit()
        self.assertFalse(live_location.received(self.recipient, self.db)["shares"][0]["active"])
        self.assertTrue(self.start()["active"])

    def test_restoring_a_removed_primary_contact_does_not_restore_an_old_share(self):
        self.sender.emergency_contact_name = "Primary"
        self.sender.emergency_contact_phone = self.recipient.phone_number
        self.db.commit()
        self.start(contacts=["primary"])

        emergency_contacts.remove_contact("primary", self.sender, self.db)
        self.sender.emergency_contact_name = "Primary"
        self.sender.emergency_contact_phone = self.recipient.phone_number
        self.db.commit()
        self.assertEqual(live_location.received(self.recipient, self.db)["shares"], [])
