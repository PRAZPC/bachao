import os
import unittest
import tempfile
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from datetime import datetime, timedelta
from unittest.mock import patch
from sqlalchemy import create_engine
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from fastapi import FastAPI
from fastapi.testclient import TestClient
from jose import jwt
from core.database import Base, get_db
from core.config import settings
from core.staff_auth import COOKIE_NAME
from model.database_models import ReplayExecution, ReplayEvent, GuardianResponse, User, UserRole, Guardian, Incident, IncidentType, IncidentStatus
from services import incident_replay


class IncidentReplayTests(unittest.TestCase):
    def setUp(self):
        self.old = os.environ.get("BACHAO_REPLAY_ENABLED")
        os.environ["BACHAO_REPLAY_ENABLED"] = "true"
        self.engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        Base.metadata.create_all(self.engine)
        self.db = sessionmaker(bind=self.engine)()

    def tearDown(self):
        self.db.close(); self.engine.dispose()
        if self.old is None: os.environ.pop("BACHAO_REPLAY_ENABLED", None)
        else: os.environ["BACHAO_REPLAY_ENABLED"] = self.old

    def test_environment_requires_opt_in(self):
        os.environ["BACHAO_REPLAY_ENABLED"] = "false"
        with self.assertRaises(PermissionError): incident_replay.require_isolated_database(self.db)

    @patch("services.incident_replay.road_route", return_value=None)
    def test_lifecycle_persists_and_cleanup_retains_history(self, route):
        incident, guardian = incident_replay.create_fixtures(self.db)
        real_user = User(phone_number="9800000000", email="real@example.com", name="Real fixture", age=30, role=UserRole.GUARDIAN)
        self.db.add(real_user); self.db.flush()
        real_guardian = Guardian(user_id=real_user.id, certificate_type="Medical", certificate_photo_path="test", is_available=True, is_approved=True)
        other_sim_incident = Incident(external_id="SIM-OTHER", type=IncidentType.MEDICAL, latitude=27.7, longitude=85.3,
            source="SIMULATION", status=IncidentStatus.ACTIVE, description="not owned by replay")
        marker_only = Incident(external_id="SIM-MARKER", type=IncidentType.MEDICAL, latitude=27.7, longitude=85.3,
            source="APP", status=IncidentStatus.ACTIVE, description="Synthetic replay fixture")
        simulation_only = Incident(external_id="OTHER", type=IncidentType.MEDICAL, latitude=27.7, longitude=85.3,
            source="SIMULATION", status=IncidentStatus.ACTIVE, description="Synthetic replay fixture")
        self.db.add_all([real_guardian, other_sim_incident, marker_only, simulation_only]); self.db.flush()
        other_sim_incident.assigned_guardian_id = real_guardian.id
        self.db.commit()
        result = incident_replay.replay(self.db, incident, guardian)
        self.assertEqual(result["status"], "completed")
        self.assertEqual([e["event"] for e in result["events"]], ["UNASSIGNED", "ACCEPTED", "MOVING", "ROUTING", "ARRIVED", "CLOSED"])
        execution_id = result["execution_id"]
        incident_replay.cleanup(self.db)
        self.assertEqual(self.db.query(ReplayExecution).count(), 1)
        self.assertGreater(self.db.query(ReplayEvent).filter_by(execution_id=execution_id).count(), 0)
        self.assertEqual(incident_replay.fixtures(self.db)[0], [])
        self.assertIsNotNone(self.db.get(Incident, other_sim_incident.id))
        self.assertIsNotNone(self.db.get(Guardian, real_guardian.id))
        self.assertIsNotNone(self.db.get(User, real_user.id))
        self.assertIsNotNone(self.db.get(Incident, marker_only.id))
        self.assertIsNotNone(self.db.get(Incident, simulation_only.id))
        self.assertEqual(self.db.get(Incident, other_sim_incident.id).assigned_guardian_id, real_guardian.id)

    def test_production_named_database_rejected(self):
        engine = create_engine("sqlite:///bachao.db")
        session = sessionmaker(bind=engine)()
        try:
            with self.assertRaises(PermissionError): incident_replay.require_isolated_database(session)
        finally: session.close(); engine.dispose()

    @patch("services.incident_replay.road_route", return_value=None)
    def test_retry_resumes_after_movement_failure_without_reaccepting(self, route):
        from services.guardian_tracking import apply_guardian_location as real_update
        attempts_movement = [0]
        def fail_once(guardian, lat, lng, db, *, synthetic=False):
            attempts_movement[0] += 1
            if attempts_movement[0] == 1: raise ValueError("synthetic location rejected")
            return real_update(guardian, lat, lng, db, synthetic=synthetic)
        incident, guardian = incident_replay.create_fixtures(self.db)
        with patch("services.incident_replay.apply_guardian_location", side_effect=fail_once):
            failed = incident_replay.replay(self.db, incident, guardian)
            self.assertEqual(failed["status"], "failed")
            resumed = incident_replay.replay(self.db, incident, guardian)
        self.assertEqual(resumed["status"], "completed")
        attempts = self.db.query(ReplayExecution).filter_by(incident_id=incident.id).order_by(ReplayExecution.started_at).all()
        self.assertEqual(len(attempts), 2)
        self.assertEqual(attempts[1].previous_execution_id, attempts[0].id)
        self.assertEqual(attempts[1].retry_count, 1)
        self.assertEqual(self.db.query(GuardianResponse).filter_by(incident_id=incident.id, response_type="ACCEPTED").count(), 1)

    @patch("services.incident_replay.road_route", return_value=None)
    def test_completed_replay_cannot_be_repeated(self, route):
        incident, guardian = incident_replay.create_fixtures(self.db)
        incident_replay.replay(self.db, incident, guardian)
        with self.assertRaises(ValueError): incident_replay.replay(self.db, incident, guardian)

    @patch("services.incident_replay.road_route", return_value=None)
    @patch("services.guardian_tracking.record_tracking")
    @patch("ws.publish.publish")
    def test_replay_does_not_publish_emergency_websocket_events(self, publish, record_tracking, route):
        incident, guardian = incident_replay.create_fixtures(self.db)
        incident_replay.replay(self.db, incident, guardian)
        publish.assert_not_called()
        record_tracking.assert_not_called()

    def test_dashboard_routes_enforce_staff_roles(self):
        from api.dashboard import router
        app = FastAPI(); app.include_router(router, prefix="/api")
        app.dependency_overrides[get_db] = lambda: self.db
        client = TestClient(app, follow_redirects=False)
        paths = [("GET", "/api/backend-dashboard/incident-replay", 200), ("GET", "/api/backend-dashboard/replay", 200),
            ("POST", "/api/backend-dashboard/replay/create", 200), ("POST", "/api/backend-dashboard/replay/999/run/999", 404),
            ("DELETE", "/api/backend-dashboard/replay", 200)]
        for method, path, _ in paths:
            response = client.request(method, path, headers={"Accept": "application/json"})
            self.assertEqual(response.status_code, 401, (method, path, response.text))
        for role, staff in ((UserRole.ADMIN, True), (UserRole.DISPATCHER, True), (UserRole.USER, False), (UserRole.GUARDIAN, False)):
            user = User(phone_number=f"98{len(role.value):08d}", email=f"{role.value}@example.test", name="Role test", age=30, role=role)
            self.db.add(user); self.db.commit(); self.db.refresh(user)
            token = jwt.encode({"sub": str(user.id), "exp": datetime.utcnow() + timedelta(minutes=5)}, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
            client.cookies.set(COOKIE_NAME, token)
            for method, path, staff_status in paths:
                response = client.request(method, path, headers={"Accept": "application/json"})
                expected = staff_status if staff else 403
                self.assertEqual(response.status_code, expected, (role, method, path, response.text))
            client.cookies.clear()
        self.assertEqual(client.get(paths[0][1], headers={"Accept": "text/html"}).status_code, 303)


    def test_unsupported_staff_role_is_rejected(self):
        from types import SimpleNamespace
        from core.staff_auth import is_staff
        unsupported = SimpleNamespace(is_active=True, role="volunteer")
        self.assertFalse(is_staff(unsupported))

    @patch("services.incident_replay.road_route", return_value=None)
    def test_dashboard_replay_workflow_persists_history_through_cleanup(self, route):
        from api.dashboard import router
        app = FastAPI(); app.include_router(router, prefix="/api")
        app.dependency_overrides[get_db] = lambda: self.db
        client = TestClient(app, follow_redirects=False)
        staff = User(phone_number="9800000099", email="replay-admin@example.test", name="Replay Admin", age=35, role=UserRole.ADMIN)
        self.db.add(staff); self.db.commit(); self.db.refresh(staff)
        token = jwt.encode({"sub": str(staff.id), "exp": datetime.utcnow() + timedelta(minutes=5)}, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
        client.cookies.set(COOKIE_NAME, token)
        page = client.get("/api/backend-dashboard/incident-replay")
        self.assertEqual(page.status_code, 200)
        self.assertIn("Incident Replay", page.text)
        created = client.post("/api/backend-dashboard/replay/create")
        self.assertEqual(created.status_code, 200, created.text)
        data = created.json()
        replayed = client.post(f"/api/backend-dashboard/replay/{data['incident_id']}/run/{data['guardian_id']}")
        self.assertEqual(replayed.status_code, 200, replayed.text)
        self.assertEqual(replayed.json()["status"], "completed")
        self.assertEqual([e["event"] for e in replayed.json()["events"] if e["result"] == "success"], ["UNASSIGNED", "ACCEPTED", "MOVING", "ARRIVED", "CLOSED"])
        before = client.get("/api/backend-dashboard/replay").json()
        self.assertEqual(len(before["history"]), 1)
        cleaned = client.delete("/api/backend-dashboard/replay")
        self.assertEqual(cleaned.status_code, 200, cleaned.text)
        after = client.get("/api/backend-dashboard/replay").json()
        self.assertEqual(len(after["history"]), 1)
        self.assertEqual(after["history"][0]["cleanup_status"], "fixtures_removed")

    def test_authenticated_guardian_location_endpoint_uses_shared_update(self):
        from api.guardians import router as guardian_router
        from core.auth import create_access_token
        app = FastAPI(); app.include_router(guardian_router, prefix="/api/guardians")
        app.dependency_overrides[get_db] = lambda: self.db
        client = TestClient(app)
        user = User(phone_number="9800000011", email="guardian@example.test", name="Synthetic Guardian", age=30, role=UserRole.GUARDIAN)
        other_user = User(phone_number="9800000012", email="other@example.test", name="Other Guardian", age=30, role=UserRole.GUARDIAN)
        self.db.add_all([user, other_user]); self.db.flush()
        guardian = Guardian(user_id=user.id, certificate_type="Simulation", certificate_photo_path="SIMULATION", current_lat=27.70, current_lng=85.30)
        other = Guardian(user_id=other_user.id, certificate_type="Simulation", certificate_photo_path="SIMULATION", current_lat=27.60, current_lng=85.20)
        self.db.add_all([guardian, other]); self.db.commit()
        url = "/api/guardians/location"
        self.assertIn(client.post(url, data={"latitude": 27.71, "longitude": 85.31}).status_code, (401, 403))
        headers = {"Authorization": "Bearer invalid"}
        self.assertEqual(client.post(url, data={"latitude": 27.71, "longitude": 85.31}, headers=headers).status_code, 401)
        token = create_access_token({"sub": str(user.id)})
        headers = {"Authorization": "Bearer " + token}
        invalid = client.post(url, data={"latitude": 91, "longitude": 85.31}, headers=headers)
        self.assertEqual(invalid.status_code, 400)
        response = client.post(url, data={"latitude": 27.71, "longitude": 85.31, "guardian_id": other.id}, headers=headers)
        self.assertEqual(response.status_code, 200, response.text)
        self.db.refresh(guardian); self.db.refresh(other)
        self.assertEqual((guardian.current_lat, guardian.current_lng), (27.71, 85.31))
        self.assertIsNotNone(guardian.last_location_update)
        self.assertEqual((other.current_lat, other.current_lng), (27.60, 85.20))



    def test_accept_arrival_and_closure_failures_resume_without_repeating_completed_responses(self):
        from services.incident_service import GuardianResponseService
        original = GuardianResponseService.create_response
        for failure_action in ("ACCEPTED", "ARRIVED", "COMPLETED"):
            with self.subTest(action=failure_action):
                incident, guardian = incident_replay.create_fixtures(self.db)
                failed_once = [False]
                def fail_once(incident_id, guardian_id, response_type, **kwargs):
                    if response_type == failure_action and not failed_once[0]:
                        failed_once[0] = True
                        raise ValueError("injected " + failure_action + " failure")
                    return original(incident_id, guardian_id, response_type, **kwargs)
                with patch.object(GuardianResponseService, "create_response", side_effect=fail_once), \
                     patch("services.incident_replay.road_route", return_value=None):
                    first = incident_replay.replay(self.db, incident, guardian)
                    self.assertEqual(first["status"], "failed")
                    second = incident_replay.replay(self.db, incident, guardian)
                self.assertEqual(second["status"], "completed")
                responses = self.db.query(GuardianResponse).filter_by(incident_id=incident.id).all()
                for action in ("ACCEPTED", "ARRIVED", "COMPLETED"):
                    self.assertEqual(sum(r.response_type == action for r in responses), 1, (failure_action, action))

    def test_routing_exception_is_diagnostic_not_lifecycle_failure(self):
        incident, guardian = incident_replay.create_fixtures(self.db)
        with patch("services.incident_replay.road_route", side_effect=TimeoutError("route offline")):
            result = incident_replay.replay(self.db, incident, guardian)
        self.assertEqual(result["status"], "completed")
        routing = self.db.query(ReplayEvent).filter_by(execution_id=result["execution_id"], event="ROUTING").one()
        self.assertEqual(routing.result, "unavailable")
        self.assertIn("route offline", routing.details)

    def test_cleanup_failure_rolls_back_and_records_failure(self):
        incident, guardian = incident_replay.create_fixtures(self.db)
        incident_replay.replay(self.db, incident, guardian)
        original_commit = self.db.commit
        calls = [0]
        def fail_once():
            if calls[0] == 0:
                calls[0] += 1
                raise OperationalError("cleanup", {}, Exception("injected failure"))
            return original_commit()
        with patch.object(self.db, "commit", side_effect=fail_once):
            result = incident_replay.cleanup(self.db)
        self.assertFalse(result["cleaned"])
        self.assertIsNotNone(self.db.get(Incident, incident.id))
        execution = self.db.query(ReplayExecution).filter_by(incident_id=incident.id).one()
        self.assertEqual(execution.cleanup_status, "failed")
        self.assertIsNotNone(self.db.query(ReplayEvent).filter_by(execution_id=execution.id, event="CLEANUP", result="failed").first())
        self.assertTrue(incident_replay.cleanup(self.db)["cleaned"])
        self.assertEqual(self.db.query(ReplayEvent).filter_by(execution_id=execution.id, event="CLEANUP").count(), 1)

    def test_active_index_allows_other_incidents_and_retries_after_inactive_attempt(self):
        first, _ = incident_replay.create_fixtures(self.db)
        second, _ = incident_replay.create_fixtures(self.db)
        first_attempt = ReplayExecution(id="first-running", incident_id=first.id, status="running")
        other_attempt = ReplayExecution(id="other-running", incident_id=second.id, status="running")
        self.db.add_all([first_attempt, other_attempt])
        self.db.commit()
        duplicate = ReplayExecution(id="duplicate-running", incident_id=first.id, status="running")
        self.db.add(duplicate)
        with self.assertRaises(IntegrityError):
            self.db.commit()
        self.db.rollback()
        self.db.query(ReplayExecution).filter_by(id="first-running").update({"status": "failed"})
        self.db.add(ReplayExecution(id="retry-running", incident_id=first.id, status="running"))
        self.db.commit()
        self.assertEqual(self.db.query(ReplayExecution).filter_by(incident_id=first.id, status="running").count(), 1)
        self.assertEqual(self.db.query(ReplayExecution).filter_by(incident_id=second.id, status="running").count(), 1)

    def test_concurrent_replay_claim_has_single_winner(self):
        with tempfile.TemporaryDirectory(prefix="bachao-replay-") as directory:
            engine = create_engine(f"sqlite:///{directory}/replay.sqlite", connect_args={"timeout": 10, "check_same_thread": False})
            prior_url = os.environ.get("BACHAO_REPLAY_DB_URL")
            os.environ["BACHAO_REPLAY_DB_URL"] = str(engine.url)
            Base.metadata.create_all(engine)
            factory = sessionmaker(bind=engine)
            setup = factory()
            incident, guardian = incident_replay.create_fixtures(setup)
            incident_id, guardian_id = incident.id, guardian.id
            setup.close()
            barrier = Barrier(2)
            def run_once():
                db = factory()
                try:
                    inc = db.get(Incident, incident_id); guard = db.get(Guardian, guardian_id)
                    barrier.wait()
                    return incident_replay.replay(db, inc, guard)["status"]
                except (ValueError, OperationalError, Exception) as exc:
                    return type(exc).__name__
                finally:
                    db.close()
            with patch("services.incident_replay.road_route", return_value=None):
                with ThreadPoolExecutor(max_workers=2) as pool:
                    outcomes = list(pool.map(lambda _: run_once(), range(2)))
            check = factory()
            try:
                self.assertEqual(outcomes.count("completed"), 1, outcomes)
                self.assertEqual(check.query(ReplayExecution).filter_by(incident_id=incident_id).count(), 1)
                self.assertEqual(check.query(GuardianResponse).filter_by(incident_id=incident_id, response_type="ACCEPTED").count(), 1)
            finally:
                check.close(); engine.dispose()
                if prior_url is None: os.environ.pop("BACHAO_REPLAY_DB_URL", None)
                else: os.environ["BACHAO_REPLAY_DB_URL"] = prior_url


if __name__ == "__main__": unittest.main()
