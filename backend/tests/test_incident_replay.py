import asyncio
import json
import multiprocessing
import os
import tempfile
import unittest
import urllib.error
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from datetime import timedelta
from pathlib import Path
from threading import Barrier, Event, current_thread
from unittest.mock import patch

import httpx
from fastapi import FastAPI
from fastapi.testclient import TestClient
from jose import jwt
from sqlalchemy import create_engine, event, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

from core.config import settings
from core.database import Base, get_db
from core.staff_auth import COOKIE_NAME
from model.database_models import (
    Guardian, GuardianResponse, Incident, IncidentStatus, IncidentType,
    ReplayEvent, ReplayExecution, User, UserRole,
)
from services import incident_replay as replay, routing
from services.incident_service import GuardianResponseService

BASE = "/api/backend-dashboard/replay"


def interrupted_worker(url, incident_id, guardian_id):
    engine = create_engine(url)
    with sessionmaker(bind=engine)() as db:
        execution_id = replay._claim(db, incident_id, guardian_id)
        with replay._owned_stage(db, execution_id) as (execution, incident, guardian):
            replay._response(db, execution, incident, guardian, "ACCEPTED")
        os._exit(23)


class IncidentReplayTests(unittest.TestCase):
    def setUp(self):
        directory = self.enterContext(tempfile.TemporaryDirectory(prefix="bachao-replay-"))
        self.url = f"sqlite:///{Path(directory, 'fixtures-replay.sqlite').as_posix()}"
        self.enterContext(patch.dict(os.environ, {"BACHAO_REPLAY_ENABLED": "true", "BACHAO_REPLAY_DB_URL": self.url}))
        self.engine = create_engine(self.url)
        self.addCleanup(self.engine.dispose)
        Base.metadata.create_all(self.engine)
        self.factory = sessionmaker(bind=self.engine)
        routing.clear_cache()
        self.addCleanup(routing.clear_cache)
        self.provider = self.enterContext(patch.object(routing, "_http_json", return_value={"code": "NoRoute"}))

    def create(self):
        with self.factory() as db:
            incident, guardian = replay.create_fixtures(db)
            return incident.id, guardian.id, incident.external_id

    def play(self, incident_id, guardian_id):
        with self.factory() as db:
            return replay.replay(db, incident_id, guardian_id)

    def clean(self):
        with self.factory() as db:
            return replay.cleanup(db)

    def client_app(self):
        from api.dashboard import router

        app = FastAPI()
        app.include_router(router, prefix="/api")

        def database():
            with self.factory() as db:
                yield db

        app.dependency_overrides[get_db] = database
        return app

    def staff_token(self, role=UserRole.ADMIN):
        with self.factory.begin() as db:
            user = User(phone_number=f"98{len(role.value):08d}", email=f"{role.value}@example.test",
                        name="Staff authorization fixture", age=30, role=role)
            db.add(user)
            db.flush()
            return jwt.encode({"sub": str(user.id), "exp": replay._now() + timedelta(minutes=5)},
                              settings.SECRET_KEY, algorithm=settings.ALGORITHM)

    def authorized_client(self, app=None, **kwargs):
        client = self.enterContext(TestClient(app or self.client_app(), follow_redirects=False, **kwargs))
        client.cookies.set(COOKIE_NAME, self.staff_token())
        return client

    def assert_responses(self, db, incident_id, expected=("ACCEPTED", "ARRIVED", "COMPLETED")):
        responses = db.query(GuardianResponse).filter_by(incident_id=incident_id).order_by(GuardianResponse.id)
        self.assertEqual([row.response_type for row in responses], list(expected))

    def test_environment_requires_opt_in_and_exact_replay_filename(self):
        with patch.dict(os.environ, {"BACHAO_REPLAY_ENABLED": "false"}), self.factory() as db:
            with self.assertRaises(replay.ReplayForbidden):
                replay.require_isolated_database(db)
        for url in ("sqlite:///./bachao.db", "sqlite:///replay-folder/production.sqlite",
                    "sqlite:///production.sqlite?mode=replay", "sqlite:///fixture-replay.sqlite?uri=true"):
            with self.subTest(url=url), patch.dict(os.environ, {"BACHAO_REPLAY_DB_URL": url}):
                engine = create_engine(url)
                self.addCleanup(engine.dispose)
                with sessionmaker(bind=engine)() as db, self.assertRaises(replay.ReplayForbidden):
                    replay.require_isolated_database(db)

    def test_every_ownership_marker_and_pair_is_required(self):
        changes = (
            (Incident, "source", "APP"),
            (Incident, "external_id", "SIM-unrelated"),
            (Incident, "external_id", None),
            (Incident, "description", "Unrelated simulation"),
            (Incident, "description", None),
            (User, "email", "replay-not-a-fixture@example.invalid"),
            (User, "email", ""),
            (User, "role", UserRole.USER),
            (Guardian, "certificate_type", "Medical"),
            (Guardian, "certificate_photo_path", "unrelated.pdf"),
        )
        for model, field, value in changes:
            with self.subTest(model=model.__name__, field=field, value=value):
                incident_id, guardian_id, _ = self.create()
                with self.factory.begin() as db:
                    incident, guardian = db.get(Incident, incident_id), db.get(Guardian, guardian_id)
                    item = {Incident: incident, Guardian: guardian, User: guardian.user}[model]
                    setattr(item, field, value)
                    user_id = guardian.user_id
                with self.assertRaises(replay.ReplayForbidden):
                    self.play(incident_id, guardian_id)
                with self.factory() as db:
                    incidents, guardians = replay.fixtures(db)
                    if model is Incident:
                        self.assertNotIn(incident_id, [item.id for item in incidents])
                    else:
                        self.assertNotIn(guardian_id, [item.id for item in guardians])
                self.clean()
                with self.factory() as db:
                    if model is Incident:
                        self.assertIsNotNone(db.get(Incident, incident_id))
                    else:
                        self.assertIsNotNone(db.get(Guardian, guardian_id))
                        self.assertIsNotNone(db.get(User, user_id))
        incident_id, _, _ = self.create()
        _, other_guardian, _ = self.create()
        with self.assertRaises(replay.ReplayForbidden):
            self.play(incident_id, other_guardian)
        with self.factory() as db:
            self.assertEqual(db.query(ReplayExecution).count(), 0)

    def test_lifecycle_cleanup_history_and_reused_sqlite_ids(self):
        incident_id, guardian_id, reference = self.create()
        first = self.play(incident_id, guardian_id)
        self.assertEqual([item["event"] for item in first["events"]],
                         ["UNASSIGNED", "ACCEPTED", "MOVING", "ROUTING", "ARRIVED", "CLOSED"])
        self.assertEqual(self.clean()["incidents_removed"], 1)
        second_id, second_guardian, second_reference = self.create()
        self.assertEqual((incident_id, guardian_id), (second_id, second_guardian))
        self.assertNotEqual(reference, second_reference)
        second = self.play(second_id, second_guardian)
        self.assertEqual(second["status"], "completed")
        with self.factory() as db:
            self.assert_responses(db, second_id)
            before = db.get(ReplayExecution, first["execution_id"])
            after = db.get(ReplayExecution, second["execution_id"])
            self.assertEqual(before.fixture_reference, reference)
            self.assertEqual(before.cleanup_status, "fixtures_removed")
            self.assertEqual(after.fixture_reference, second_reference)
            self.assertIsNone(after.previous_execution_id)
            self.assertEqual(after.retry_count, 0)
            self.assertEqual(db.query(ReplayEvent).filter_by(execution_id=before.id).count(), 6)
            self.assertEqual(db.query(ReplayEvent).filter_by(execution_id=after.id).count(), 6)

    def test_cleanup_keeps_unrelated_records_and_refuses_to_break_references(self):
        incident_id, guardian_id, _ = self.create()
        with self.factory.begin() as db:
            user = User(phone_number="9800000000", email="other@example.com", name="Other", age=30,
                        role=UserRole.GUARDIAN)
            db.add(user)
            db.flush()
            other_guardian = Guardian(user_id=user.id, certificate_type="Medical", certificate_photo_path="test")
            other = Incident(external_id="SIM-OTHER", type=IncidentType.MEDICAL, latitude=27.7, longitude=85.3,
                             source="SIMULATION", status=IncidentStatus.ACTIVE, description="Unrelated simulation",
                             assigned_guardian_id=guardian_id)
            db.add_all([other_guardian, other])
            db.flush()
            other_id, other_guardian_id, user_id = other.id, other_guardian.id, user.id
        with self.assertRaisesRegex(replay.ReplayError, "Other incidents"):
            self.clean()
        with self.factory.begin() as db:
            self.assertIsNotNone(db.get(Incident, incident_id))
            self.assertIsNotNone(db.get(Guardian, guardian_id))
            db.get(Incident, other_id).assigned_guardian_id = other_guardian_id
        self.assertTrue(self.clean()["cleaned"])
        with self.factory() as db:
            self.assertEqual(db.get(Incident, other_id).assigned_guardian_id, other_guardian_id)
            self.assertIsNotNone(db.get(Guardian, other_guardian_id))
            self.assertIsNotNone(db.get(User, user_id))

    def test_replay_uses_no_notification_or_tracking_endpoints(self):
        incident_id, guardian_id, _ = self.create()
        with patch("ws.publish.publish") as publish, patch("services.guardian_tracking.record_tracking") as track:
            self.assertEqual(self.play(incident_id, guardian_id)["status"], "completed")
        publish.assert_not_called()
        track.assert_not_called()

    def test_dashboard_requires_staff_and_preserves_browser_login_redirect(self):
        app = self.client_app()
        paths = [("GET", "/api/backend-dashboard/incident-replay", 200), ("GET", BASE, 200),
                 ("POST", BASE + "/create", 200), ("POST", BASE + "/999/run/999", 404), ("DELETE", BASE, 200)]
        with TestClient(app, follow_redirects=False) as client:
            for method, path, _ in paths:
                self.assertEqual(client.request(method, path).status_code, 401)
            for role in (UserRole.ADMIN, UserRole.DISPATCHER, UserRole.USER, UserRole.GUARDIAN):
                client.cookies.set(COOKIE_NAME, self.staff_token(role))
                for method, path, status in paths:
                    result = client.request(method, path)
                    expected = status if role in (UserRole.ADMIN, UserRole.DISPATCHER) else 403
                    self.assertEqual(result.status_code, expected, (role, method, path, result.text))
                client.cookies.clear()
            self.assertEqual(client.get(paths[0][1], headers={"Accept": "text/html"}).status_code, 303)

    def test_unsupported_staff_role_is_rejected(self):
        from types import SimpleNamespace
        from core.staff_auth import is_staff

        self.assertFalse(is_staff(SimpleNamespace(is_active=True, role="volunteer")))

    def test_dashboard_returns_actionable_domain_errors_and_history(self):
        client = self.authorized_client()
        self.assertIn("Incident Replay", client.get("/api/backend-dashboard/incident-replay").text)
        data = client.post(BASE + "/create").json()
        run = f"{BASE}/{data['incident_id']}/run/{data['guardian_id']}"
        with patch.dict(os.environ, {"BACHAO_REPLAY_ENABLED": "false"}):
            for method, url in (("GET", BASE), ("POST", BASE + "/create"), ("POST", run), ("DELETE", BASE)):
                response = client.request(method, url)
                self.assertEqual(response.status_code, 403)
                self.assertEqual(response.json()["detail"]["code"], "replay_disabled")
        self.assertEqual(client.post(BASE + "/0/run/0").json()["detail"]["code"], "fixture_not_found")
        self.assertEqual(client.post(BASE + "/invalid/run/0").status_code, 422)
        other_id, other_guardian, _ = self.create()
        wrong = client.post(f"{BASE}/{data['incident_id']}/run/{other_guardian}")
        self.assertEqual((wrong.status_code, wrong.json()["detail"]["code"]), (403, "fixture_not_owned"))
        with self.factory.begin() as db:
            db.get(Incident, other_id).status = IncidentStatus.CANCELLED
        invalid = client.post(f"{BASE}/{other_id}/run/{other_guardian}")
        self.assertEqual((invalid.status_code, invalid.json()["detail"]["code"]), (409, "invalid_lifecycle"))
        response = client.post(run)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["status"], "completed")
        repeated = client.post(run)
        self.assertEqual((repeated.status_code, repeated.json()["detail"]["code"]), (409, "replay_completed"))
        self.assertEqual(client.delete(BASE).status_code, 200)
        history = client.get(BASE).json()["history"]
        self.assertEqual(len(history), 1)
        self.assertEqual(history[0]["fixture_reference"], data["reference"])
        self.assertEqual(history[0]["cleanup_status"], "fixtures_removed")

    def test_unexpected_fault_is_http_500_and_does_not_expose_exception_in_history(self):
        client = self.authorized_client(raise_server_exceptions=False)
        incident_id, guardian_id, _ = self.create()
        with patch.object(replay, "apply_guardian_location", side_effect=RuntimeError("private asset")):
            response = client.post(f"{BASE}/{incident_id}/run/{guardian_id}")
        self.assertEqual(response.status_code, 500)
        overview = client.get(BASE)
        self.assertNotIn("private asset", overview.text)
        self.assertEqual(overview.json()["history"][0]["status"], "failed")

    def test_authenticated_guardian_location_keeps_existing_behavior(self):
        from api.guardians import router
        from core.auth import create_access_token

        app = self.client_app()
        app.include_router(router, prefix="/api/guardians")
        _, guardian_id, _ = self.create()
        _, other_id, _ = self.create()
        with self.factory() as db:
            token = create_access_token({"sub": str(db.get(Guardian, guardian_id).user_id)})
        headers = {"Authorization": "Bearer " + token}
        url = "/api/guardians/location"
        with TestClient(app) as client:
            self.assertIn(client.post(url, data={"latitude": 27.71, "longitude": 85.31}).status_code, (401, 403))
            self.assertEqual(client.post(url, headers=headers, data={"latitude": 91, "longitude": 85.31}).status_code, 400)
            result = client.post(url, headers=headers, data={"latitude": 27.71, "longitude": 85.31, "guardian_id": other_id})
            self.assertEqual(result.status_code, 200, result.text)
        with self.factory() as db:
            guardian, other = db.get(Guardian, guardian_id), db.get(Guardian, other_id)
            self.assertEqual((guardian.current_lat, guardian.current_lng), (27.71, 85.31))
            self.assertEqual((other.current_lat, other.current_lng), (27.70, 85.33))


    def test_provider_failure_categories_are_safe_cached_and_do_not_abort(self):
        safe_test_cases = (
            (urllib.error.URLError(TimeoutError("private URL?token=secret")), None, "timeout"),
            (urllib.error.URLError("private URL?token=secret"), None, "provider_error"),
            (json.JSONDecodeError("private payload", "secret", 0), None, "malformed_response"),
            (None, {"code": "Ok", "routes": []}, "malformed_response"),
            (None, {"code": "NoRoute"}, "unavailable"),
        )
        for exception, body, category in safe_test_cases:
            with self.subTest(category=category, body=body):
                routing.clear_cache()
                self.provider.reset_mock()
                self.provider.side_effect = exception
                self.provider.return_value = body
                incident_id, guardian_id, _ = self.create()
                result = self.play(incident_id, guardian_id)
                self.assertEqual(result["status"], "completed")
                data = next(item["details"] for item in result["events"] if item["event"] == "ROUTING")
                self.assertEqual(data["failure_category"], category)
                self.assertTrue(data["failure"])
                self.assertNotIn("private", json.dumps(result))
                self.assertNotIn("secret", json.dumps(result))
                self.assertIsNone(routing.road_route(*replay.MOVING_POSITION, 27.71, 85.32))
                self.provider.assert_called_once()

    def test_successful_route_keeps_existing_interface(self):
        self.provider.return_value = {"code": "Ok", "routes": [{
            "duration": 190, "distance": 1234, "geometry": {"coordinates": [[85.331, 27.701], [85.32, 27.71]]},
        }]}
        incident, guardian, _ = self.create()
        result = self.play(incident, guardian)
        self.assertEqual(result["route"]["result"], "available")
        self.assertEqual(routing.road_route(*replay.MOVING_POSITION, 27.71, 85.32), {
            "points": [[27.701, 85.331], [27.71, 85.32]], "distance_m": 1234, "minutes": 4,
        })
        self.provider.assert_called_once()

    def test_failed_checkpoint_rolls_back_each_stage_after_the_real_service_flush(self):
        original = replay._checkpoint
        for target, responses in (
            ("ACCEPTED", ()), ("MOVING", ("ACCEPTED",)), ("ARRIVED", ("ACCEPTED",)),
            ("CLOSED", ("ACCEPTED", "ARRIVED")),
        ):
            with self.subTest(stage=target):
                incident_id, guardian_id, reference = self.create()

                def fail_checkpoint(db, execution, name, details, **kwargs):
                    original(db, execution, name, details, **kwargs)
                    if name == target:
                        db.flush()
                        raise RuntimeError("injected after domain flush and checkpoint write")

                with patch.object(replay, "_checkpoint", side_effect=fail_checkpoint):
                    with self.assertRaisesRegex(RuntimeError, "after domain flush"):
                        self.play(incident_id, guardian_id)
                with self.factory() as db:
                    self.assert_responses(db, incident_id, responses)
                    attempt = db.query(ReplayExecution).filter_by(fixture_reference=reference).one()
                    self.assertEqual(attempt.status, "failed")
                    self.assertIsNone(db.query(ReplayEvent).filter_by(execution_id=attempt.id, event=target).first())
                    if target == "MOVING":
                        guardian = db.get(Guardian, guardian_id)
                        self.assertEqual((guardian.current_lat, guardian.current_lng), (27.70, 85.33))
                    if target == "CLOSED":
                        self.assertEqual(db.get(Incident, incident_id).status, IncidentStatus.IN_PROGRESS)
                result = self.play(incident_id, guardian_id)
                self.assertEqual(result["status"], "completed")
                with self.factory() as db:
                    self.assert_responses(db, incident_id)
                    attempts = db.query(ReplayExecution).filter_by(fixture_reference=reference).order_by(
                        ReplayExecution.retry_count
                    ).all()
                    self.assertEqual(attempts[1].previous_execution_id, attempts[0].id)

    def test_failures_immediately_after_atomic_stage_commit_preserve_durable_transitions(self):
        original = replay._owned_stage
        for target, expected in (
            ("ACCEPTED", ("ACCEPTED",)), ("MOVING", ("ACCEPTED",)),
            ("ARRIVED", ("ACCEPTED", "ARRIVED")), ("CLOSED", ("ACCEPTED", "ARRIVED", "COMPLETED")),
        ):
            with self.subTest(stage=target):
                incident_id, guardian_id, reference = self.create()

                @contextmanager
                def after_commit(db, execution_id):
                    with original(db, execution_id) as stage:
                        yield stage
                        finished = stage[0].current_state
                    if finished == target:
                        raise RuntimeError("injected immediately after real commit")

                with patch.object(replay, "_owned_stage", after_commit):
                    with self.assertRaisesRegex(RuntimeError, "after real commit"):
                        self.play(incident_id, guardian_id)
                with self.factory() as db:
                    self.assert_responses(db, incident_id, expected)
                    attempt = db.query(ReplayExecution).filter_by(fixture_reference=reference).one()
                    self.assertEqual(attempt.current_state, target)
                    self.assertEqual(attempt.status, "completed" if target == "CLOSED" else "failed")
                    self.assertIsNotNone(db.query(ReplayEvent).filter_by(
                        execution_id=attempt.id, event=target, result="success").first())
                if target == "CLOSED":
                    with self.assertRaisesRegex(replay.ReplayError, "already completed"):
                        self.play(incident_id, guardian_id)
                else:
                    self.assertEqual(self.play(incident_id, guardian_id)["status"], "completed")
                with self.factory() as db:
                    self.assert_responses(db, incident_id)

    def test_legacy_upgrade_retains_audit_and_reconciles_an_already_resolved_incident(self):
        incident_id, guardian_id, _ = self.create()
        stamp = (replay._now() - timedelta(seconds=10)).strftime("%Y%m%d%H%M%S%f")
        reference = f"SIM-{stamp}"
        with self.factory.begin() as db:
            db.get(Incident, incident_id).external_id = reference
            db.get(Guardian, guardian_id).user.email = f"replay-{stamp}@example.invalid"
        with self.factory() as db:
            GuardianResponseService.create_response(incident_id, guardian_id, "ACCEPTED", notes="Synthetic replay", db=db)
            replay.apply_guardian_location(db.get(Guardian, guardian_id), *replay.MOVING_POSITION, db)
            for kind in ("ARRIVED", "COMPLETED"):
                GuardianResponseService.create_response(incident_id, guardian_id, kind, notes="Synthetic replay", db=db)
        with self.engine.begin() as connection:
            for statement in (
                "DROP INDEX uq_replay_active_fixture",
                "DROP INDEX ix_replay_executions_fixture_reference",
                "ALTER TABLE replay_executions DROP COLUMN fixture_reference",
                "ALTER TABLE replay_executions DROP COLUMN lease_expires_at",
                "CREATE UNIQUE INDEX uq_replay_active_incident ON replay_executions(incident_id) WHERE status = 'running'",
            ):
                connection.exec_driver_sql(statement)
            for key, status, cleanup in (("retained", "running", "retained"), ("cleaned", "completed", "fixtures_removed"),
                                         ("reused-id", "failed", "retained")):
                started_at = replay._now() if key != "reused-id" else replay._now() - timedelta(days=1)
                connection.execute(text(
                    "INSERT INTO replay_executions (id, incident_id, guardian_id, status, current_state, "
                    "started_at, retry_count, cleanup_status) VALUES "
                    "(:id, :incident, :guardian, :status, 'ARRIVED', :started, 0, :cleanup)"
                ), dict(id=key, incident=incident_id, guardian=guardian_id, status=status, cleanup=cleanup,
                        started=started_at.isoformat(sep=" ")))
            connection.execute(text(
                "INSERT INTO replay_events (execution_id, event, result, occurred_at) "
                "VALUES ('cleaned', 'CLOSED', 'success', :at)"
            ), {"at": replay._now().isoformat(sep=" ")})
        result = self.play(incident_id, guardian_id)
        self.assertEqual(result["status"], "completed")
        closed = next(record for record in result["events"] if record["event"] == "CLOSED")
        self.assertTrue(closed["details"]["reconciled"])
        with self.factory() as db:
            self.assert_responses(db, incident_id)
            self.assertEqual(db.get(ReplayExecution, "retained").status, "interrupted")
            self.assertEqual(db.get(ReplayExecution, "retained").fixture_reference, reference)
            self.assertEqual(db.get(ReplayExecution, result["execution_id"]).previous_execution_id, "retained")
            self.assertIsNone(db.get(ReplayExecution, "cleaned").fixture_reference)
            self.assertIsNone(db.get(ReplayExecution, "reused-id").fixture_reference)
            self.assertEqual(db.query(ReplayEvent).filter_by(execution_id="cleaned").count(), 1)

    def test_cleanup_rollback_preserves_fixtures_and_records_failure(self):
        incident_id, guardian_id, _ = self.create()
        execution_id = self.play(incident_id, guardian_id)["execution_id"]
        with self.factory() as db:
            def fail_commit(_):
                raise RuntimeError("injected failure after fixture deletes")

            event.listen(db, "before_commit", fail_commit, once=True)
            with self.assertRaisesRegex(RuntimeError, "after fixture deletes"):
                replay.cleanup(db)
        with self.factory() as db:
            self.assertIsNotNone(db.get(Incident, incident_id))
            self.assertIsNotNone(db.get(Guardian, guardian_id))
            self.assert_responses(db, incident_id)
            self.assertEqual(db.get(ReplayExecution, execution_id).cleanup_status, "failed")
            self.assertEqual(db.query(ReplayEvent).filter_by(execution_id=execution_id, event="CLEANUP").count(), 1)
        self.assertTrue(self.clean()["cleaned"])

    def test_database_index_rejects_duplicate_owners_by_fixture_reference(self):
        incident_id, guardian_id, reference = self.create()
        second, _, second_reference = self.create()
        with self.factory() as db:
            replay._claim(db, incident_id, guardian_id)
            db.add(ReplayExecution(id="independent", incident_id=incident_id, fixture_reference=second_reference))
            db.commit()
            db.add(ReplayExecution(id="duplicate", incident_id=second, fixture_reference=reference))
            with self.assertRaises(IntegrityError):
                db.commit()



    def test_active_replay_blocks_cleanup_and_second_claim_on_separate_connections(self):
        incident_id, guardian_id, reference = self.create()
        routing_started, release = Event(), Event()

        def slow_route(*_):
            routing_started.set()
            if not release.wait(8):
                raise RuntimeError("test did not release routing")
            return {"code": "NoRoute"}

        self.provider.side_effect = slow_route
        with ThreadPoolExecutor(max_workers=2) as pool:
            first = pool.submit(self.play, incident_id, guardian_id)
            try:
                self.assertTrue(routing_started.wait(5))
                with self.assertRaisesRegex(replay.ReplayError, "blocked by a running replay"):
                    self.clean()
                with self.assertRaisesRegex(replay.ReplayError, "already running"):
                    pool.submit(self.play, incident_id, guardian_id).result(timeout=5)
                with self.factory() as db:
                    self.assertIsNotNone(db.get(Incident, incident_id))
                    self.assertIsNotNone(db.get(Guardian, guardian_id))
                    self.assertEqual(db.query(ReplayExecution).filter_by(fixture_reference=reference).count(), 1)
            finally:
                release.set()
            self.assertEqual(first.result(timeout=5)["status"], "completed")
        self.assertTrue(self.clean()["cleaned"])

    def test_active_replay_and_cleanup_are_http_409_and_slow_routing_leaves_event_loop_free(self):
        app = self.client_app()
        loop_progress = asyncio.Event()
        routing_started = Event()
        routing_progress = []

        @app.get("/unrelated")
        async def unrelated():
            loop_progress.set()
            return {"ok": True}

        incident_id, guardian_id, _ = self.create()
        token = self.staff_token()

        async def requests():
            loop = asyncio.get_running_loop()
            release = Event()

            def slow_route(*_):
                routing_started.set()
                routing_progress.append(release.wait(6))
                return {"code": "NoRoute"}

            self.provider.side_effect = slow_route
            headers = {"Authorization": "Bearer " + token}
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test", headers=headers) as client:
                run = f"{BASE}/{incident_id}/run/{guardian_id}"
                first = asyncio.create_task(client.post(run))
                try:
                    self.assertTrue(await loop.run_in_executor(None, routing_started.wait, 4))
                    unrelated_response = await asyncio.wait_for(client.get("/unrelated"), 3)
                    self.assertEqual(unrelated_response.json(), {"ok": True})
                    self.assertTrue(loop_progress.is_set())
                    for response in (await client.post(run), await client.delete(BASE)):
                        self.assertEqual(response.status_code, 409)
                        self.assertEqual(response.json()["detail"]["code"], "replay_running")
                finally:
                    release.set()
                    self.assertEqual((await first).status_code, 200)

        asyncio.run(requests())
        self.assertEqual(routing_progress, [True], "the async endpoint must respond before routing finishes")

    def test_cleanup_claim_race_checks_fixtures_after_cleanup_commits(self):
        incident_id, guardian_id, _ = self.create()
        deleting, release, claiming = Event(), Event(), Event()

        def clean():
            with self.factory() as db:
                def before_commit(_):
                    deleting.set()
                    if not release.wait(8):
                        raise RuntimeError("test did not release cleanup")

                event.listen(db, "before_commit", before_commit, once=True)
                return replay.cleanup(db)

        def run():
            claiming.set()
            return self.play(incident_id, guardian_id)

        with ThreadPoolExecutor(max_workers=2) as pool:
            cleanup = pool.submit(clean)
            try:
                self.assertTrue(deleting.wait(5))
                claim = pool.submit(run)
                self.assertTrue(claiming.wait(5))
            finally:
                release.set()
            self.assertTrue(cleanup.result(timeout=5)["cleaned"])
            with self.assertRaises(replay.ReplayNotFound):
                claim.result(timeout=5)
        with self.factory() as db:
            self.assertEqual(db.query(ReplayExecution).count(), 0)

    def test_independent_fixtures_can_route_simultaneously(self):
        first, second = self.create(), self.create()
        barrier = Barrier(2, timeout=5)

        def route(*_):
            barrier.wait()
            return {"code": "NoRoute"}

        self.provider.side_effect = route
        with ThreadPoolExecutor(max_workers=2) as pool:
            attempts = [pool.submit(self.play, *fixture[:2]) for fixture in (first, second)]
            self.assertEqual([attempt.result(timeout=8)["status"] for attempt in attempts], ["completed", "completed"])

    def test_process_exit_leaves_lease_then_retry_resumes_from_durable_acceptance(self):
        incident_id, guardian_id, reference = self.create()
        worker = multiprocessing.get_context("spawn").Process(target=interrupted_worker, args=(self.url, incident_id, guardian_id))
        worker.start()
        try:
            worker.join(8)
            self.assertEqual(worker.exitcode, 23)
        finally:
            if worker.is_alive():
                worker.terminate()
                worker.join(4)
            worker.close()
        with self.factory() as db:
            attempt = db.query(ReplayExecution).filter_by(fixture_reference=reference).one()
            self.assert_responses(db, incident_id, ("ACCEPTED",))
            self.assertEqual(attempt.status, "running")
            lease, old_id = attempt.lease_expires_at, attempt.id
        with self.assertRaisesRegex(replay.ReplayError, "already running"):
            self.play(incident_id, guardian_id)
        with patch.object(replay, "_now", return_value=lease):
            result = self.play(incident_id, guardian_id)
        with self.factory() as db:
            self.assert_responses(db, incident_id)
            self.assertEqual(db.get(ReplayExecution, old_id).status, "interrupted")
            self.assertEqual(db.get(ReplayExecution, result["execution_id"]).previous_execution_id, old_id)

    def test_lease_heartbeat_keeps_a_replay_live_during_routing(self):
        incident_id, guardian_id, _ = self.create()
        route_started, release, renewal_allowed, renewed = Event(), Event(), Event(), Event()
        start = replay._now()
        clock = [start]
        original = replay._owner

        def owner(db, execution_id):
            execution = original(db, execution_id)
            if current_thread().name == "replay-lease" and renewal_allowed.is_set():
                renewed.set()
            return execution

        def route(*_):
            route_started.set()
            if not release.wait(8):
                raise RuntimeError("test did not release routing")
            return {"code": "NoRoute"}

        self.provider.side_effect = route
        with (patch.object(replay, "_now", side_effect=lambda: clock[0]),
              patch.object(replay, "_owner", side_effect=owner),
              patch.object(replay, "HEARTBEAT_SECONDS", 0.02),
              ThreadPoolExecutor() as pool):
            future = pool.submit(self.play, incident_id, guardian_id)
            try:
                self.assertTrue(route_started.wait(5))
                clock[0] = start + timedelta(seconds=50)
                renewal_allowed.set()
                self.assertTrue(renewed.wait(5))
                clock[0] = start + timedelta(seconds=70)
                with self.assertRaisesRegex(replay.ReplayError, "blocked by a running replay"):
                    self.clean()
            finally:
                release.set()
            self.assertEqual(future.result(timeout=5)["status"], "completed")

    def test_expired_worker_is_fenced_after_successor_claims(self):
        incident_id, guardian_id, reference = self.create()
        stale_routing, release_stale, new_routing, release_new = Event(), Event(), Event(), Event()
        start = replay._now()
        clock = [start]

        def route(*_):
            entered, release = (stale_routing, release_stale) if not stale_routing.is_set() else (new_routing, release_new)
            entered.set()
            if not release.wait(8):
                raise RuntimeError("test did not release routing")
            return routing.RouteDiagnostic(category="unavailable", message="No route")

        with (patch.object(replay, "_now", side_effect=lambda: clock[0]),
              patch.object(replay, "road_route_diagnostics", side_effect=route),
              patch.object(replay, "HEARTBEAT_SECONDS", 60),
              ThreadPoolExecutor(max_workers=2) as pool):
            stale = pool.submit(self.play, incident_id, guardian_id)
            try:
                self.assertTrue(stale_routing.wait(5))
                clock[0] += replay.LEASE
                successor = pool.submit(self.play, incident_id, guardian_id)
                self.assertTrue(new_routing.wait(5))
                release_stale.set()
                with self.assertRaisesRegex(replay.ReplayError, "lost its lease"):
                    stale.result(timeout=5)
                with self.factory() as db:
                    old, running = db.query(ReplayExecution).filter_by(fixture_reference=reference).order_by(
                        ReplayExecution.retry_count).all()
                    self.assertEqual((old.status, running.status), ("interrupted", "running"))
                    self.assertEqual(running.previous_execution_id, old.id)
                    self.assert_responses(db, incident_id, ("ACCEPTED",))
                    self.assertIsNone(db.query(ReplayEvent).filter_by(execution_id=old.id, event="ROUTING").first())
                with self.assertRaisesRegex(replay.ReplayError, "already running"):
                    self.play(incident_id, guardian_id)
            finally:
                release_stale.set()
                release_new.set()
            self.assertEqual(successor.result(timeout=5)["status"], "completed")
        with self.factory() as db:
            self.assert_responses(db, incident_id)

    def test_cleanup_can_recover_an_expired_lease_and_retains_interruption(self):
        incident_id, guardian_id, _ = self.create()
        with self.factory() as db:
            execution_id = replay._claim(db, incident_id, guardian_id)
            expires = db.get(ReplayExecution, execution_id).lease_expires_at
        with patch.object(replay, "_now", return_value=expires):
            self.assertTrue(self.clean()["cleaned"])
        with self.factory() as db:
            attempt = db.get(ReplayExecution, execution_id)
            self.assertEqual((attempt.status, attempt.cleanup_status), ("interrupted", "fixtures_removed"))
            self.assertIsNone(db.get(Incident, incident_id))
            self.assertIsNone(db.get(Guardian, guardian_id))
            self.assertIsNotNone(db.query(ReplayEvent).filter_by(execution_id=execution_id, event="INTERRUPTED").first())


if __name__ == "__main__":
    unittest.main()
