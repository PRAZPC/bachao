import copy
import contextlib
import io
import json
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace

from services.simulation_export import compare_runs, export_run, replay_records_to_log, shared_run_to_log, summarize
from export_simulation import main


FIXTURE = Path(__file__).parent / "fixtures" / "simulation_event_log.json"


def load_fixture():
    return json.loads(FIXTURE.read_text(encoding="utf-8"))


class SimulationExportTests(unittest.TestCase):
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
            self.assertTrue((output/"hotspot_heatmap.svg").exists())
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


if __name__ == "__main__":
    unittest.main()
