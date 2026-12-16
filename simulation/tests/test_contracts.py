import importlib.util
import unittest
from copy import deepcopy
from pathlib import Path

from simulation.contracts.common import ContractError, parse_json, read_json
from simulation.contracts.events import (
    event_json_schema,
    make_event,
    read_run,
    serialize_events,
    validate_event,
    validate_events,
)
from simulation.contracts.manifest import validate_manifest
from simulation.contracts.scenario import report_payload, validate_scenario
from simulation.integration.bachao import sos_payload
from simulation.integration.engine import run_scenario

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = ROOT / "scenarios" / "example"


class ContractTests(unittest.TestCase):
    def setUp(self):
        self.scenario, self.manifest, self.events = read_run(FIXTURE / "manifest.json")

    def assert_invalid_scenario(self, edit, message):
        scenario = deepcopy(self.scenario)
        edit(scenario)
        with self.assertRaisesRegex(ContractError, message):
            validate_scenario(scenario)

    def event(self, kind):
        return next(event for event in self.events if event["type"] == kind)

    def validate_trace(self):
        return validate_events(self.events, self.scenario, self.manifest)

    def test_fixture_has_decline_takeover_release_and_both_horizon_outcomes(self):
        self.assertEqual(len(self.events), 19)
        for kind, at, incident, guardian in (
            ("guardian_declined", 0, "incident-a", "guardian-a"),
            ("guardian_accepted", 0, "incident-a", "guardian-b"),
            ("guardian_arrived", 3, "incident-a", "guardian-b"),
            ("incident_resolved", 5, "incident-a", "guardian-b"),
            ("responder_released", 5, "incident-a", "guardian-b"),
        ):
            event = self.event(kind)
            self.assertEqual(
                (event["time_s"], event["incident_id"], event["guardian_id"]),
                (at, incident, guardian),
            )
        self.assertEqual(self.events[-2]["incident_id"], "incident-c")
        self.assertEqual(self.events[-2]["type"], "pending_at_horizon")
        self.assertEqual(self.events[-1]["incident_id"], "incident-b")
        self.assertEqual(self.events[-1]["payload"], {"stage": "servicing"})

    def test_json_lines_round_trip_and_canonical_output(self):
        canonical = serialize_events(self.events, self.scenario, self.manifest)
        self.assertEqual(canonical, (FIXTURE / "events.jsonl").read_bytes())
        reordered = [dict(reversed(tuple(event.items()))) for event in self.events]
        self.assertEqual(
            serialize_events(reordered, self.scenario, self.manifest), canonical
        )
        self.assertEqual(
            [
                parse_json(line, "example")
                for line in canonical.decode().split("\n")[:-1]
            ],
            self.events,
        )

    def test_duplicate_keys_and_non_finite_json_literals_are_rejected(self):
        for raw in ('{"x":1,"x":2}', '{"x":NaN}', '{"x":Infinity}'):
            with self.subTest(raw=raw), self.assertRaises(ContractError):
                parse_json(raw, "example")

    def test_invalid_and_duplicate_ids(self):
        self.assert_invalid_scenario(
            lambda case: case.update(scenario_id="bad id"), "identifier"
        )
        for collection in ("citizens", "guardians", "organizations", "reports"):
            with self.subTest(collection=collection):
                self.assert_invalid_scenario(
                    lambda case, name=collection: case[name].insert(
                        0, case[name][0].copy()
                    ),
                    "duplicate",
                )

    def test_scenario_coordinates_times_required_fields_and_categories(self):
        cases = (
            (
                lambda case: case["reports"][0]["location"].update(latitude=91),
                "latitude",
            ),
            (
                lambda case: case["guardians"][0]["location"].update(
                    longitude=float("nan")
                ),
                "longitude",
            ),
            (lambda case: case["reports"][0].update(category="Unknown"), "category"),
            (lambda case: case["reports"][0].update(time_s=-1), "time_s"),
            (lambda case: case["reports"].reverse(), "chronological"),
            (lambda case: case["reports"][0].pop("reporter_id"), "missing reporter_id"),
            (lambda case: case.update(schema_version=True), "schema version"),
            (lambda case: case.update(time_unit="minutes"), "seconds"),
        )
        for edit, message in cases:
            with self.subTest(message=message):
                self.assert_invalid_scenario(edit, message)

    def test_scenario_reference_integrity_and_duty_schedule(self):
        self.assert_invalid_scenario(
            lambda case: case["reports"][0].update(reporter_id="missing"), "unknown ID"
        )
        self.assert_invalid_scenario(
            lambda case: case["guardians"][0]["memberships"][0].update(
                organization_id="missing"
            ),
            "unknown ID",
        )
        change = {"time_s": 2, "guardian_id": "guardian-b", "available": False}
        self.assert_invalid_scenario(
            lambda case: case.update(availability_changes=[change, change]), "duplicate"
        )
        self.assert_invalid_scenario(
            lambda case: case.update(
                availability_changes=[change, {**change, "time_s": 1}]
            ),
            "chronological",
        )
        self.assert_invalid_scenario(
            lambda case: case.update(
                availability_changes=[{**change, "guardian_id": "missing"}]
            ),
            "unknown ID",
        )

    def test_manifest_versions_assumptions_paths_and_provenance(self):
        cases = (
            ({"event_schema_version": 2}, "schema version"),
            ({"scenario_id": "another"}, "scenario_id"),
            ({"seed": 0}, "seed"),
            ({"horizon_s": 2}, "horizon_s"),
            ({"timing": {"speed_m_per_s": 10, "service_seconds": 1}}, "timing"),
            ({"outputs": {"events": "../events.jsonl"}}, "relative"),
            (
                {"provenance": {"synthetic": False, "description": "Example"}},
                "synthetic",
            ),
            ({"policy": {"id": "test", "settings": {"invalid": float("inf")}}}, "JSON"),
        )
        for overrides, message in cases:
            with (
                self.subTest(message=message),
                self.assertRaisesRegex(ContractError, message),
            ):
                validate_manifest(self.manifest | overrides, self.scenario)

    def test_event_shape_rejects_unknown_types_and_missing_per_event_fields(self):
        base = self.event("responder_recommended")
        for changed, message in (
            (base | {"type": "active"}, "unsupported"),
            (base | {"payload": {}}, "distance_m"),
            (base | {"time_s": True}, "finite number"),
            (base | {"time_s": float("inf")}, "finite number"),
            (base | {"time_s": -1}, "finite number"),
            (base | {"event_id": "duplicate"}, "event_id"),
            (
                {key: value for key, value in base.items() if key != "guardian_id"},
                "guardian_id",
            ),
        ):
            with (
                self.subTest(message=message),
                self.assertRaisesRegex(ContractError, message),
            ):
                validate_event(changed)
        self.assertEqual(validate_event(base | {"time_s": 0.125})["time_s"], 0.125)

    def test_event_references_and_horizon_stage(self):
        for kind, field, bad in (
            ("report_created", "incident_id", "missing"),
            ("guardian_accepted", "guardian_id", "missing"),
            ("responder_recommended", "organization_id", "missing"),
        ):
            with self.subTest(field=field):
                event = self.event(kind)
                previous = event[field]
                event[field] = bad
                with self.assertRaisesRegex(ContractError, "unknown ID"):
                    self.validate_trace()
                event[field] = previous
        self.event("unfinished_at_horizon")["payload"]["stage"] = "travelling"
        with self.assertRaisesRegex(ContractError, "unfinished response"):
            self.validate_trace()

    def test_membership_and_organization_capacity_checked_in_event_stream(self):
        self.scenario["guardians"][0]["memberships"][0]["can_respond"] = False
        with self.assertRaisesRegex(ContractError, "ineligible organization"):
            self.validate_trace()
        self.scenario["guardians"][0]["memberships"][0]["can_respond"] = True
        self.scenario["organizations"][0]["capacity"] = 0
        with self.assertRaisesRegex(ContractError, "ineligible organization"):
            self.validate_trace()

    def test_event_sequence_and_chronological_order(self):
        self.events[0], self.events[1] = self.events[1], self.events[0]
        with self.assertRaisesRegex(ContractError, "contiguous sequence"):
            self.validate_trace()
        self.events[0], self.events[1] = self.events[1], self.events[0]
        self.event("guardian_declined")["time_s"] = 1
        with self.assertRaisesRegex(ContractError, "chronological"):
            self.validate_trace()

    def test_horizon_requires_each_report_to_be_accounted_for(self):
        event = self.event("unfinished_at_horizon")
        event["time_s"] = 5
        with self.assertRaisesRegex(ContractError, "at the horizon|chronological"):
            self.validate_trace()
        self.events.pop()
        with self.assertRaisesRegex(ContractError, "horizon accounting"):
            self.validate_trace()
        self.scenario["reports"].append(
            self.scenario["reports"][-1] | {"id": "future", "time_s": 7}
        )
        self.events.append(event | {"time_s": 6})
        self.validate_trace()

    def test_report_arriving_exactly_at_the_horizon_is_accounted_for(self):
        report = self.scenario["reports"][0] | {"time_s": self.manifest["horizon_s"]}
        self.scenario["reports"] = [report]
        run = self.manifest["run_id"]
        time = self.manifest["horizon_s"]
        self.events = [
            make_event(
                run, 1, time, "report_created", report["id"], report_payload(report)
            ),
            make_event(run, 2, time, "pending_at_horizon", report["id"], {}),
        ]
        self.validate_trace()

    def test_published_json_schema_matches_contract(self):
        self.assertEqual(
            read_json(ROOT / "contracts" / "event-v1.schema.json"), event_json_schema()
        )

    @unittest.skipUnless(
        importlib.util.find_spec("jsonschema"),
        "optional JSON Schema validator unavailable",
    )
    def test_published_json_schema_validates_fixture_records(self):
        from jsonschema import Draft202012Validator

        schema = event_json_schema()
        Draft202012Validator.check_schema(schema)
        validator = Draft202012Validator(schema)
        for event in self.events:
            validator.validate(event)
        self.assertFalse(
            validator.is_valid(
                self.event("report_created") | {"guardian_id": "guardian-a"}
            )
        )
        self.assertFalse(
            validator.is_valid(self.event("responder_recommended") | {"payload": {}})
        )

    def test_sos_reference_is_stable_and_scoped_to_the_run(self):
        event = self.event("report_created")
        first = sos_payload(event)
        self.assertEqual(first, sos_payload(event))
        other = event | {"run_id": "another", "event_id": "another:1"}
        self.assertNotEqual(first["request_id"], sos_payload(other)["request_id"])
        self.assertNotEqual(first["request_id"], event["incident_id"])

    @unittest.skipUnless(
        importlib.util.find_spec("simulation.runner"), "#142 engine not installed"
    )
    def test_release_fixture_is_reproduced_by_the_issue_142_engine(self):
        first = run_scenario(self.scenario, self.manifest)
        second = run_scenario(self.scenario, self.manifest)
        self.assertEqual(first, second)
        self.assertEqual(
            serialize_events(first, self.scenario, self.manifest),
            (FIXTURE / "events.jsonl").read_bytes(),
        )
