import copy
import json
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace

from services.simulation_export import compare_runs, export_run, replay_records_to_log, summarize
from export_simulation import main


FIXTURE = Path(__file__).parent / "fixtures" / "simulation_event_log.json"


def load_fixture():
    return json.loads(FIXTURE.read_text(encoding="utf-8"))


class SimulationExportTests(unittest.TestCase):
    def test_lifecycle_spatial_wait_and_queue_metrics(self):
        report = summarize(load_fixture(), bin_degrees=.01, bucket_minutes=60)
        self.assertEqual(report["incidents"], {"reported": 4, "accepted": 3, "arrived": 2, "resolved": 1, "unresolved": 3,
            "statuses": {"resolved": 1, "accepted_not_arrived": 1, "arrived_unresolved": 1, "waiting_for_acceptance": 1},
            "accepted_not_arrived": 1, "arrived_not_resolved": 1, "waiting_for_acceptance": 1})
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
        b["events"]=[e for e in b["events"] if e.get("incident_id")!="i4"]
        comparison=compare_runs(a,b)
        self.assertTrue(comparison["paired"])
        self.assertEqual(comparison["differences_second_minus_first"]["incidents.reported"],-1)
        self.assertEqual(comparison["differences_second_minus_first"]["incidents.accepted"],0)
        self.assertEqual(comparison["differences_second_minus_first"]["queue.peak_length"],-1)
        self.assertEqual(comparison["policies"]["coordinated"]["metadata"]["policy_name"],"Coordinated")
        hotspot=next(cell for cell in comparison["hotspot_differences"] if (cell["row"],cell["column"])==(1,1))
        self.assertEqual(hotspot["difference"],-1)
        waiting=next(group for group in comparison["waiting_group_differences"] if (group["priority"],group["zone"])==("high","south"))
        self.assertEqual(waiting["still_waiting"],-1)
        self.assertEqual(comparison["responder_capacity_differences"][2]["open_incident_demand"],-1)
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


if __name__ == "__main__":
    unittest.main()
