from datetime import datetime, timezone
from unittest import TestCase
from unittest.mock import patch

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from api.sos import get_sos_status
from core.database import Base
from model.database_models import Guardian, GuardianResponse, Incident, IncidentStatus, IncidentType, User, UserRole
from services import responder_details


class ResponderDetailsTests(TestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        self.db = Session(engine)
        self.addCleanup(self.db.close)
        self.reporter = self.user(1)
        self.assignee = self.user(2)
        self.other = self.user(3)
        self.admin = self.user(4, UserRole.ADMIN)
        self.guardian = Guardian(user_id=self.assignee.id, certificate_type="First aid",
                                 certificate_photo_path="fixture.png", is_approved=True)
        self.db.add(self.guardian)
        self.db.flush()
        self.report = Incident(external_id="contact-fixture", latitude=27.71, longitude=85.32,
                               type=IncidentType.MEDICAL, status=IncidentStatus.IN_PROGRESS, source="APP",
                               creator_id=self.reporter.id, assigned_guardian_id=self.guardian.id)
        self.db.add(self.report)
        self.db.flush()
        self.db.add(GuardianResponse(incident_id=self.report.id, guardian_id=self.guardian.id, response_type="ACCEPTED"))
        self.db.commit()

    def user(self, number, role=UserRole.USER):
        user = User(phone_number=f"980000000{number}", name=f"Test account {number}", age=30, role=role,
                    email=f"response-details{number}@example.test", is_verified=True)
        self.db.add(user)
        self.db.flush()
        return user

    def save(self, **details):
        return responder_details.save(self.report.id, responder_details.ResponseDetailsInput(**details),
                                      self.assignee, self.db)

    def contact(self, actor):
        return responder_details.get_phone_for_reporter(self.report.external_id, actor, self.db)

    def test_opt_in_and_vehicle_belong_to_this_response_and_reporter(self):
        with self.assertRaises(HTTPException):
            self.contact(self.reporter)
        with self.assertRaises(HTTPException):
            responder_details.save(self.report.id, responder_details.ResponseDetailsInput(share_phone=True),
                                   self.other, self.db)
        self.save(vehicle="  Response car  ", plate="QA 123", share_phone=True)
        result = get_sos_status(self.report.external_id, self.reporter, self.db)["guardian"]
        self.assertEqual((result["vehicle"], result["vehicle_plate"]), ("Response car", "QA 123"))
        self.assertTrue(result["can_call"])
        self.assertEqual(result["assignment_reason"], "This guardian accepted your report.")
        self.assertNotIn("phone", result)
        self.assertEqual(self.contact(self.reporter), {"phone": "+9779800000002"})
        staff = get_sos_status(self.report.external_id, self.admin, self.db)["guardian"]
        self.assertNotIn("can_call", staff)
        self.assertNotIn("vehicle", staff)
        for user in (self.admin, self.other, self.assignee):
            with self.assertRaises(HTTPException):
                self.contact(user)

    def test_reporter_receives_current_position_before_road_geometry(self):
        self.guardian.current_lat = 27.70012
        self.guardian.current_lng = 85.31034
        self.guardian.last_location_update = datetime.now(timezone.utc)
        self.db.commit()

        with patch("api.sos.reporter_road_route", return_value=None) as route:
            guardian = get_sos_status(self.report.external_id, self.reporter, self.db)["guardian"]
            self.assertEqual((guardian["latitude"], guardian["longitude"]), (27.70012, 85.31034))
            self.assertIsNone(guardian["route"])
            route.assert_called_once_with(27.70012, 85.31034, 27.71, 85.32)

            staff_guardian = get_sos_status(self.report.external_id, self.admin, self.db)["guardian"]
            self.assertIsNone(staff_guardian["latitude"])
            self.assertIsNone(staff_guardian["route"])
            self.assertEqual(route.call_count, 1)

    def test_revocation_verification_and_closure_remove_call_access(self):
        self.save(share_phone=True)
        self.save(share_phone=False)
        with self.assertRaises(HTTPException):
            self.contact(self.reporter)
        self.save(share_phone=True)
        self.assignee.is_verified = False
        self.db.commit()
        with self.assertRaises(HTTPException):
            self.contact(self.reporter)
        self.assignee.is_verified = True
        self.report.status = IncidentStatus.RESOLVED
        self.db.commit()
        with self.assertRaises(HTTPException):
            self.contact(self.reporter)
        with self.assertRaises(HTTPException):
            self.save(vehicle="Response car")

    def test_plate_requires_vehicle_and_existing_responses_start_private(self):
        defaults = responder_details.get_mine(self.report.id, self.assignee, self.db)
        self.assertEqual(defaults, {"vehicle": "", "plate": "", "share_phone": False, "can_share_phone": True})
        with self.assertRaises(HTTPException):
            self.save(plate="QA 123")
