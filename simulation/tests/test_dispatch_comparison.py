import importlib.util
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace

from simulation.contracts.common import ContractError, read_json
from simulation.contracts.events import read_run
from simulation.experiments.compare import (
    BASELINE,
    COORDINATED,
    SeverityWaitPolicy,
    capacity_conflict,
    run_pair,
    severity_tier,
)
from simulation.integration.engine import run_scenario
from simulation.scenarios.generate import preset


class SeverityWaitTests(unittest.TestCase):
    def test_urgency_has_bounded_overtaking_and_stable_ties(self):
        old = SimpleNamespace(incident_id="old", reported_at=0, subtype=None)
        later = SimpleNamespace(
            incident_id="later", reported_at=250, subtype="medical.cardiac_arrest"
        )
        same_later = SimpleNamespace(
            incident_id="a", reported_at=250, subtype="medical.cardiac_arrest"
        )
        urgent = SimpleNamespace(
            incident_id="urgent", reported_at=200, subtype="medical.cardiac_arrest"
        )
        ranking = SeverityWaitPolicy().order_pending((later, old, urgent, same_later))
        self.assertEqual(
            [row.incident_id for row in ranking], ["urgent", "old", "a", "later"]
        )

    def test_zero_credit_matches_fifo_and_unknown_subtypes_are_unspecified(self):
        a = SimpleNamespace(incident_id="a", reported_at=0, subtype=None)
        b = SimpleNamespace(
            incident_id="b", reported_at=0, subtype="medical.cardiac_arrest"
        )
        self.assertEqual(SeverityWaitPolicy(0).order_pending((b, a)), [a, b])
        self.assertEqual(severity_tier("unknown.subtype"), "unspecified")
        for value in (-1, float("inf"), 1e308):
            with self.subTest(value=value), self.assertRaises(ContractError):
                SeverityWaitPolicy(value)


@unittest.skipUnless(
    importlib.util.find_spec("simulation.runner"), "requires the #142 engine"
)
class PairedRunTests(unittest.TestCase):
    def test_paired_runs_write_matched_inputs_and_reuse_exporter_denominators(self):
        with TemporaryDirectory() as temporary:
            output = Path(temporary) / "seed-141"
            config = preset("surge")
            result = run_pair(config, 141, "verification", SeverityWaitPolicy(), output)
            first, base_manifest, _ = read_run(output / BASELINE / "manifest.json")
            second, other_manifest, _ = read_run(output / COORDINATED / "manifest.json")
            self.assertEqual(first, second)
            self.assertEqual(base_manifest["seed"], other_manifest["seed"])
            self.assertNotEqual(base_manifest["run_id"], other_manifest["run_id"])
            self.assertEqual(
                other_manifest["policy"]["settings"], {"seconds_per_tier": 60}
            )
            self.assertEqual(read_json(output / "comparison.json"), result)
            for summary in result["policies"].values():
                incidents = summary["incidents"]
                self.assertEqual(incidents["reported"], len(first["reports"]))
                self.assertEqual(
                    incidents["resolved"] + incidents["unresolved"],
                    incidents["reported"],
                )
                self.assertEqual(
                    summary["report_to_arrival"]["eligible"], incidents["reported"]
                )
                self.assertEqual(
                    sum(
                        row["incident_count"]
                        for row in summary["waiting_by_priority_zone"]
                    ),
                    incidents["reported"],
                )
                self.assertTrue(summary["guardian_workload"]["available"])
                self.assertTrue(
                    all(
                        row["priority"] != "unspecified"
                        for row in summary["waiting_by_priority_zone"]
                    )
                )

    def test_trace_shows_first_guardian_claiming_opposite_pending_reports(self):
        fixture = (
            Path(__file__).resolve().parents[1] / "scenarios/example/manifest.json"
        )
        scenario, manifest, _ = read_run(fixture)
        scenario["reports"][0]["subtype"] = "medical.chest_pain"
        scenario["reports"][1]["subtype"] = "medical.cardiac_arrest"
        fifo = run_scenario(scenario, manifest)
        policy = SeverityWaitPolicy()
        other_manifest = manifest | {
            "run_id": "example-severity",
            "policy": {"id": COORDINATED, "settings": {}},
        }
        coordinated = run_scenario(scenario, other_manifest, policy=policy)
        conflict = capacity_conflict(scenario, fifo, coordinated)
        self.assertEqual(conflict["time_s"], 0)
        self.assertEqual(conflict["guardian_id"], "guardian-b")
        self.assertEqual(conflict["fifo_selected"], "incident-a")
        self.assertEqual(conflict["coordinated_selected"], "incident-b")
        self.assertEqual(
            [
                (row["fifo_accept_s"], row["coordinated_accept_s"])
                for row in conflict["reports"]
            ],
            [(0, 5), (5, 0)],
        )
        self.assertIsNone(capacity_conflict(scenario, fifo, fifo))
