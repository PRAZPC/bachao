import copy
import contextlib
import csv
import io
import json
import subprocess
import sys
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from xml.etree import ElementTree

from services.simulation_export import (
    MAX_GRID_AXIS,
    MAX_GRID_CELLS,
    _validate_grid_shape,
    compare_runs,
    export_run,
    replay_records_to_log,
    shared_run_to_log,
    summarize,
)
from export_simulation import main


FIXTURE = Path(__file__).parent / "fixtures" / "simulation_event_log.json"


def load_fixture():
    return json.loads(FIXTURE.read_text(encoding="utf-8"))


def write_shared_run(directory, scenario, *, run_id="horizon-grid-run", policy_id="fifo-nearest"):
    from simulation.contracts.events import make_event
    from simulation.contracts.scenario import report_payload

    directory.mkdir(parents=True, exist_ok=True)
    repo_root = Path(__file__).resolve().parents[2]
    base_manifest = json.loads((repo_root / "simulation" / "scenarios" / "example" / "manifest.json").read_text(encoding="utf-8"))
    base_manifest.update({"run_id": run_id, "scenario_id": scenario["scenario_id"],
        "seed": scenario["seed"], "horizon_s": scenario["horizon_s"],
        "time_unit": scenario["time_unit"], "timing": scenario["timing"],
        "policy": {"id": policy_id, "settings": {}}})
    (directory / "scenario.json").write_text(json.dumps(scenario), encoding="utf-8")
    (directory / "manifest.json").write_text(json.dumps(base_manifest), encoding="utf-8")
    sequence = 0
    records = []
    included = [report for report in scenario["reports"] if report["time_s"] <= scenario["horizon_s"]]
    for report in included:
        sequence += 1
        records.append(make_event(run_id, sequence, report["time_s"], "report_created", report["id"], report_payload(report)))
        sequence += 1
        records.append(make_event(run_id, sequence, report["time_s"], "no_eligible_guardian", report["id"], {}))
    for report in included:
        sequence += 1
        records.append(make_event(run_id, sequence, scenario["horizon_s"], "pending_at_horizon", report["id"], {}))
    (directory / "events.jsonl").write_text("".join(json.dumps(row) + "\n" for row in records), encoding="utf-8")
    return directory / "manifest.json"


