import subprocess
import sys
import unittest
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory

from simulation.contracts.common import ContractError, read_json
from simulation.contracts.manifest import validate_manifest
from simulation.contracts.scenario import validate_scenario
from simulation.scenarios.generate import SUBTYPES, generate_scenario, preset


class GeneratorTests(unittest.TestCase):
    def generate(self, name="normal", *, config=None, seed=141):
        if config is None:
            config = preset(name)
        return generate_scenario(config, seed=seed, code_version="test-revision")

    def test_repeatable_versioned_inputs_and_manifest(self):
        config = preset("normal")
        original = deepcopy(config)
        first = self.generate(config=config)
        self.assertEqual(first, self.generate(config=config))
        self.assertNotEqual(first, self.generate(config=config, seed=142))
        self.assertEqual(config, original)
        scenario, manifest = first
        self.assertEqual(manifest["seed"], 141)
        self.assertEqual(manifest["code_version"], "test-revision")
        self.assertTrue(manifest["provenance"]["synthetic"])
        self.assertIn("generation.json", manifest["provenance"]["description"])
        self.assertEqual(validate_scenario(scenario), scenario)
        self.assertEqual(validate_manifest(manifest, scenario), manifest)

    def test_generated_coordinates_chronology_categories_and_actor_references(self):
        config = preset("normal")
        scenario, _ = self.generate(config=config)
        self.assertGreater(len(scenario["reports"]), 1)
        citizens = {row["id"] for row in scenario["citizens"]}
        organizations = {row["id"]: row for row in scenario["organizations"]}
        zones = {row["id"]: row for row in config["zones"]}
        last = 0
        for report in scenario["reports"]:
            self.assertLessEqual(last, report["time_s"])
            last = report["time_s"]
            self.assertLessEqual(last, scenario["horizon_s"])
            self.assertIn(report["reporter_id"], citizens)
            self.assertIn(report["subtype"], SUBTYPES[report["category"]])
            self.assertIn("location_accuracy_m", report)
            self.assertIn("location_age_s", report)
            zone = zones[report["zone"]]
            for axis in ("latitude", "longitude"):
                self.assertLessEqual(
                    abs(report["location"][axis] - zone[axis]),
                    zone["spread_deg"] + 0.000001,
                )
        for guardian in scenario["guardians"]:
            self.assertIn(guardian["citizen_id"], citizens)
            (member,) = guardian["memberships"]
            self.assertTrue(member["active"] and member["can_respond"])
            self.assertLessEqual(
                set(guardian["categories"]),
                set(organizations[member["organization_id"]]["categories"]),
            )

    def test_synthetic_records_contain_only_generated_identity_fields(self):
        scenario, _ = self.generate()
        for actor in scenario["citizens"]:
            self.assertEqual(set(actor), {"id"})
            self.assertRegex(actor["id"], r"^(citizen|responder)-[0-9]+-[0-9]+$")
        for guardian in scenario["guardians"]:
            self.assertRegex(guardian["id"], r"^guardian-[0-9]+-[0-9]+$")
        for report in scenario["reports"]:
            self.assertEqual(
                set(report),
                {
                    "id",
                    "time_s",
                    "reporter_id",
                    "category",
                    "subtype",
                    "location",
                    "zone",
                    "location_accuracy_m",
                    "location_age_s",
                },
            )

    def test_surge_adds_reports_in_one_zone_and_window_and_preserves_baseline(self):
        normal, _ = self.generate()
        surge, _ = self.generate("surge")
        observed = [
            row for row in surge["reports"] if row["id"].startswith("report-surge-")
        ]
        self.assertTrue(observed)
        self.assertEqual(
            normal["reports"], [row for row in surge["reports"] if row not in observed]
        )
        self.assertTrue(
            all(
                row["zone"] == "east" and 900 <= row["time_s"] <= 1800
                for row in observed
            )
        )
        for field in ("citizens", "guardians", "organizations", "availability_changes"):
            self.assertEqual(normal[field], surge[field])

    def test_shortage_reduces_on_duty_guardians_with_unchanged_demand(self):
        normal, _ = self.generate()
        shortage, _ = self.generate("shortage")
        self.assertEqual(normal["reports"], shortage["reports"])
        self.assertEqual(normal["guardians"], shortage["guardians"])
        changes = shortage["availability_changes"]
        self.assertEqual([row["time_s"] for row in changes], [900, 900, 2700, 2700])
        self.assertEqual(
            [row["available"] for row in changes], [False, False, True, True]
        )
        self.assertEqual(
            [row["guardian_id"] for row in changes[:2]],
            [row["guardian_id"] for row in changes[2:]],
        )

    def test_overlapping_and_adjacent_windows_apply_as_one_absence(self):
        config = preset("normal")
        config["off_duty_windows"] = [
            {"zone": "east", "start_s": start, "end_s": end, "guardian_count": 1}
            for start, end in ((10, 30), (0, 20), (30, 40))
        ]
        scenario, _ = self.generate(config=config)
        initial_off = [
            row["id"] for row in scenario["guardians"] if not row["available"]
        ]
        self.assertEqual(len(initial_off), 1)
        self.assertEqual(
            scenario["availability_changes"],
            [{"guardian_id": initial_off[0], "time_s": 40, "available": True}],
        )

    def test_configurable_category_and_zone_weights_and_zero_arrival_rate(self):
        config = preset("normal")
        config["category_weights"] = {"Fire": 1}
        config["zones"][0]["weight"] = 0
        scenario, _ = self.generate(config=config)
        self.assertTrue(scenario["reports"])
        self.assertEqual({row["category"] for row in scenario["reports"]}, {"Fire"})
        self.assertEqual({row["zone"] for row in scenario["reports"]}, {"east"})
        config["arrival_rate_per_hour"] = 0
        self.assertEqual(self.generate(config=config)[0]["reports"], [])

    def test_invalid_configuration_is_rejected_before_generation(self):
        for edit, message in (
            (
                lambda config: config.update(category_weights={"unknown": 1}),
                "unknown fields",
            ),
            (
                lambda config: config.update(category_weights={"Fire": 0}),
                "positive weight",
            ),
            (lambda config: config.update(arrival_rate_per_hour=-1), "finite number"),
            (lambda config: config["zones"][0].update(latitude=90), "zone bounds"),
            (lambda config: config["surge"].update(zone="missing"), "unknown ID"),
            (lambda config: config["surge"].update(end_s=900), "start_s < end_s"),
        ):
            config = preset("surge")
            edit(config)
            with (
                self.subTest(message=message),
                self.assertRaisesRegex(ContractError, message),
            ):
                self.generate(config=config)

    def test_cli_writes_reproducible_bundles_and_preserves_existing_directory(self):
        command = [
            sys.executable,
            "-B",
            "-m",
            "simulation.scenarios.generate",
            "--seed",
            "141",
            "--code-version",
            "test-revision",
        ]
        with TemporaryDirectory() as temporary:
            first, second = Path(temporary) / "first", Path(temporary) / "second"
            initial = command + ["--preset", "surge", "--output", str(first)]
            subprocess.run(initial, check=True, capture_output=True)
            subprocess.run(
                command
                + ["--config", str(first / "generation.json"), "--output", str(second)],
                check=True,
                capture_output=True,
            )
            files = {"generation.json", "scenario.json", "manifest.json"}
            self.assertEqual({file.name for file in first.iterdir()}, files)
            for filename in files:
                self.assertEqual(
                    (first / filename).read_bytes(), (second / filename).read_bytes()
                )
            self.assertNotEqual(
                subprocess.run(initial, check=False, capture_output=True).returncode, 0
            )
            validate_manifest(
                read_json(first / "manifest.json"), read_json(first / "scenario.json")
            )
