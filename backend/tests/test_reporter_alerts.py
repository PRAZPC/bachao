from datetime import datetime, timedelta, timezone
import unittest

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from api.dispatcher import list_active_incidents
from core.database import Base
from model.database_models import Guardian, GuardianResponse, Incident, IncidentStatus, IncidentType, User, UserRole
from services.incident_service import IncidentService
from services.reporter_activity import reporter_activity, reporter_alerts


class ReporterAlertsTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine("sqlite://")
        Base.metadata.create_all(self.engine)
        self.db = Session(self.engine)
        self.addCleanup(self.engine.dispose)
        self.addCleanup(self.db.close)
        self.start = datetime(2026, 12, 15, 9, tzinfo=timezone.utc)
        self.reporter = self.user("01")
        self.other = self.user("02")
        self.guardian = Guardian(
            user_id=self.other.id,
            certificate_type="Medical",
            certificate_photo_path="fixture.png",
        )
        self.db.add(self.guardian)
        self.db.flush()

    def user(self, suffix):
        user = User(
            name="Test account " + suffix,
            phone_number="98000000" + suffix,
            email=suffix + "@example.test",
            age=30,
        )
        self.db.add(user)
        self.db.flush()
        return user

    def incident(self, reference, minute, *, owner, **fields):
        report = Incident(
            external_id=reference,
            type=IncidentType.MEDICAL,
            latitude=27.7,
            longitude=85.3,
            creator_id=owner.id if owner is not None else None,
            source="APP" if owner is not None else "SMS",
            created_at=self.start + timedelta(minutes=minute),
            **fields,
        )
        self.db.add(report)
        self.db.flush()
        return report

    def record_response(self, report, kind, minute):
        self.db.add(GuardianResponse(
            incident_id=report.id,
            guardian_id=self.guardian.id,
            response_type=kind,
            response_time=self.start + timedelta(minutes=minute),
        ))

    def test_guardian_open_alerts_exclude_own_report_but_staff_can_still_see_it(self):
        self.other.role = UserRole.GUARDIAN
        self.guardian.is_approved = True
        self.reporter.role = UserRole.DISPATCHER
        self.incident("own", 1, owner=self.other, status=IncidentStatus.ACTIVE)
        self.incident("other", 2, owner=self.reporter, status=IncidentStatus.ACTIVE)
        self.incident("anonymous", 3, owner=None, status=IncidentStatus.ACTIVE)

        guardian_alerts = list_active_incidents(self.other, self.db)
        self.assertEqual({item["external_id"] for item in guardian_alerts}, {"other", "anonymous"})
        self.assertTrue(all(item["creator"] is None for item in guardian_alerts))
        staff_alerts = list_active_incidents(self.reporter, self.db)
        self.assertEqual({item["external_id"] for item in staff_alerts}, {"own", "other", "anonymous"})

    def test_recent_arrival_on_older_incident_wins_over_newer_report(self):
        older = self.incident(
            "older", 0, owner=self.reporter, updated_at=self.start + timedelta(minutes=1),
            status=IncidentStatus.IN_PROGRESS,
        )
        self.incident("newer", 4, owner=self.reporter)
        self.record_response(older, "ACCEPTED", 1)
        self.record_response(older, "ARRIVED", 7)
        self.db.flush()

        self.assertEqual(reporter_alerts(self.db, self.reporter.id, 1), [{
            "id": "older:arrived",
            "reference": "older",
            "type": "Medical",
            "status": "in_progress",
            "kind": "arrived",
            "occurred_at": "2026-12-15T09:07:00+00:00",
        }])

    def test_only_own_lifecycle_events_with_first_response_of_each_kind(self):
        report = self.incident(
            "mine", 0, owner=self.reporter, status=IncidentStatus.RESOLVED,
            resolved_at=self.start + timedelta(minutes=8),
        )
        other = self.incident("other", 10, owner=self.other)
        self.incident("anonymous", 11, owner=None)
        self.record_response(report, "ACCEPTED", 2)
        self.record_response(report, "DECLINED", 3)
        self.record_response(report, "ARRIVED", 4)
        self.record_response(report, "ARRIVED", 6)
        self.record_response(other, "ACCEPTED", 12)
        self.db.flush()

        events = reporter_alerts(self.db, self.reporter.id, 10)
        self.assertEqual([event["id"] for event in events], [
            "mine:closed", "mine:arrived", "mine:accepted", "mine:received",
        ])
        self.assertEqual(events[1]["occurred_at"], "2026-12-15T09:04:00+00:00")
        self.assertEqual(reporter_alerts(self.db, 999, 10), [])

    def test_history_keeps_provenance_and_preserves_legacy_closures(self):
        mine = self.incident("mine", 0, owner=self.reporter)
        responder = self.incident("responded", 1, owner=self.reporter)
        legacy = self.incident("legacy", 2, owner=self.reporter, status=IncidentStatus.RESOLVED)
        cancelled = self.incident("cancelled", 3, owner=self.reporter)
        IncidentService.close_reporter_sos(mine.external_id, self.reporter.id, self.db)
        IncidentService.update_incident_status(mine.id, IncidentStatus.RESOLVED, self.db)
        IncidentService.update_incident_status(responder.id, IncidentStatus.RESOLVED, self.db)
        IncidentService.update_incident_status(cancelled.id, IncidentStatus.CANCELLED, self.db)
        rows = {
            row["reference"]: row
            for row in reporter_activity(self.db, self.reporter.id, 20, self.start)["recent"]
        }
        self.assertEqual(rows[mine.external_id]["resolution_source"], "reporter")
        self.assertEqual(rows[responder.external_id]["resolution_source"], "responder")
        self.assertIsNone(rows[legacy.external_id]["resolution_source"])
        self.assertEqual(rows[cancelled.external_id]["status"], "cancelled")
        self.assertIsNotNone(rows[cancelled.external_id]["closed_at"])

        IncidentService.update_incident_status(responder.id, IncidentStatus.IN_PROGRESS, self.db)
        self.assertIsNone(responder.resolution_source)
        self.assertIsNone(responder.resolved_at)