class SimulationExportTests(unittest.TestCase):
    def test_grid_shape_limits(self):
        rows = 100
        columns = MAX_GRID_CELLS // rows
        _validate_grid_shape([rows, columns - 1])
        _validate_grid_shape([rows, columns])
        with self.assertRaisesRegex(ValueError, r"100 × 101 \(10100 cells\).*10000"):
            _validate_grid_shape([rows, columns + 1])
        _validate_grid_shape([1, MAX_GRID_AXIS])
        for shape in ([1, MAX_GRID_AXIS + 1], [MAX_GRID_AXIS + 1, 1]):
            with self.subTest(shape=shape), self.assertRaisesRegex(ValueError, "cells per axis"):
                _validate_grid_shape(shape)
        for shape in ([False, 2], [1, True], [1, 0], [-1, 4], [1.5, 4], [1]):
            with self.subTest(shape=shape), self.assertRaisesRegex(ValueError, "positive integer"):
                _validate_grid_shape(shape)

    def test_oversized_standalone_grid_is_rejected_before_summary_work(self):
        log = load_fixture()
        log["spatial"]["shape"] = [101, 100]
        with patch("services.simulation_export.validate_log") as validate_log:
            with self.assertRaisesRegex(ValueError, "maximum cell count"):
                summarize(log)
            validate_log.assert_not_called()

    def test_wide_shared_grid_is_rejected_by_adapter_and_accepts_explicit_coarser_resolution(self):
        fixture = FIXTURE.with_name("simulation_horizon_scenario.json")
        scenario = json.loads(fixture.read_text(encoding="utf-8"))
        scenario["reports"][0]["location"] = {"latitude": -35, "longitude": -60}
        scenario["reports"][1]["location"] = {"latitude": 45, "longitude": 105}
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            manifest = write_shared_run(root / "wide", scenario)
            with self.assertRaisesRegex(ValueError, "maximum cell count"):
                shared_run_to_log(manifest)
            output = root / "coarse"
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(main([str(manifest), str(output), "--bin-degrees", "5"]), 0)
            summary = json.loads((output / "summary.json").read_text(encoding="utf-8"))
            self.assertEqual(summary["configuration"]["bin_degrees"], 5)
            self.assertEqual(summary["configuration"]["spatial_origin"], [-35, -60])
            self.assertEqual(summary["configuration"]["spatial_shape"], [17, 34])
            self.assertEqual(sum(cell["incident_count"] for cell in summary["hotspots"]), 2)
            self.assertEqual(summary["incidents"]["reported"], 2)

    def test_shared_grid_is_rederived_for_a_single_run_resolution_override(self):
        fixture = FIXTURE.with_name("simulation_horizon_scenario.json")
        scenario = json.loads(fixture.read_text(encoding="utf-8"))
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            manifest = write_shared_run(root / "shared", scenario)
            log = shared_run_to_log(manifest)
            expected = summarize(shared_run_to_log(manifest, bin_degrees=.02))
            summary = export_run(log, root / "report", bin_degrees=.02)
            self.assertEqual(summary, expected)
            metadata = json.loads((root / "report" / "metadata.json").read_text(encoding="utf-8"))
            self.assertEqual(metadata["spatial"]["origin"], expected["configuration"]["spatial_origin"])
            self.assertEqual(metadata["spatial"]["shape"], expected["configuration"]["spatial_shape"])
            self.assertEqual(sum(cell["incident_count"] for cell in summary["hotspots"]), 2)
            log["spatial"]["origin"] = [float("inf"), 0]
            with self.assertRaisesRegex(ValueError, "spatial origin"):
                summarize(log, bin_degrees=.02)

    def test_unsuitable_resolution_and_nonfinite_bounds_raise_value_error(self):
        manifest = FIXTURE.parents[2].parent / "simulation" / "scenarios" / "example" / "manifest.json"
        log = load_fixture()
        for value in (0, -1, float("nan"), float("inf"), True, 5e-324, 10**400):
            with self.subTest(value=value):
                with self.assertRaisesRegex(ValueError, "bin_degrees"):
                    summarize(log, bin_degrees=value)
                with self.assertRaisesRegex(ValueError, "bin_degrees"):
                    summarize({**log, "analysis": {"bin_degrees": value}})
                with self.assertRaisesRegex(ValueError, "bin_degrees"):
                    shared_run_to_log(manifest, bin_degrees=value)
        with self.assertRaisesRegex(ValueError, "non-finite bounds"):
            summarize(log, bin_degrees=1e308)
        for invalid_origin in (float("nan"), float("inf"), 10**400):
            with self.subTest(origin=invalid_origin), self.assertRaisesRegex(ValueError, "spatial origin"):
                summarize({**log, "spatial": {"origin": [invalid_origin, 0]}})

    def test_oversized_grid_cli_fails_without_creating_output(self):
        log = load_fixture()
        log["spatial"]["shape"] = [101, 100]
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source = root / "oversized.json"
            output = root / "export"
            source.write_text(json.dumps(log), encoding="utf-8")
            result = subprocess.run(
                [sys.executable, str(FIXTURE.parents[2] / "export_simulation.py"), str(source), str(output)],
                capture_output=True, text=True, timeout=30,
            )
            self.assertEqual(result.returncode, 2)
            self.assertTrue(result.stderr.startswith("Export failed:"))
            self.assertIn("maximum cell count", result.stderr)
            self.assertNotIn("Traceback", result.stderr)
            self.assertEqual(result.stdout, "")
            self.assertFalse(output.exists())

    def test_paired_grid_validation_precedes_either_summary_and_cli_writes(self):
        first = load_fixture()
        second = copy.deepcopy(first)
        second["metadata"]["policy_id"] = "coordinated"
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            for oversized_index in (0, 1):
                with self.subTest(oversized_input=oversized_index):
                    logs = copy.deepcopy([first, second])
                    logs[oversized_index]["spatial"]["shape"] = [101, 100]
                    with patch("services.simulation_export.summarize") as summarize_run:
                        with self.assertRaisesRegex(ValueError, "maximum cell count"):
                            compare_runs(*logs)
                        summarize_run.assert_not_called()
                    first_file, second_file = root / "first.json", root / "second.json"
                    first_file.write_text(json.dumps(logs[0]), encoding="utf-8")
                    second_file.write_text(json.dumps(logs[1]), encoding="utf-8")
                    output = root / "paired"
                    stderr = io.StringIO()
                    with contextlib.redirect_stderr(stderr):
                        status = main([str(first_file), str(output), "--compare", str(second_file)])
                    self.assertEqual(status, 2)
                    self.assertIn("Export failed:", stderr.getvalue())
                    self.assertIn("maximum cell count", stderr.getvalue())
                    self.assertFalse(output.exists())

    def test_lifecycle_spatial_wait_and_queue_metrics(self):
        report = summarize(load_fixture(), bin_degrees=.01, bucket_minutes=60)
        self.assertEqual(report["incidents"], {"reported": 4, "accepted": 3, "assigned":0, "arrived": 2, "resolved": 1, "unresolved": 3,
            "statuses": {"resolved": 1, "accepted_not_arrived": 1, "arrived_unresolved": 1, "waiting_for_acceptance": 1},
            "accepted_not_arrived": 1, "assigned_not_arrived":0, "arrived_not_resolved": 1, "waiting_for_acceptance": 1})
        self.assertEqual(report["report_to_accept"]["count"], 3)
        self.assertEqual(report["report_to_accept"]["mean_seconds"], 1400)
        self.assertEqual(report["report_to_accept"]["median_seconds"], 1800)
        self.assertEqual(report["report_to_accept"]["without_acceptance"], 1)
        self.assertEqual(report["report_to_arrival"]["count"], 2)
        self.assertEqual(report["report_to_arrival"]["mean_seconds"], 2250)
        self.assertEqual(report["report_to_arrival"]["without_arrival"], 2)
        self.assertEqual(sum(x["incident_count"] for x in report["hotspots"]), 4)
        self.assertEqual(len(report["hotspots"]), 9)
        self.assertEqual([x["incident_count"] for x in report["hotspots"]], [2,0,0,0,2,0,0,0,0])
        self.assertEqual([x["queue_length"] for x in report["trends"]], [0,0,1,1])
        by_key = {(x["priority"],x["zone"]):x for x in report["waiting_by_priority_zone"]}
        self.assertEqual(by_key[("high","north")]["completed_wait_mean_seconds"],600)
        self.assertEqual(by_key[("high","south")]["still_waiting"],1)
        g1=next(g for g in report["guardian_workload"]["guardians"] if g["guardian_id"]=="g1")
        self.assertEqual(g1["accepted_assignments"],2)
        self.assertEqual(g1["completed_assignments"],1)
        self.assertEqual(g1["outstanding_assignments"],1)
        self.assertEqual(g1["completed_assignment_duration"]["mean_seconds"],3000)
        self.assertEqual(g1["peak_concurrent_assignments"],1)
        self.assertTrue(report["responder_capacity"]["available"])
        self.assertEqual(report["responder_capacity"]["total_responders"],2)
        self.assertEqual(report["responder_capacity"]["availability_timeline"][0]["available_responders"],1)
        self.assertEqual(report["responder_capacity"]["availability_timeline"][0]["busy_responders"],1)
        self.assertEqual(report["responder_capacity"]["availability_timeline"][0]["open_incident_demand"],1)
        self.assertEqual(report["responder_capacity"]["availability_timeline"][0]["demand_to_capacity_ratio"],1)

    def test_diagnostics_preserve_incomplete_and_duplicate_lifecycles(self):
        log=load_fixture()
        log["events"].append(copy.deepcopy(log["events"][1]))
        log["events"].append({"type":"arrived","incident_id":"i4","at":"2026-01-01T00:01:00Z"})
        log["events"].append({"type":"resolved","incident_id":"orphan","at":"2026-01-01T01:00:00Z"})
        report=summarize(log)
        kinds={x["kind"] for x in report["diagnostics"]}
        self.assertIn("duplicate_event",kinds)
        self.assertIn("invalid_timestamp_order",kinds)
        self.assertIn("unknown_incident_reference",kinds)
        self.assertIn("missing_lifecycle_event",kinds)
        self.assertEqual(report["incidents"]["reported"],4)
        self.assertEqual(report["report_to_arrival"]["without_arrival"],2)

    def test_empty_log_and_invalid_paired_comparison(self):
        log=load_fixture(); log["events"]=[]
        report=summarize(log)
        self.assertEqual(report["incidents"]["reported"],0)
        self.assertIsNone(report["report_to_accept"]["mean_seconds"])
        self.assertFalse(report["responder_capacity"]["available"])
        self.assertEqual(report["responder_capacity"]["total_responders"],2)
        self.assertIsNone(report["responder_capacity"]["availability_timeline"][0]["available_responders"])
        a=load_fixture(); b=copy.deepcopy(a); b["metadata"]["policy_id"]="coordinated"; b["metadata"]["policy_name"]="Coordinated"; b["metadata"]["seed"]+=1
        with self.assertRaisesRegex(ValueError,"matching seed"):
            compare_runs(a,b)

    def test_legacy_time_boundary_names_normalize_to_canonical_metadata(self):
        log=load_fixture()
        log["metadata"]["start"]=log["metadata"].pop("simulation_start")
        log["metadata"]["horizon"]=log["metadata"].pop("simulation_horizon")
        report=summarize(log)
        self.assertEqual(report["metadata"]["simulation_start"],"2026-01-01T00:00:00Z")
        self.assertEqual(report["metadata"]["simulation_horizon"],"2026-01-01T04:00:00Z")

    def test_missing_capacity_is_unknown_and_declared_zero_is_measured(self):
        log=load_fixture(); log.pop("responders")
        report=summarize(log)
        self.assertFalse(report["responder_capacity"]["available"])
        self.assertEqual(report["trends"][-1]["active_assignments"],2)
        self.assertIsNone(report["responder_capacity"]["total_responders"])
        self.assertTrue(any(d["kind"]=="responder_roster_unavailable" for d in report["diagnostics"]))
        zero=load_fixture(); zero["responders"]["ids"]=[]
        zero["events"]=[e for e in zero["events"] if e["type"]=="reported"]
        measured=summarize(zero)
        self.assertTrue(measured["responder_capacity"]["available"])
        self.assertEqual(measured["responder_capacity"]["total_responders"],0)
        self.assertEqual(measured["trends"][0]["available_responders"],0)
        self.assertIsNone(measured["trends"][0]["demand_to_capacity_ratio"])

    def test_unknown_and_conflicting_responder_events_are_diagnostic(self):
        log=load_fixture()
        log["events"].append({"type":"unavailable","guardian_id":"g1","at":"2026-01-01T00:00:00Z"})
        log["events"].append({"type":"available","guardian_id":"unknown","at":"2026-01-01T00:00:00Z"})
        diagnostics=summarize(log)["diagnostics"]
        kinds={item["kind"] for item in diagnostics}
        self.assertIn("inconsistent_availability_events",kinds)
        self.assertIn("unknown_responder_reference",kinds)

    def test_invalid_coordinates_are_diagnostic_not_export_crashes(self):
        log=load_fixture()
        log["events"][0]["latitude"]=float("nan")
        report=summarize(log)
        self.assertIn("invalid_location",{item["kind"] for item in report["diagnostics"]})
        self.assertEqual(sum(cell["incident_count"] for cell in report["hotspots"]),3)

    def test_paired_comparison_and_offline_exports(self):
        a=load_fixture(); b=copy.deepcopy(a); b["metadata"]["policy_id"]="coordinated"; b["metadata"]["policy_name"]="Coordinated"
        b["events"].append({"type":"accepted","incident_id":"i4","at":"2026-01-01T03:00:00Z","guardian_id":"g2"})
        comparison=compare_runs(a,b)
        self.assertTrue(comparison["paired"])
        self.assertEqual(comparison["differences_second_minus_first"]["incidents.reported"],0)
        self.assertEqual(comparison["differences_second_minus_first"]["incidents.accepted"],1)
        self.assertEqual(comparison["differences_second_minus_first"]["queue.peak_length"],-1)
        self.assertEqual(comparison["policies"]["coordinated"]["metadata"]["policy_name"],"Coordinated")
        hotspot=next(cell for cell in comparison["hotspot_differences"] if (cell["row"],cell["column"])==(1,1))
        self.assertEqual(hotspot["difference"],0)
        waiting=next(group for group in comparison["waiting_group_differences"] if (group["priority"],group["zone"])==("high","south"))
        self.assertEqual(waiting["still_waiting"],-1)
        self.assertEqual(comparison["responder_capacity_differences"][2]["active_assignments"],1)
        different_scenario=copy.deepcopy(b); different_scenario["metadata"]["scenario_id"]="other"
        with self.assertRaisesRegex(ValueError,"matching scenario_id"):
            compare_runs(a,different_scenario)
        wall_clock=copy.deepcopy(b); wall_clock["metadata"]["time_basis"]="wall_clock"
        with self.assertRaisesRegex(ValueError,"simulation-clock"):
            compare_runs(a,wall_clock)
        missing_window=copy.deepcopy(b); del missing_window["analysis"]
        with self.assertRaisesRegex(ValueError,"time-window configuration"):
            compare_runs(a,missing_window)
        missing_meta=copy.deepcopy(b); del missing_meta["metadata"]["seed"]
        with self.assertRaisesRegex(ValueError,"metadata is incomplete"):
            compare_runs(a,missing_meta)
        different_grid=copy.deepcopy(b); different_grid["spatial"]["shape"]=[4,3]
        with self.assertRaisesRegex(ValueError,"identical spatial"):
            compare_runs(a,different_grid)
        with self.assertRaisesRegex(ValueError,"matching simulation_horizon"):
            changed_horizon=copy.deepcopy(b); changed_horizon["metadata"]["simulation_horizon"]="2026-01-01T05:00:00Z"
            compare_runs(a,changed_horizon)
        equivalent_time=copy.deepcopy(b); equivalent_time["metadata"]["simulation_horizon"]="2026-01-01T04:00:00+00:00"
        self.assertTrue(compare_runs(a,equivalent_time)["paired"])
        with self.assertRaisesRegex(ValueError,"matching simulation_start"):
            changed_start=copy.deepcopy(b); changed_start["metadata"]["simulation_start"]="2026-01-01T00:15:00Z"
            compare_runs(a,changed_start)
        with tempfile.TemporaryDirectory() as temp:
            report=export_run(a,Path(temp)/"run")
            self.assertEqual(report["configuration"]["bucket_minutes"],60)
            self.assertTrue((Path(temp)/"run"/"hotspot_counts.csv").exists())
            self.assertTrue((Path(temp)/"run"/"responder_demand.svg").exists())
            self.assertIn("Count scale",(Path(temp)/"run"/"hotspot_heatmap.svg").read_text(encoding="utf-8"))
            self.assertIn("SYNTHETIC SIMULATION DATA",(Path(temp)/"run"/"incident_trends.svg").read_text(encoding="utf-8"))
            encoded=json.loads((Path(temp)/"run"/"summary.json").read_text(encoding="utf-8"))
            self.assertEqual(encoded["metadata"]["seed"],144)
            self.assertEqual(encoded["metadata"]["simulation_start"],"2026-01-01T00:00:00Z")
            manifest=json.loads((Path(temp)/"run"/"metadata.json").read_text(encoding="utf-8"))
            self.assertTrue(manifest["metadata_complete"])
            policy_file=Path(temp)/"coordinated.json"
            second=copy.deepcopy(b)
            policy_file.write_text(json.dumps(second),encoding="utf-8")
            paired=Path(temp)/"comparison"
            self.assertEqual(main([str(FIXTURE),str(paired),"--compare",str(policy_file)]),0)
            paired_metadata=json.loads((paired/"metadata.json").read_text(encoding="utf-8"))
            self.assertEqual(set(paired_metadata["policy_runs"]),{"local-dispatch","coordinated"})
            self.assertTrue((paired/"comparison_metrics.csv").exists())
            self.assertIn("SYNTHETIC SIMULATION DATA",(paired/"incident_trends_comparison.svg").read_text(encoding="utf-8"))

    def test_current_replay_records_adapt_without_inventing_run_metadata(self):
        at=datetime(2026,1,1,tzinfo=timezone.utc)
        incident=SimpleNamespace(id=4,source="SIMULATION",created_at=at,latitude=27.7,longitude=85.3,severity_level="high")
        execution=SimpleNamespace(id="e1",incident_id=4,guardian_id=9)
        events=[SimpleNamespace(execution_id="e1",event="ACCEPTED",result="success",occurred_at=at),
                SimpleNamespace(execution_id="e1",event="ROUTING",result="unavailable",occurred_at=at)]
        metadata={"run_id":"provided","scenario_id":"s","scenario_name":"Scenario","seed":1,"policy_id":"p","policy_name":"Policy","simulation_start":at.isoformat(),"simulation_horizon":at.isoformat(),"time_unit":"seconds","time_basis":"simulation"}
        log=replay_records_to_log([incident],[execution],events,metadata)
        self.assertEqual([event["type"] for event in log["events"]],["reported","accepted","unavailable"])
        self.assertEqual(log["schema_version"],"1.0")
        self.assertEqual(log["metadata"]["time_basis"],"wall_clock")
        self.assertEqual({key:value for key,value in log["metadata"].items() if key!="time_basis"},
            {key:value for key,value in metadata.items() if key!="time_basis"})
        with self.assertRaisesRegex(ValueError,"SIMULATION"):
            replay_records_to_log([SimpleNamespace(**{**incident.__dict__,"source":"APP"})],[execution],events,metadata)

    def test_analysis_values_are_validated_and_cli_errors_are_controlled(self):
        invalid=[("bin_degrees","bad"),("bin_degrees",True),("bin_degrees",0),("bin_degrees",-.01),
                 ("bin_degrees",float("nan")),("bin_degrees",float("inf")),("bucket_minutes","bad"),
                 ("bucket_minutes",1.5),("bucket_minutes",True),("bucket_minutes",0),("bucket_minutes",-1)]
        for key,value in invalid:
            with self.subTest(key=key,value=value):
                log=load_fixture(); log["analysis"][key]=value
                with self.assertRaisesRegex(ValueError,"analysis\\."+key): summarize(log)
        with tempfile.TemporaryDirectory() as temp:
            source=Path(temp)/"bad.json"; output=Path(temp)/"partial"
            log=load_fixture(); log["analysis"]["bin_degrees"]="bad"
            source.write_text(json.dumps(log),encoding="utf-8")
            stderr=io.StringIO()
            with contextlib.redirect_stderr(stderr): result=main([str(source),str(output)])
            self.assertEqual(result,2); self.assertIn("Export failed: analysis.bin_degrees",stderr.getvalue())
            self.assertFalse(output.exists())

    def test_assigned_events_are_confirmed_work_not_recommendations(self):
        log=load_fixture()
        log["events"].extend([
            {"type":"assigned","incident_id":"i4","guardian_id":"g1","at":"2026-01-01T03:00:00Z"},
            {"type":"responder_recommended","incident_id":"i2","guardian_id":"g2","at":"2026-01-01T00:55:00Z"},
            {"type":"assignment_proposed","incident_id":"i3","guardian_id":"g1","at":"2026-01-01T01:30:00Z"},
        ])
        report=summarize(log)
        self.assertEqual(report["incidents"]["assigned"],1)
        self.assertEqual(report["incidents"]["assigned_not_arrived"],1)
        self.assertEqual(report["report_to_assignment"]["mean_seconds"],1800)
        self.assertEqual(report["report_to_accept"]["count"],3)
        self.assertEqual(report["trends"][-1]["queue_length"],0)
        g1=next(row for row in report["guardian_workload"]["guardians"] if row["guardian_id"]=="g1")
        self.assertEqual(g1["accepted_assignments"],2)
        self.assertEqual(g1["assigned_assignments"],1)
        self.assertEqual(g1["confirmed_assignments"],3)
        self.assertEqual(g1["activity_event_counts"]["assigned"],1)
        candidate=load_fixture(); candidate["events"].extend([
            {"type":"responder_recommended","incident_id":"i4","guardian_id":"g1","at":"2026-01-01T03:00:00Z"},
            {"type":"assignment_proposed","incident_id":"i4","guardian_id":"g1","at":"2026-01-01T03:00:00Z"}])
        candidate_report=summarize(candidate)
        self.assertEqual(candidate_report["incidents"]["accepted"],3)
        self.assertEqual(candidate_report["incidents"]["assigned"],0)
        self.assertEqual(candidate_report["queue"]["horizon_end_length"],1)
        candidate_diagnostics={d["kind"] for d in candidate_report["diagnostics"]}
        self.assertIn("responder_recommendation_not_assignment",candidate_diagnostics)
        self.assertIn("assignment_proposal_not_confirmed",candidate_diagnostics)
        missing=load_fixture(); missing["events"].append({"type":"assigned","incident_id":"i4","at":"2026-01-01T03:00:00Z"})
        self.assertIn("missing_responder_reference",{d["kind"] for d in summarize(missing)["diagnostics"]})
        duplicate=load_fixture(); duplicate["events"].extend([
            {"type":"assigned","incident_id":"i4","guardian_id":"g1","at":"2026-01-01T03:00:00Z"},
            {"type":"assigned","incident_id":"i4","guardian_id":"g1","at":"2026-01-01T03:01:00Z"}])
        self.assertIn("duplicate_lifecycle_event",{d["kind"] for d in summarize(duplicate)["diagnostics"]})
        before=load_fixture(); before["events"].append({"type":"assigned","incident_id":"i2","guardian_id":"g1","at":"2026-01-01T00:10:00Z"})
        self.assertIn("invalid_timestamp_order",{d["kind"] for d in summarize(before)["diagnostics"]})
        after=load_fixture(); after["events"].append({"type":"assigned","incident_id":"i4","guardian_id":"g1","at":"2026-01-01T05:00:00Z"})
        self.assertIn("after_horizon",{d["kind"] for d in summarize(after)["diagnostics"]})
        both=load_fixture(); both["events"].append({"type":"assigned","incident_id":"i1","guardian_id":"g1","at":"2026-01-01T00:05:00Z"})
        both_report=summarize(both)
        self.assertEqual(both_report["report_to_accept"]["count"],3)
        self.assertEqual(both_report["report_to_assignment"]["count"],1)

    def test_horizon_censoring_distinguishes_active_from_resolved_at_horizon(self):
        log=load_fixture(); horizon=log["metadata"]["simulation_horizon"]
        log["events"].extend([
            {"type":"resolved","incident_id":"i2","guardian_id":"g2","at":horizon},
            {"type":"available","guardian_id":"g2","at":horizon},
        ])
        report=summarize(log)
        self.assertEqual(report["trends"][-1]["active_assignments"],1)
        self.assertEqual(report["responder_capacity"]["availability_timeline"][-1]["active_assignments"],1)
        g1=next(row for row in report["guardian_workload"]["guardians"] if row["guardian_id"]=="g1")
        self.assertEqual((g1["outstanding_assignments"],g1["completed_assignments"]),(1,1))
        g2=next(row for row in report["guardian_workload"]["guardians"] if row["guardian_id"]=="g2")
        self.assertEqual((g2["outstanding_assignments"],g2["completed_assignments"]),(0,1))

    def test_pair_analysis_mismatches_cannot_be_hidden_by_cli_overrides(self):
        a=load_fixture(); b=copy.deepcopy(a); b["metadata"]["policy_id"]="other"; b["metadata"]["policy_name"]="Other"
        self.assertTrue(compare_runs(a,b)["paired"])
        b["analysis"]["bin_degrees"]=.02
        for override in (None,.01,.02):
            with self.subTest(bin_override=override):
                kwargs={} if override is None else {"bin_degrees":override,"bucket_minutes":60}
                with self.assertRaisesRegex(ValueError,"matching recorded analysis.bin_degrees"):
                    compare_runs(a,b,**kwargs)
        b=copy.deepcopy(a); b["metadata"]["policy_id"]="other"; b["analysis"]["bucket_minutes"]=30
        with self.assertRaisesRegex(ValueError,"matching recorded analysis.bucket_minutes"):
            compare_runs(a,b,bin_degrees=.01,bucket_minutes=60)
        partial=copy.deepcopy(a); partial["metadata"]["policy_id"]="partial-policy"; del partial["analysis"]["bucket_minutes"]
        with self.assertRaisesRegex(ValueError,"requires time-window configuration"):
            compare_runs(a,partial)
        self.assertTrue(compare_runs(a,partial,bin_degrees=.01,bucket_minutes=60)["paired"])
        malformed=copy.deepcopy(partial); malformed["analysis"]["bin_degrees"]="bad"
        with self.assertRaisesRegex(ValueError,"analysis.bin_degrees"):
            compare_runs(a,malformed,bin_degrees=.01,bucket_minutes=60)

    def test_scenario_fingerprint_rejects_content_changes_and_canonicalizes_keys(self):
        a=load_fixture(); b=copy.deepcopy(a); b["metadata"]["policy_id"]="other"; b["metadata"]["policy_name"]="Other"
        reordered=copy.deepcopy(b); reordered["scenario_content"]={key:reordered["scenario_content"][key] for key in reversed(list(reordered["scenario_content"]))}
        self.assertTrue(compare_runs(a,reordered)["paired"])
        changed_time=copy.deepcopy(b); changed_time["scenario_content"]["reports"][0]["time_s"]=60
        next(event for event in changed_time["events"] if event.get("type")=="reported" and event["incident_id"]=="i1")["at"]="2026-01-01T00:01:00Z"
        with self.assertRaisesRegex(ValueError,"identical validated scenario content"): compare_runs(a,changed_time)
        changed_schedule=copy.deepcopy(b); changed_schedule["scenario_content"]["availability_changes"]=[{"guardian_id":"g1","time_s":1800,"available":False}]
        changed_schedule["events"].append({"type":"unavailable","guardian_id":"g1","at":"2026-01-01T00:30:00Z"})
        with self.assertRaisesRegex(ValueError,"identical validated scenario content"): compare_runs(a,changed_schedule)
        missing=copy.deepcopy(a); missing.pop("scenario_content")
        with self.assertRaisesRegex(ValueError,"requires validated scenario content"): compare_runs(missing,b)
        forged=copy.deepcopy(b); forged["metadata"]["scenario_fingerprint"]="0"*64
        with self.assertRaisesRegex(ValueError,"does not match validated scenario content"): compare_runs(a,forged)

    def test_shared_manifest_end_to_end_uses_contract_reader_and_exports_metrics(self):
        manifest=Path(__file__).resolve().parents[2]/"simulation"/"scenarios"/"example"/"manifest.json"
        log=shared_run_to_log(manifest)
        self.assertEqual(log["metadata"]["run_id"],"capacity-example-baseline")
        self.assertEqual(log["metadata"]["seed"],140)
        self.assertEqual(log["metadata"]["policy_id"],"fifo-nearest")
        self.assertEqual(log["metadata"]["simulation_start"],0)
        self.assertEqual(log["metadata"]["simulation_horizon"],6)
        self.assertEqual(sum(event["type"]=="responder_recommended" for event in log["events"]),4)
        with tempfile.TemporaryDirectory() as temp:
            output=Path(temp)/"out"
            self.assertEqual(main([str(manifest),str(output)]),0)
            summary=json.loads((output/"summary.json").read_text(encoding="utf-8"))
            self.assertEqual(summary["incidents"]["reported"],3)
            self.assertEqual(summary["incidents"]["accepted"],2)
            self.assertEqual(summary["incidents"]["assigned"],0)
            self.assertEqual(summary["incidents"]["resolved"],1)
            self.assertEqual(summary["report_to_accept"]["mean_seconds"],2.5)
            self.assertEqual(summary["report_to_arrival"]["mean_seconds"],4)
            self.assertEqual(summary["metadata"]["scenario_fingerprint"],log["metadata"]["scenario_fingerprint"])
            self.assertEqual(summary["responder_capacity"]["availability_timeline"][-1]["available_responders"],1)
            self.assertEqual(summary["responder_capacity"]["availability_timeline"][-1]["busy_responders"],1)
            self.assertEqual(summary["responder_capacity"]["availability_timeline"][-1]["active_assignments"],1)
            self.assertNotIn("inconsistent_availability_events",{d["kind"] for d in summary["diagnostics"]})
            self.assertEqual(sum(row["incident_count"] for row in summary["hotspots"]),3)
            self.assertTrue((output/"incident_trends.csv").exists())
            with (output / "hotspot_counts.csv").open(encoding="utf-8", newline="") as stream:
                csv_reader = csv.DictReader(stream)
                self.assertEqual(
                    csv_reader.fieldnames, ["row", "column", "south", "west", "north", "east", "incident_count"]
                )
                counts = [int(cell["incident_count"]) for cell in csv_reader]
            self.assertEqual(counts, [cell["incident_count"] for cell in summary["hotspots"]])
            self.assertEqual(counts, [3])
            svg = ElementTree.parse(output / "hotspot_heatmap.svg").getroot()
            self.assertEqual(svg.tag, "{http://www.w3.org/2000/svg}svg")
            second_dir=Path(temp)/"second-run"; second_dir.mkdir()
            scenario_copy=json.loads((manifest.parent/"scenario.json").read_text(encoding="utf-8"))
            (second_dir/"scenario.json").write_text(json.dumps(scenario_copy),encoding="utf-8")
            manifest_copy=json.loads(manifest.read_text(encoding="utf-8"))
            manifest_copy["run_id"]="capacity-example-coordinated"
            manifest_copy["policy"]={"id":"coordinated","settings":{"tie_break":"rotating"}}
            (second_dir/"manifest.json").write_text(json.dumps(manifest_copy),encoding="utf-8")
            event_rows=[json.loads(line) for line in (manifest.parent/"events.jsonl").read_text(encoding="utf-8").splitlines()]
            for event in event_rows:
                event["run_id"]=manifest_copy["run_id"]
                event["event_id"]=f"{manifest_copy['run_id']}:{event['sequence']}"
            (second_dir/"events.jsonl").write_text("".join(json.dumps(row)+"\n" for row in event_rows),encoding="utf-8")
            comparison_dir=Path(temp)/"paired"
            self.assertEqual(main([str(manifest),str(comparison_dir),"--compare",str(second_dir/"manifest.json")]),0)
            paired=json.loads((comparison_dir/"comparison_summary.json").read_text(encoding="utf-8"))
            self.assertEqual(set(paired["policies"]),{"fifo-nearest","coordinated"})
            self.assertEqual(paired["differences_second_minus_first"]["incidents.reported"],0)

    def test_shared_comparison_handles_fractional_report_times_and_horizons(self):
        from simulation.contracts.events import read_run, serialize_events

        fixture = Path(__file__).resolve().parents[2] / "simulation/scenarios/example/manifest.json"
        scenario, manifest, events = read_run(fixture)
        scenario["reports"][-1]["time_s"] = 1.123456789
        scenario["horizon_s"] = manifest["horizon_s"] = 6.123456789
        for event in events:
            if event["time_s"] == 1:
                event["time_s"] = scenario["reports"][-1]["time_s"]
            if event["time_s"] == 6:
                event["time_s"] = scenario["horizon_s"]

        with tempfile.TemporaryDirectory() as temporary:
            logs = []
            for policy in ("fifo-nearest", "coordinated"):
                run = Path(temporary) / policy
                run.mkdir()
                run_manifest = manifest | {"run_id": policy, "policy": {"id": policy, "settings": {}}}
                records = [
                    event | {"run_id": policy, "event_id": f"{policy}:{event['sequence']}"}
                    for event in events
                ]
                (run / "scenario.json").write_text(json.dumps(scenario), encoding="utf-8")
                (run / "manifest.json").write_text(json.dumps(run_manifest), encoding="utf-8")
                (run / "events.jsonl").write_bytes(serialize_events(records, scenario, run_manifest))
                logs.append(shared_run_to_log(run / "manifest.json"))
            result = compare_runs(*logs)
        self.assertEqual(result["differences_second_minus_first"]["incidents.reported"], 0)

    def test_shared_release_does_not_make_an_off_duty_guardian_available(self):
        from simulation.contracts.events import read_run, serialize_events

        fixture = Path(__file__).resolve().parents[2] / "simulation/scenarios/example/manifest.json"
        scenario, manifest, events = read_run(fixture)
        scenario["reports"] = scenario["reports"][:1]
        scenario["availability_changes"] = [
            {"guardian_id": "guardian-b", "time_s": 1, "available": False},
            {"guardian_id": "guardian-b", "time_s": 2, "available": True},
            {"guardian_id": "guardian-b", "time_s": 4, "available": False},
            {"guardian_id": "guardian-b", "time_s": 7, "available": True},
        ]
        records = [
            event | {"sequence": index, "event_id": f"{manifest['run_id']}:{index}"}
            for index, event in enumerate(
                (row for row in events if row["incident_id"] == "incident-a"), 1
            )
        ]
        with tempfile.TemporaryDirectory() as temporary:
            run = Path(temporary)
            (run / "scenario.json").write_text(json.dumps(scenario), encoding="utf-8")
            (run / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
            (run / "events.jsonl").write_bytes(serialize_events(records, scenario, manifest))
            log = shared_run_to_log(run / "manifest.json")
        availability = [event["type"] for event in log["events"]
                        if event["type"] in ("available", "unavailable")]
        self.assertEqual(availability, ["unavailable"])
        final = summarize(log)["responder_capacity"]["availability_timeline"][-1]
        self.assertEqual(final["available_responders"], 1)
        self.assertEqual(final["active_assignments"], 0)

    def test_shared_categories_remain_distinct_from_unknown_priority_in_json_and_csv(self):
        manifest=Path(__file__).resolve().parents[2]/"simulation"/"scenarios"/"example"/"manifest.json"
        log=shared_run_to_log(manifest)
        reports=[event for event in log["events"] if event["type"]=="reported"]
        self.assertEqual({event["category"] for event in reports},{"Medical","Fire"})
        self.assertEqual({event["priority"] for event in reports},{"unspecified"})
        summary=summarize(log)
        self.assertEqual({row["category"] for row in summary["incident_details"]},{"Medical","Fire"})
        self.assertEqual({row["priority"] for row in summary["incident_details"]},{"unspecified"})
        self.assertEqual({row["priority"] for row in summary["waiting_by_priority_zone"]},{"unspecified"})
        self.assertEqual(sum(row["incident_count"] for row in summary["waiting_by_priority_zone"]),3)
        with tempfile.TemporaryDirectory() as temp:
            output=Path(temp)/"out"
            export_run(log,output)
            encoded=json.loads((output/"summary.json").read_text(encoding="utf-8"))
            self.assertEqual({(row["category"],row["priority"]) for row in encoded["incident_details"]},
                             {("Medical","unspecified"),("Fire","unspecified")})
            with (output/"incident_details.csv").open(encoding="utf-8",newline="") as stream:
                csv_rows=list(csv.DictReader(stream))
            self.assertEqual({(row["category"],row["priority"]) for row in csv_rows},
                             {("Medical","unspecified"),("Fire","unspecified")})
            with (output/"waiting_by_priority_zone.csv").open(encoding="utf-8",newline="") as stream:
                waiting_rows=list(csv.DictReader(stream))
            self.assertEqual({row["priority"] for row in waiting_rows},{"unspecified"})

    def test_shared_hotspot_grid_excludes_future_reports_and_includes_horizon_boundary(self):
        scenario=json.loads((Path(__file__).parent/"fixtures"/"simulation_horizon_scenario.json").read_text(encoding="utf-8"))
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)
            with_future=shared_run_to_log(write_shared_run(root/"with-future",scenario))
            without_future_scenario=copy.deepcopy(scenario)
            without_future_scenario["reports"].pop()
            without_future=shared_run_to_log(write_shared_run(root/"without-future",without_future_scenario,
                                                               run_id="horizon-grid-no-future"))
            self.assertEqual({event["incident_id"] for event in with_future["events"] if event["type"]=="reported"},
                             {"report-a","report-b"})
            self.assertEqual(with_future["spatial"],{"origin":[27.7,85.3],"shape":[2,5]})
            self.assertEqual(with_future["spatial"],without_future["spatial"])
            future_summary=summarize(with_future)
            baseline_summary=summarize(without_future)
            self.assertEqual(future_summary["incidents"]["reported"],2)
            self.assertEqual(sum(cell["incident_count"] for cell in future_summary["hotspots"]),2)
            self.assertEqual(len(future_summary["hotspots"]), 10)
            self.assertIn(0, [cell["incident_count"] for cell in future_summary["hotspots"]])
            self.assertEqual(future_summary["configuration"]["spatial_origin"],baseline_summary["configuration"]["spatial_origin"])
            self.assertEqual(future_summary["configuration"]["spatial_shape"],baseline_summary["configuration"]["spatial_shape"])
            self.assertEqual(future_summary["hotspots"],baseline_summary["hotspots"])

            boundary_scenario=copy.deepcopy(without_future_scenario)
            boundary_report=copy.deepcopy(scenario["reports"][2])
            boundary_report["time_s"]=boundary_scenario["horizon_s"]
            boundary_report["location"]={"latitude":27.71,"longitude":85.31}
            boundary_scenario["reports"].append(boundary_report)
            boundary_log=shared_run_to_log(write_shared_run(root/"at-horizon",boundary_scenario,
                                                             run_id="horizon-grid-boundary"))
            self.assertIn("report-c",{event["incident_id"] for event in boundary_log["events"] if event["type"]=="reported"})
            boundary_summary=summarize(boundary_log)
            self.assertEqual(boundary_summary["incidents"]["reported"],3)
            self.assertEqual(sum(cell["incident_count"] for cell in boundary_summary["hotspots"]),3)
            self.assertEqual(boundary_summary["configuration"]["spatial_shape"],[2,5])

            empty_scenario=copy.deepcopy(scenario)
            empty_scenario["reports"]=[]
            empty_log=shared_run_to_log(write_shared_run(root/"empty",empty_scenario,
                                                         run_id="horizon-grid-empty"))
            empty_summary=summarize(empty_log)
            self.assertEqual(empty_log["spatial"],{"origin":[0,0],"shape":[1,1]})
            self.assertEqual(empty_summary["incidents"]["reported"],0)
            self.assertEqual(sum(cell["incident_count"] for cell in empty_summary["hotspots"]),0)

    def test_scenario_fingerprint_requires_unique_exact_report_id_correspondence(self):
        valid=load_fixture()
        second=copy.deepcopy(valid)
        second["metadata"]["policy_id"]="other-policy"
        second["metadata"]["policy_name"]="Other"
        self.assertTrue(compare_runs(valid,second)["paired"])
        reordered=copy.deepcopy(second)
        report_events=[event for event in reordered["events"] if event["type"]=="reported"]
        other_events=[event for event in reordered["events"] if event["type"]!="reported"]
        reordered["events"]=list(reversed(report_events))+other_events
        self.assertTrue(compare_runs(valid,reordered)["paired"])

        mutations=[]
        duplicate_actual=copy.deepcopy(second)
        actual_reports=[event for event in duplicate_actual["events"] if event["type"]=="reported"]
        actual_reports[1]["incident_id"]=actual_reports[0]["incident_id"]
        mutations.append(("duplicate actual and missing expected",duplicate_actual,"duplicate event report IDs"))
        duplicate_expected=copy.deepcopy(second)
        duplicate_expected["scenario_content"]["reports"][1]["id"]=duplicate_expected["scenario_content"]["reports"][0]["id"]
        mutations.append(("duplicate expected",duplicate_expected,"duplicate value"))
        missing=copy.deepcopy(second)
        missing["events"]=[event for event in missing["events"] if not (event["type"]=="reported" and event["incident_id"]=="i2")]
        mutations.append(("missing report",missing,"do not match event-log report records"))
        unexpected=copy.deepcopy(second)
        next(event for event in unexpected["events"] if event["type"]=="reported" and event["incident_id"]=="i2")["incident_id"]="report-c"
        mutations.append(("unexpected report",unexpected,"unexpected IDs"))
        for label,candidate,message in mutations:
            with self.subTest(case=label):
                with self.assertRaisesRegex(ValueError,message):
                    compare_runs(valid,candidate)

    def test_shared_paired_runs_require_matching_supported_event_schema_versions(self):
        manifest=Path(__file__).resolve().parents[2]/"simulation"/"scenarios"/"example"/"manifest.json"
        first=shared_run_to_log(manifest)
        second=copy.deepcopy(first)
        second["metadata"]["run_id"]="capacity-example-coordinated"
        second["metadata"]["policy_id"]="coordinated"
        second["metadata"]["policy_name"]="Coordinated"
        paired=compare_runs(first,second)
        self.assertTrue(paired["paired"])
        self.assertEqual(paired["differences_second_minus_first"]["incidents.reported"],0)

        mismatched=copy.deepcopy(second)
        mismatched["metadata"]["event_schema_version"]=2
        with self.assertRaisesRegex(ValueError,"event_schema_version"):
            compare_runs(first,mismatched)
        missing_one=copy.deepcopy(second)
        missing_one["metadata"].pop("event_schema_version")
        with self.assertRaisesRegex(ValueError,"event_schema_version"):
            compare_runs(first,missing_one)
        missing_both=copy.deepcopy(first)
        missing_both["metadata"].pop("event_schema_version")
        missing_other=copy.deepcopy(second)
        missing_other["metadata"].pop("event_schema_version")
        with self.assertRaisesRegex(ValueError,"event_schema_version"):
            compare_runs(missing_both,missing_other)
        exporter_mismatch=copy.deepcopy(second)
        exporter_mismatch["schema_version"]="2.0"
        with self.assertRaisesRegex(ValueError,"schema_version"):
            compare_runs(first,exporter_mismatch)

        legacy=load_fixture()
        legacy_other=copy.deepcopy(legacy)
        legacy_other["metadata"]["policy_id"]="legacy-other"
        declared_version=copy.deepcopy(legacy)
        declared_version["metadata"]["policy_id"]="legacy-versioned"
        declared_version["metadata"]["event_schema_version"]=1
        with self.assertRaisesRegex(ValueError,"event_schema_version"):
            compare_runs(declared_version,legacy_other)


if __name__ == "__main__":
    unittest.main()
