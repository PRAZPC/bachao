import json
import os
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from simulation.contracts.events import read_run, serialize_events
from simulation.integration.bachao import sos_payload
from simulation.integration.engine import run_scenario
from simulation.integration.replay import (
    ReplayError,
    _replay_in_process,
    main,
    replay_incident,
)
from simulation.integration.replay_fixtures import (
    create_user,
    isolated_routes,
    seed_actors,
)
from simulation.scenarios.generate import generate_scenario, preset

EXAMPLE = (
    Path(__file__).resolve().parents[2] / "scenarios" / "example" / "manifest.json"
)


class IsolatedReplayTests(unittest.TestCase):
    def test_shared_example_replays_decline_and_completed_response(self):
        _, _, events = read_run(EXAMPLE)
        result = replay_incident(EXAMPLE, "incident-a")
        self.assertEqual(result["backend_status"], "resolved")
        self.assertEqual(result["category"], "Medical")
        self.assertEqual(
            result["backend_reference"], sos_payload(events[0])["request_id"]
        )
        self.assertIsInstance(result["backend_incident_id"], int)
        self.assertEqual(
            [
                (row["response_type"], row["guardian_id"], row["simulation_time_s"])
                for row in result["responses"]
            ],
            [
                ("DECLINED", "guardian-a", 0),
                ("ACCEPTED", "guardian-b", 0),
                ("ARRIVED", "guardian-b", 3),
                ("COMPLETED", "guardian-b", 5),
            ],
        )
        self.assertEqual(
            len({row["backend_response_id"] for row in result["responses"]}), 4
        )
        with self.assertRaisesRegex(ReplayError, "not resolved"):
            replay_incident(EXAMPLE, "incident-c")

    def test_generated_run_replays_against_actual_routes(self):
        scenario, manifest = generate_scenario(
            preset("normal"), seed=141, code_version="test"
        )
        events = run_scenario(scenario, manifest)
        with TemporaryDirectory() as temporary:
            run = Path(temporary)
            path = run / "manifest.json"
            path.write_text(json.dumps(manifest), encoding="utf-8")
            (run / manifest["scenario_path"]).write_text(
                json.dumps(scenario), encoding="utf-8"
            )
            (run / manifest["outputs"]["events"]).write_bytes(
                serialize_events(events, scenario, manifest)
            )
            result = replay_incident(path)
        resolved = next(row for row in events if row["type"] == "incident_resolved")
        self.assertEqual(result["incident_id"], resolved["incident_id"])
        self.assertEqual(result["backend_status"], "resolved")
        self.assertEqual(result["responses"][-1]["event_id"], resolved["event_id"])

    def test_auth_validation_duplicate_submission_and_guardian_conflict(self):
        scenario, _, events = read_run(EXAMPLE)
        payload = sos_payload(events[0])
        with isolated_routes() as fixture:
            from model.database_models import Incident, UserRole

            with fixture.sessions.begin() as session:
                actors = seed_actors(session, scenario, {"guardian-a", "guardian-b"})
                outsider = create_user(session, "other", UserRole.USER).id
            reporter = fixture.headers(actors.reporter_id)
            unrelated = fixture.headers(outsider)
            first_guardian = fixture.headers(actors.guardians["guardian-a"][0])
            other_guardian = fixture.headers(actors.guardians["guardian-b"][0])
            client = fixture.client
            route = f"{fixture.prefix}/sos"
            self.assertEqual(client.post(route, json=payload).status_code, 401)
            self.assertEqual(
                client.post(
                    route, json=payload | {"lat": 91}, headers=reporter
                ).status_code,
                422,
            )
            self.assertEqual(
                client.post(
                    route, json=payload | {"type": "Unknown"}, headers=reporter
                ).status_code,
                422,
            )
            response = client.post(route, json=payload, headers=reporter)
            self.assertEqual(response.status_code, 200, response.text)
            created = response.json()
            repeated = client.post(route, json=payload, headers=reporter).json()
            self.assertTrue(repeated["duplicate"])
            self.assertEqual(repeated["database_id"], created["database_id"])
            self.assertEqual(repeated["incident_id"], created["incident_id"])
            self.assertEqual(
                client.post(route, json=payload, headers=unrelated).status_code, 409
            )
            status_path = f"{route}/{created['incident_id']}/status"
            self.assertEqual(
                client.get(status_path, headers=unrelated).status_code, 404
            )

            response_path = (
                f"{fixture.prefix}/guardians/respond/{created['database_id']}"
            )
            accept = {"response_type": "ACCEPTED"}
            self.assertEqual(
                client.post(response_path, data=accept, headers=unrelated).status_code,
                403,
            )
            self.assertEqual(
                client.post(
                    response_path, data=accept, headers=first_guardian
                ).status_code,
                200,
            )
            self.assertEqual(
                client.post(
                    response_path, data=accept, headers=other_guardian
                ).status_code,
                409,
            )
            self.assertEqual(
                client.post(
                    response_path,
                    data={"response_type": "ARRIVED"},
                    headers=other_guardian,
                ).status_code,
                403,
            )
            with fixture.sessions() as session:
                incident = session.query(Incident).one()
                self.assertEqual(incident.type.value, payload["type"])
                self.assertEqual(incident.sub_type, payload["sub_type"])

    def test_organization_member_can_read_alerts_but_cannot_change_status(self):
        scenario, _, events = read_run(EXAMPLE)
        scenario["guardians"][0]["memberships"][0]["can_respond"] = False
        with isolated_routes() as fixture:
            with fixture.sessions.begin() as session:
                actors = seed_actors(session, scenario, {"guardian-a", "guardian-b"})
            reporter, observer, member = (
                fixture.headers(actors.reporter_id),
                fixture.headers(actors.guardians["guardian-a"][0]),
                fixture.headers(actors.guardians["guardian-b"][0]),
            )
            created = fixture.client.post(
                f"{fixture.prefix}/sos", json=sos_payload(events[0]), headers=reporter
            ).json()
            path = f"{fixture.prefix}/organizations"
            allowed = fixture.client.get(f"{path}/mine/incidents", headers=member)
            self.assertEqual(allowed.status_code, 200, allowed.text)
            self.assertEqual(
                [item["id"] for item in allowed.json()["incidents"]],
                [created["database_id"]],
            )
            self.assertEqual(
                fixture.client.get(
                    f"{path}/mine/incidents", headers=observer
                ).status_code,
                403,
            )
            attempted = fixture.client.post(
                f"{path}/incidents/{created['database_id']}/status",
                data={"status": "resolved"},
                headers=member,
            )
            self.assertEqual(attempted.status_code, 403)
            safe = fixture.client.post(
                f"{fixture.prefix}/sos/{created['incident_id']}/safe", headers=reporter
            )
            self.assertEqual(safe.json()["status"], "resolved", safe.text)

    def test_runner_owns_database_and_rejects_target_options(self):
        with TemporaryDirectory() as temporary:
            sentinel = Path(temporary) / "existing.sqlite"
            sentinel.write_bytes(b"do not touch")
            with patch.dict(
                os.environ, {"DATABASE_URL": f"sqlite:///{sentinel.as_posix()}"}
            ):
                self.assertEqual(replay_incident(EXAMPLE)["backend_status"], "resolved")
            self.assertEqual(sentinel.read_bytes(), b"do not touch")
            with (
                patch(
                    "sys.argv",
                    ["replay", str(EXAMPLE), "--database-url", str(sentinel)],
                ),
                patch("sys.stderr"),
                self.assertRaises(SystemExit) as error,
            ):
                main()
            self.assertEqual(error.exception.code, 2)

    def test_route_errors_include_the_simulated_event_and_backend_status(self):
        with (
            patch(
                "simulation.integration.replay.sos_payload",
                side_effect=lambda event: sos_payload(event) | {"lat": 91},
            ),
            self.assertRaisesRegex(ReplayError, r"Event .* POST /api/sos: HTTP 422"),
        ):
            _replay_in_process(EXAMPLE, "incident-a")

    def test_python_replay_does_not_enter_the_harness_in_the_caller_process(self):
        with patch(
            "simulation.integration.replay.isolated_routes",
            side_effect=AssertionError("must run in the replay process"),
        ):
            result = replay_incident(EXAMPLE, "incident-a")
        self.assertEqual(result["backend_status"], "resolved")
