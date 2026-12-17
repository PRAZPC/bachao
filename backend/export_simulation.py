"""Export single-run or paired synthetic simulation reports from JSON logs."""
import argparse
import json
import sys
from pathlib import Path

from services.simulation_export import compare_runs, export_run, summarize, shared_run_to_log, _write_csv, _chart


def _load(path: str, *, bin_degrees: float | None = None):
    source = Path(path)
    manifest_path = source / "manifest.json" if source.is_dir() else source
    if manifest_path.name == "manifest.json":
        if bin_degrees is not None:
            return shared_run_to_log(manifest_path, bin_degrees=bin_degrees)
        return shared_run_to_log(manifest_path)
    try:
        with open(source, encoding="utf-8") as stream:
            value = json.load(stream)
    except OSError as exc:
        raise ValueError(f"Cannot read input file {path}: {exc}") from exc
    except json.JSONDecodeError as exc:
        raise ValueError(f"Invalid JSON in {path}: {exc}") from exc
    if not isinstance(value, dict):
        raise ValueError(f"Event log {path} must contain a JSON object")
    return value


def main(argv=None):
    parser = argparse.ArgumentParser(description="Create offline reports from a synthetic event log or #140 simulation run manifest")
    parser.add_argument("event_log", help="versioned event log or manifest.json/directory from a shared simulation run")
    parser.add_argument("output", type=Path, help="output directory")
    parser.add_argument("--compare", metavar="SECOND_EVENT_LOG", help="paired policy event log")
    parser.add_argument("--bin-degrees", type=float)
    parser.add_argument("--bucket-minutes", type=int)
    args = parser.parse_args(argv)
    try:
        first = _load(args.event_log, bin_degrees=args.bin_degrees if not args.compare else None)
        if args.compare:
            result = compare_runs(first, _load(args.compare), bin_degrees=args.bin_degrees, bucket_minutes=args.bucket_minutes)
            args.output.mkdir(parents=True, exist_ok=True)
            comparison_manifest={"schema_version":result["schema_version"],"synthetic":True,"paired":True,
                "scenario_id":result["scenario_id"],"scenario_name":result["scenario_name"],"seed":result["seed"],
                "scenario_fingerprint":result["scenario_fingerprint"],
                "simulation_start":result["simulation_start"],"simulation_horizon":result["simulation_horizon"],"time_unit":result["time_unit"],
                "policy_runs":{policy_id:{"run_id":summary["metadata"]["run_id"],"policy_name":summary["metadata"]["policy_name"],
                    "analysis":summary["configuration"]} for policy_id,summary in result["policies"].items()}}
            (args.output / "metadata.json").write_text(json.dumps(comparison_manifest, indent=2, allow_nan=False)+"\n", encoding="utf-8")
            (args.output / "comparison_summary.json").write_text(json.dumps(result, indent=2, allow_nan=False)+"\n", encoding="utf-8")
            _write_csv(args.output / "comparison_metrics.csv", [{"metric":k,"second_minus_first":v} for k,v in result["differences_second_minus_first"].items()])
            _write_csv(args.output / "hotspot_comparison.csv", result["hotspot_differences"], ["row","column","first_count","second_count","difference"])
            _write_csv(args.output / "waiting_comparison.csv", result["waiting_group_differences"], ["priority","zone","incident_count","accepted","assigned","still_waiting","completed_wait_mean_seconds","completed_wait_median_seconds","completed_wait_max_seconds"])
            _write_csv(args.output / "responder_capacity_comparison.csv", result["responder_capacity_differences"], ["at","available_responders","busy_responders","open_incident_demand","active_assignments","demand_to_capacity_ratio"])
            first_summary=summarize(first,bin_degrees=args.bin_degrees,bucket_minutes=args.bucket_minutes)
            first_id=first_summary["metadata"]["policy_id"]
            second_id=next(name for name in result["policies"] if name != first_id)
            second_summary=result["policies"][second_id]
            trend_rows=[]
            for left,right in zip(first_summary["trends"],second_summary["trends"]):
                trend_rows.append({"bucket":left["start"],"first_reports":left["reports"],"second_reports":right["reports"],
                    "first_assigned":left.get("assigned",0),"second_assigned":right.get("assigned",0),
                    "first_queue":left["queue_length"],"second_queue":right["queue_length"],
                    "first_available":left.get("available_responders"),"second_available":right.get("available_responders")})
            context=f'Scenario {result["scenario_name"]}; seed {result["seed"]}; policies {first_summary["metadata"]["policy_name"]} vs {second_summary["metadata"]["policy_name"]}; horizon {result["horizon"]}'
            _chart(args.output/"incident_trends_comparison.svg","Policy incident reports and assignments over simulated time",trend_rows,
                [("first_reports",f'{first_summary["metadata"]["policy_name"]} reports'),
                 ("first_assigned",f'{first_summary["metadata"]["policy_name"]} assigned'),
                 ("second_reports",f'{second_summary["metadata"]["policy_name"]} reports'),
                 ("second_assigned",f'{second_summary["metadata"]["policy_name"]} assigned')],context)
            _chart(args.output/"queue_comparison.svg","Policy queue lengths over simulated time",trend_rows,[("first_queue",first_summary["metadata"]["policy_name"]),("second_queue",second_summary["metadata"]["policy_name"])],context)
            if first_summary["responder_capacity"]["available"] and second_summary["responder_capacity"]["available"]:
                _chart(args.output/"responder_capacity_comparison.svg","Available Guardian counts by policy",trend_rows,
                    [("first_available",first_summary["metadata"]["policy_name"]),("second_available",second_summary["metadata"]["policy_name"])],context)
            print(f"Synthetic paired comparison written to {args.output}")
        else:
            result = export_run(first, args.output, bin_degrees=args.bin_degrees, bucket_minutes=args.bucket_minutes)
            print(f"Synthetic run {result['metadata']['run_id']} written to {args.output}")
        return 0
    except (ValueError, OSError) as exc:
        print(f"Export failed: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
