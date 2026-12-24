"""Deterministic reporting for synthetic simulation event logs.

The input contract is intentionally independent of persistence and plotting. See
docs/simulation-exports.md for the versioned JSON event-log format.
"""
from __future__ import annotations

import csv
import hashlib
from html import escape
import json
import math
import sys
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
from statistics import mean, median
from typing import Any

SYNTHETIC_LABEL = "SYNTHETIC SIMULATION DATA — NOT REAL-WORLD EMERGENCY STATISTICS"
EVENT_NAMES = {"reported", "accepted", "arrived", "resolved", "assigned", "available", "unavailable",
               "responder_recommended", "assignment_proposed", "recommended"}
_EPOCH = datetime(1970, 1, 1, tzinfo=timezone.utc)
_SHARED_SOURCE_FORMAT = "bachao-simulation-contract-v1"
_DEFAULT_BIN_DEGREES = .01

# Each cell produces a JSON record, a CSV row, and two SVG elements.
MAX_GRID_CELLS = 10_000
# The SVG uses 36 px and one axis label per row or column.
MAX_GRID_AXIS = 200


def _reports_within_horizon(scenario: dict[str, Any], horizon: int | float) -> list[dict[str, Any]]:
    """Return the shared contract's inclusive set of reports belonging to this run."""
    return [report for report in scenario["reports"] if report["time_s"] <= horizon]


def _validate_bin_degrees(value: int | float, label: str) -> None:
    if type(value) not in (int, float) or value <= 0:
        raise ValueError(f"{label} must be a finite number greater than zero")
    try:
        finite = math.isfinite(value)
        # Valid longitudes can be up to 360 degrees apart.
        usable = finite and math.isfinite(360 / value)
    except OverflowError as exc:
        raise ValueError(f"{label} is outside the supported hotspot grid resolution range") from exc
    if not finite:
        raise ValueError(f"{label} must be a finite number greater than zero")
    if not usable:
        raise ValueError(f"{label} is too small for finite hotspot grid calculations")


def _validate_grid_shape(shape: list[int]) -> None:
    if (not isinstance(shape, list) or len(shape) != 2
            or any(type(dimension) is not int or dimension <= 0 for dimension in shape)):
        raise ValueError("Hotspot grid shape must be positive integer [rows, columns]")
    rows, columns = shape
    cells = rows * columns
    if cells > MAX_GRID_CELLS:
        # Keep the error itself bounded for unreasonably large integer dimensions.
        detail = f" {rows} × {columns} ({cells} cells)" if cells.bit_length() <= 64 else ""
        raise ValueError(f"Hotspot grid{detail} exceeds the supported maximum cell count of {MAX_GRID_CELLS}")
    if max(shape) > MAX_GRID_AXIS:
        raise ValueError(
            f"Hotspot grid {rows} × {columns} ({cells} cells) exceeds the maximum of {MAX_GRID_AXIS} cells per axis"
        )


def _validate_grid_bounds(origin: list[float], shape: list[int], bin_degrees: float) -> None:
    if (not isinstance(origin, list) or len(origin) != 2
            or any(type(value) not in (int, float) for value in origin)
            or not -90 <= origin[0] <= 90 or not -180 <= origin[1] <= 180):
        raise ValueError("spatial origin must be two finite numbers within valid latitude/longitude bounds")
    if any(not math.isfinite(start + dimension * float(bin_degrees)) for start, dimension in zip(origin, shape)):
        raise ValueError(f"Hotspot grid {shape} and bin_degrees {bin_degrees} produce non-finite bounds")


def _shared_spatial_grid(reports: list[dict[str, Any]], bin_degrees: float) -> dict[str, list]:
    origin = []
    shape = []
    for axis, lower_bound in (("latitude", -90), ("longitude", -180)):
        values = [report["location"][axis] for report in reports]
        minimum = min(values, default=0)
        maximum = max(values, default=0)
        # Keep the southwest edge inside the coordinate range and at or below the minimum.
        edge = max(lower_bound, min(minimum, math.floor(minimum / bin_degrees) * bin_degrees))
        origin.append(edge)
        shape.append(math.floor((maximum - edge) / bin_degrees) + 1)
    _validate_grid_shape(shape)
    _validate_grid_bounds(origin, shape, bin_degrees)
    return {"origin": origin, "shape": shape}


def shared_run_to_log(
    manifest_path: str | Path, *, bin_degrees: float = _DEFAULT_BIN_DEGREES
) -> dict[str, Any]:
    """Read a #140 run through its public contract reader and adapt validated data."""
    _validate_bin_degrees(bin_degrees, "bin_degrees")
    root = Path(__file__).resolve().parents[2]
    if str(root) not in sys.path:
        sys.path.insert(0, str(root))
    try:
        from simulation.contracts.common import canonical_json
        from simulation.contracts.events import read_run
    except ImportError as exc:
        raise ValueError("Shared simulation contracts are unavailable") from exc
    try:
        scenario, manifest, records = read_run(Path(manifest_path))
    except (OSError, ValueError) as exc:
        raise ValueError(f"Invalid shared simulation run: {exc}") from exc
    canonical_scenario = json.loads(canonical_json(scenario))
    horizon = manifest["horizon_s"]
    run_reports = _reports_within_horizon(scenario, horizon)
    spatial = _shared_spatial_grid(run_reports, bin_degrees)
    fingerprint = hashlib.sha256(canonical_json(scenario).encode("utf-8")).hexdigest()
    metadata = {
        "run_id": manifest["run_id"], "scenario_id": manifest["scenario_id"],
        "scenario_name": None, "seed": manifest["seed"],
        "policy_id": manifest["policy"]["id"], "policy_name": None,
        "simulation_start": 0, "simulation_horizon": horizon,
        "time_unit": manifest["time_unit"], "time_basis": "simulation",
        "scenario_fingerprint": fingerprint,
        "scenario_fingerprint_version": "sha256-canonical-json-v1",
        "source_format": _SHARED_SOURCE_FORMAT,
        "event_schema_version": manifest["event_schema_version"],
        "scenario_schema_version": manifest["scenario_schema_version"],
        "policy_settings": manifest["policy"]["settings"],
        "code_version": manifest["code_version"],
        "synthetic_provenance": manifest["provenance"],
    }
    events = []
    reports = {row["id"]: row for row in run_reports}
    transition_map = {
        "report_created": "reported", "guardian_accepted": "accepted",
        "guardian_arrived": "arrived", "incident_resolved": "resolved",
    }
    on_duty = {guardian["id"]: guardian["available"] for guardian in scenario["guardians"]}
    assigned = set()
    changes = iter(scenario.get("availability_changes", []))
    next_change = next(changes, None)

    def apply_duty_changes(through):
        nonlocal next_change
        while next_change is not None and next_change["time_s"] <= through:
            guardian = next_change["guardian_id"]
            available = next_change["available"]
            if guardian not in assigned and on_duty[guardian] != available:
                events.append({"type": "available" if available else "unavailable",
                               "guardian_id": guardian, "at": next_change["time_s"]})
            on_duty[guardian] = available
            next_change = next(changes, None)

    for record in records:
        apply_duty_changes(record["time_s"])
        kind = transition_map.get(record["type"])
        # A recommendation is a candidate reservation, not confirmed acceptance.
        if kind is None:
            if record["type"] == "responder_recommended":
                events.append({"type":"responder_recommended", "incident_id":record["incident_id"],
                               "guardian_id":record["guardian_id"], "at":record["time_s"]})
            elif record["type"] == "responder_released":
                guardian = record["guardian_id"]
                assigned.remove(guardian)
                if on_duty[guardian]:
                    events.append({"type": "available", "guardian_id": guardian, "at": record["time_s"]})
            continue
        event = {"type": kind, "incident_id": record["incident_id"], "at": record["time_s"]}
        if kind == "reported":
            report = reports[record["incident_id"]]
            event.update({"priority": "unspecified", "category":report["category"], "zone": report.get("zone", "unassigned"),
                          "latitude": report["location"]["latitude"], "longitude": report["location"]["longitude"]})
        if "guardian_id" in record:
            event["guardian_id"] = record["guardian_id"]
        events.append(event)
        if kind == "accepted":
            assigned.add(record["guardian_id"])
            events.append({"type": "unavailable", "guardian_id": record["guardian_id"], "at": record["time_s"]})
    apply_duty_changes(horizon)
    return {"schema_version": "1.0", "metadata": metadata, "analysis":{"bin_degrees":bin_degrees,"bucket_minutes":60}, "events": events,
            "scenario_content": canonical_scenario, "spatial": spatial,
            "responders": {"capacity_unit": "individual_guardians", "one_guardian_per_incident": True,
                           "ids": [guardian["id"] for guardian in scenario["guardians"]],
                           "initial_availability":{guardian["id"]:guardian["available"] for guardian in scenario["guardians"]}}}


def replay_records_to_log(incidents: list[Any], executions: list[Any], replay_events: list[Any], metadata: dict[str, Any]) -> dict[str, Any]:
    """Adapt the current persisted staff replay rows into the shared export contract.

    Run metadata is required from the caller because ReplayExecution does not store
    scenario, seed, policy, or a run horizon. Only successful lifecycle records
    contribute transitions; unavailable routes and failed attempts remain outside
    incident lifecycle counts.
    """
    if any(getattr(incident, "source", None) != "SIMULATION" for incident in incidents):
        raise ValueError("Replay export accepts SIMULATION incidents only")
    events = []
    for incident in incidents:
        created = getattr(incident, "created_at", None)
        if created is None:
            raise ValueError(f"Simulation incident {incident.id} has no report timestamp")
        events.append({"type": "reported", "incident_id": str(incident.id), "at": created.isoformat(),
            "priority": getattr(incident, "severity_level", None) or "unspecified", "zone": "unassigned",
            "latitude": incident.latitude, "longitude": incident.longitude})
    execution_by_id = {execution.id: execution for execution in executions}
    transitions = {"ACCEPTED": "accepted", "ARRIVED": "arrived", "CLOSED": "resolved"}
    for event in replay_events:
        execution = execution_by_id.get(event.execution_id)
        kind = transitions.get(event.event)
        if execution is None or kind is None or event.result != "success":
            continue
        incident_id = str(execution.incident_id)
        events.append({"type": kind, "incident_id": incident_id, "at": event.occurred_at.isoformat(),
                       "guardian_id": str(execution.guardian_id) if execution.guardian_id is not None else None})
        if event.event in ("ACCEPTED", "CLOSED") and execution.guardian_id is not None:
            events.append({"type": "unavailable" if event.event == "ACCEPTED" else "available",
                           "guardian_id": str(execution.guardian_id), "at": event.occurred_at.isoformat()})
    wall_clock_metadata = {**metadata, "time_basis": "wall_clock"}
    return {"schema_version": "1.0", "metadata": wall_clock_metadata, "events": events}


def _time(value: str | int | float) -> datetime:
    if isinstance(value, bool):
        raise ValueError("Event timestamps must be ISO-8601 or finite simulation seconds")
    if isinstance(value, (int, float)):
        if not math.isfinite(value):
            raise ValueError("Event timestamps must be finite")
        try:
            return _EPOCH + timedelta(seconds=value)
        except OverflowError as exc:
            raise ValueError("Event timestamp is out of range") from exc
    if not isinstance(value, str):
        raise ValueError("Event timestamps must be ISO-8601 or finite simulation seconds")
    result = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if result.tzinfo is None:
        result = result.replace(tzinfo=timezone.utc)
    return result.astimezone(timezone.utc)


def _time_output(value: datetime, numeric_clock: bool) -> str | float:
    return (value - _EPOCH).total_seconds() if numeric_clock else value.isoformat()


def _analysis_config(log: dict[str, Any], *, bin_degrees=None, bucket_minutes=None, cli=False):
    analysis = log.get("analysis", {})
    if not isinstance(analysis, dict):
        raise ValueError("analysis must be a JSON object")
    recorded = {}
    for key, value in analysis.items():
        if key == "bin_degrees":
            _validate_bin_degrees(value, "analysis.bin_degrees")
            recorded[key] = value
        elif key == "bucket_minutes":
            if type(value) is not int or value <= 0:
                raise ValueError("analysis.bucket_minutes must be a positive integer")
            recorded[key] = value
    if set(analysis) - {"bin_degrees", "bucket_minutes"}:
        raise ValueError("analysis contains unsupported settings")
    options = {"bin_degrees": bin_degrees, "bucket_minutes": bucket_minutes}
    if bin_degrees is not None:
        _validate_bin_degrees(bin_degrees, "bin_degrees")
    if bucket_minutes is not None and (type(bucket_minutes) is not int or bucket_minutes <= 0):
        raise ValueError("bucket_minutes must be a positive integer")
    defaults = {"bin_degrees": _DEFAULT_BIN_DEGREES, "bucket_minutes": 60}
    return {key: options[key] if options[key] is not None else recorded.get(key, defaults[key]) for key in defaults}, recorded


def _scenario_fingerprint(log: dict[str, Any]) -> str:
    content = log.get("scenario_content")
    if not isinstance(content, dict):
        raise ValueError("Paired comparison requires validated scenario content or a trusted scenario fingerprint")
    try:
        root = Path(__file__).resolve().parents[2]
        if str(root) not in sys.path:
            sys.path.insert(0, str(root))
        from simulation.contracts.common import canonical_json, identifier
        from simulation.contracts.scenario import validate_scenario
        content = validate_scenario(content)
        metadata = log["metadata"]
        if content["scenario_id"] != metadata["scenario_id"] or content["seed"] != metadata["seed"]:
            raise ValueError("scenario identity or seed disagrees with run metadata")
        duration = (_time(metadata.get("simulation_horizon", metadata.get("horizon"))) -
                    _time(metadata.get("simulation_start", metadata.get("start"))))
        if duration != timedelta(seconds=content["horizon_s"]) or content["time_unit"] != metadata["time_unit"]:
            raise ValueError("scenario horizon or time unit disagrees with run metadata")
        report_events = [event for event in log.get("events", []) if isinstance(event, dict) and event.get("type") == "reported"]
        expected_reports = _reports_within_horizon(content, content["horizon_s"])
        expected_ids = [identifier(report.get("id"), f"scenario.reports[{index}].id")
                        for index, report in enumerate(expected_reports)]
        actual_ids = [identifier(event.get("incident_id"), f"event-log reports[{index}].incident_id")
                      for index, event in enumerate(report_events)]
        if len(expected_ids) != len(set(expected_ids)):
            raise ValueError("scenario reports do not match event-log report records: duplicate scenario report IDs")
        if len(actual_ids) != len(set(actual_ids)):
            raise ValueError("scenario reports do not match event-log report records: duplicate event report IDs")
        if (len(expected_ids) != len(actual_ids) or set(expected_ids) != set(actual_ids)):
            missing_ids = sorted(set(expected_ids) - set(actual_ids))
            unexpected_ids = sorted(set(actual_ids) - set(expected_ids))
            detail = []
            if missing_ids:
                detail.append(f"missing IDs {missing_ids}")
            if unexpected_ids:
                detail.append(f"unexpected IDs {unexpected_ids}")
            raise ValueError("scenario reports do not match event-log report records" +
                             (f": {', '.join(detail)}" if detail else ""))
        by_id = {report["id"]:report for report in expected_reports}
        start = _time(metadata.get("simulation_start", metadata.get("start")))
        for event in report_events:
            report = by_id.get(event.get("incident_id"))
            if report is None or _time(event.get("at")) - start != timedelta(seconds=report["time_s"]):
                raise ValueError("scenario report timing does not match event-log report records")
            location = report["location"]
            if (event.get("latitude"), event.get("longitude")) != (location["latitude"], location["longitude"]):
                raise ValueError("scenario report location does not match event-log report records")
            if event.get("zone") is not None and event["zone"] != report.get("zone", "unassigned"):
                raise ValueError("scenario report zone does not match event-log report records")
            if event.get("category") is not None and event["category"] != report["category"]:
                raise ValueError("scenario report category does not match event-log report records")
        encoded = canonical_json(content)
    except ImportError as exc:
        raise ValueError("Scenario fingerprinting requires the shared simulation contract") from exc
    except (TypeError, ValueError) as exc:
        raise ValueError(f"Invalid scenario content for fingerprinting: {exc}") from exc
    digest = hashlib.sha256(encoded.encode("utf-8")).hexdigest()
    declared = log.get("metadata", {}).get("scenario_fingerprint")
    if declared is not None and declared != digest:
        raise ValueError("Recorded scenario fingerprint does not match validated scenario content")
    return digest


def _duration(values: list[float]) -> dict[str, Any]:
    values = sorted(values)
    if not values:
        return {"count": 0, "mean_seconds": None, "median_seconds": None, "p90_seconds": None}
    return {"count": len(values), "mean_seconds": mean(values), "median_seconds": median(values),
            "p90_seconds": values[math.ceil(.9 * len(values)) - 1]}


def validate_log(log: dict[str, Any]) -> tuple[dict[str, Any], list[dict[str, Any]], list[dict[str, Any]]]:
    """Validate and normalize an event log, retaining defects as diagnostics."""
    meta = log.get("metadata")
    required = ("run_id", "scenario_id", "seed", "policy_id", "time_unit", "time_basis")
    missing = [key for key in required if not isinstance(meta, dict) or meta.get(key) is None]
    if not isinstance(meta, dict) or meta.get("simulation_start", meta.get("start")) is None:
        missing.append("simulation_start")
    if not isinstance(meta, dict) or meta.get("simulation_horizon", meta.get("horizon")) is None:
        missing.append("simulation_horizon")
    if missing:
        raise ValueError("metadata is incomplete; missing: " + ", ".join(missing))
    for key in ("run_id", "scenario_id", "policy_id"):
        if not isinstance(meta[key], str) or not meta[key].strip():
            raise ValueError(f"metadata {key} must be a non-empty string")
    if isinstance(meta["seed"], bool) or not isinstance(meta["seed"], int):
        raise ValueError("metadata seed must be the actual integer seed")
    if log.get("schema_version") != "1.0":
        raise ValueError("event log schema_version must be '1.0'")
    if meta["time_unit"] != "seconds":
        raise ValueError("metadata time_unit must be 'seconds'")
    if meta["time_basis"] not in ("simulation", "wall_clock"):
        raise ValueError("metadata time_basis must be 'simulation' or 'wall_clock'")
    start_value = meta.get("simulation_start", meta.get("start"))
    horizon_value = meta.get("simulation_horizon", meta.get("horizon"))
    if meta.get("simulation_start") is not None and meta.get("start") is not None and _time(meta["simulation_start"]) != _time(meta["start"]):
        raise ValueError("metadata start and simulation_start disagree")
    if meta.get("simulation_horizon") is not None and meta.get("horizon") is not None and _time(meta["simulation_horizon"]) != _time(meta["horizon"]):
        raise ValueError("metadata horizon and simulation_horizon disagree")
    start = _time(start_value)
    horizon = _time(horizon_value)
    if horizon < start:
        raise ValueError("simulation horizon must be at or after start")
    events = log.get("events")
    if not isinstance(events, list):
        raise ValueError("events must be a JSON array")
    diagnostics: list[dict[str, Any]] = []
    normalized = []
    seen = set()
    availability_seen = {}
    for index, raw in enumerate(events):
        if not isinstance(raw, dict) or raw.get("type") not in EVENT_NAMES:
            diagnostics.append({"kind": "invalid_event", "index": index}); continue
        try:
            item = dict(raw); item["_time"] = _time(raw.get("at"))
        except (ValueError, TypeError):
            diagnostics.append({"kind": "invalid_timestamp", "index": index}); continue
        item["_index"] = index
        key = (item.get("incident_id"), item["type"], item["at"], item.get("guardian_id"))
        if key in seen:
            diagnostics.append({"kind": "duplicate_event", "index": index}); continue
        seen.add(key)
        if item["type"] in ("available", "unavailable") and item.get("guardian_id"):
            availability_key = (item["guardian_id"], item["at"])
            previous_state = availability_seen.get(availability_key)
            if (previous_state is not None and previous_state != item["type"]
                    and meta.get("source_format") != _SHARED_SOURCE_FORMAT):
                diagnostics.append({"kind": "inconsistent_availability_events", "index": index, "guardian_id": item["guardian_id"]})
            availability_seen[availability_key] = item["type"]
        if item["_time"] > horizon:
            diagnostics.append({"kind": "after_horizon", "index": index}); continue
        if item["_time"] < start:
            diagnostics.append({"kind": "before_start", "index": index}); continue
        normalized.append(item)
    normalized.sort(key=lambda e: (e["_time"], e["_index"]))
    return {**meta, "scenario_name":meta.get("scenario_name") or meta["scenario_id"],
        "policy_name":meta.get("policy_name") or meta["policy_id"], "start": start_value, "horizon": horizon_value,
        "simulation_start": start_value, "simulation_horizon": horizon_value,
        "_numeric_clock": isinstance(start_value, (int, float)) and not isinstance(start_value, bool),
        "_start": start, "_horizon": horizon}, normalized, diagnostics


def _spatial_config(
    log: dict[str, Any], bin_degrees: float, recorded_bin_degrees: float | None
) -> tuple[list[float], list[int]]:
    spatial = log.get("spatial", {})
    if not isinstance(spatial, dict):
        raise ValueError("spatial must be a JSON object")
    origin = spatial.get("origin", [0, 0])
    shape = spatial.get("shape", [10, 10])
    _validate_grid_shape(shape)
    metadata = log.get("metadata")
    if (isinstance(metadata, dict) and metadata.get("source_format") == _SHARED_SOURCE_FORMAT
            and recorded_bin_degrees is not None and bin_degrees != recorded_bin_degrees):
        _validate_grid_bounds(origin, shape, recorded_bin_degrees)
        try:
            from simulation.contracts.scenario import validate_scenario
        except ImportError as exc:
            raise ValueError("Deriving the hotspot grid requires the shared simulation contract") from exc

        scenario = validate_scenario(log.get("scenario_content"))
        reports = _reports_within_horizon(scenario, scenario["horizon_s"])
        grid = _shared_spatial_grid(reports, bin_degrees)
        return grid["origin"], grid["shape"]
    _validate_grid_bounds(origin, shape, bin_degrees)
    return origin, shape


def summarize(log: dict[str, Any], *, bin_degrees: float | None = None, bucket_minutes: int | None = None) -> dict[str, Any]:
    """Calculate lifecycle, latency, queue, waiting, trend, and hotspot metrics."""
    effective, recorded = _analysis_config(log, bin_degrees=bin_degrees, bucket_minutes=bucket_minutes)
    bin_degrees, bucket_minutes = effective["bin_degrees"], effective["bucket_minutes"]
    origin, shape = _spatial_config(log, bin_degrees, recorded.get("bin_degrees"))
    meta, events, diagnostics = validate_log(log)
    if isinstance(log.get("scenario_content"), dict):
        try:
            meta["scenario_fingerprint"] = _scenario_fingerprint(log)
            meta["scenario_fingerprint_version"] = "sha256-canonical-json-v1"
        except ValueError as exc:
            diagnostics.append({"kind":"scenario_fingerprint_unavailable", "severity":"warning", "reason":str(exc)})
    by_incident: dict[str, list[dict[str, Any]]] = defaultdict(list)
    guardians: dict[str, list[dict[str, Any]]] = defaultdict(list)
    unknown = []
    for event in events:
        iid = event.get("incident_id")
        if event["type"] in ("available", "unavailable"):
            if event.get("guardian_id"):
                guardians[event["guardian_id"]].append(event)
            else:
                diagnostics.append({"kind": "missing_responder_reference", "index": event["_index"]})
            continue
        if iid is None:
            diagnostics.append({"kind": "missing_incident_reference", "index": event["_index"]}); continue
        if event["type"] == "responder_recommended":
            diagnostics.append({"kind":"responder_recommendation_not_assignment", "index":event["_index"], "incident_id":str(iid), "severity":"info"})
        elif event["type"] == "assignment_proposed":
            diagnostics.append({"kind":"assignment_proposal_not_confirmed", "index":event["_index"], "incident_id":str(iid), "severity":"info"})
        by_incident[str(iid)].append(event)
        if event.get("guardian_id"):
            guardians[str(event["guardian_id"])].append(event)
    incidents = {}
    for iid, seq in by_incident.items():
        reports = [e for e in seq if e["type"] == "reported"]
        if not reports:
            unknown.append(iid); diagnostics.append({"kind": "unknown_incident_reference", "incident_id": iid}); continue
        report = reports[0]
        if len(reports) > 1: diagnostics.append({"kind": "duplicate_report", "incident_id": iid})
        state = {}
        assigned_choices = [e for e in seq if e["type"] == "assigned"]
        valid_assigned = [e for e in assigned_choices if e["_time"] >= report["_time"]]
        if len(assigned_choices) > 1: diagnostics.append({"kind":"duplicate_lifecycle_event", "incident_id":iid, "event":"assigned"})
        if assigned_choices and not valid_assigned: diagnostics.append({"kind":"invalid_timestamp_order", "incident_id":iid, "event":"assigned", "reason":"assignment precedes report"})
        state["assigned"] = valid_assigned[0] if valid_assigned else None
        prerequisites = {"accepted": "reported", "arrived": "engaged", "resolved": "engaged"}
        for kind in ("accepted", "arrived", "resolved"):
            choices = [e for e in seq if e["type"] == kind]
            engaged = min((item for item in (state.get("accepted"), state["assigned"]) if item is not None),
                          key=lambda item:item["_time"], default=None)
            prerequisite = report if prerequisites[kind] == "reported" else engaged
            valid = [e for e in choices if prerequisite is not None and e["_time"] >= prerequisite["_time"]]
            if len(choices) > 1: diagnostics.append({"kind": "duplicate_lifecycle_event", "incident_id": iid, "event": kind})
            if choices and not valid: diagnostics.append({"kind": "invalid_timestamp_order", "incident_id": iid, "event": kind,
                "reason": "event precedes required lifecycle event" if prerequisite else "required lifecycle event is missing"})
            state[kind] = valid[0] if valid else None
            if not valid: diagnostics.append({"kind": "missing_lifecycle_event", "incident_id": iid, "event": kind, "censored_at": meta["horizon"]})
        assignment = min((item for item in (state["assigned"], state["accepted"]) if item is not None),
                         key=lambda item:item["_time"], default=None)
        incidents[iid] = {"id": iid, "report": report, **state, "assignment":assignment,
            "priority": str(report.get("priority", "unspecified")), "lat": report.get("latitude"), "lon": report.get("longitude"),
            "zone": str(report.get("zone", "unassigned"))}
    rows = list(incidents.values())
    horizon = meta["_horizon"]
    report_accept = [(x["accepted"]["_time"] - x["report"]["_time"]).total_seconds() for x in rows if x["accepted"]]
    report_assignment = [(x["assigned"]["_time"] - x["report"]["_time"]).total_seconds() for x in rows if x["assigned"]]
    report_arrival = [(x["arrived"]["_time"] - x["report"]["_time"]).total_seconds() for x in rows if x["arrived"]]
    resolved = sum(bool(x["resolved"]) for x in rows)
    statuses = Counter()
    for x in rows:
        if x["resolved"]: status = "resolved"
        elif x["arrived"]: status = "arrived_unresolved"
        elif x["accepted"]: status = "accepted_not_arrived"
        elif x["assigned"]: status = "assigned_not_arrived"
        else: status = "waiting_for_acceptance"
        statuses[status] += 1
        if x["report"]["_time"] > horizon: diagnostics.append({"kind": "report_after_horizon", "incident_id": x["id"]})
    hot = Counter()
    for x in rows:
        if x["lat"] is None or x["lon"] is None: continue
        try:
            latitude, longitude = float(x["lat"]), float(x["lon"])
        except (OverflowError, TypeError, ValueError):
            diagnostics.append({"kind": "invalid_location", "incident_id": x["id"]}); continue
        if not math.isfinite(latitude) or not math.isfinite(longitude) or not -90 <= latitude <= 90 or not -180 <= longitude <= 180:
            diagnostics.append({"kind": "invalid_location", "incident_id": x["id"]}); continue
        cell_row = math.floor((latitude - origin[0]) / bin_degrees)
        cell_col = math.floor((longitude - origin[1]) / bin_degrees)
        if 0 <= cell_row < shape[0] and 0 <= cell_col < shape[1]: hot[(cell_row, cell_col)] += 1
        else: diagnostics.append({"kind": "location_outside_grid", "incident_id": x["id"]})
    hotspots = [{"row": r, "column": c, "south": origin[0]+r*bin_degrees, "west": origin[1]+c*bin_degrees,
                 "north": origin[0]+(r+1)*bin_degrees, "east": origin[1]+(c+1)*bin_degrees, "incident_count": hot[(r,c)]}
                for r in range(shape[0]) for c in range(shape[1])]
    start = meta["_start"]
    bucket = timedelta(minutes=bucket_minutes)
    count = max(1, math.ceil((horizon-start).total_seconds()/bucket.total_seconds()))
    trends = []
    for n in range(count):
        end = min(start+(n+1)*bucket, horizon)
        in_bucket = lambda x, field: x[field] is not None and start+n*bucket <= x[field]["_time"] < end or (
            x[field] is not None and n == count-1 and x[field]["_time"] == end)
        engagement = lambda x: min((event["_time"] for event in (x["accepted"], x["assigned"]) if event is not None), default=None)
        active_queue = sum(x["report"]["_time"] <= end and (engagement(x) is None or engagement(x) > end) for x in rows if x["report"]["_time"] <= end)
        trends.append({"start": _time_output(start+n*bucket,meta["_numeric_clock"]), "end": _time_output(end,meta["_numeric_clock"]),
            "reports": sum(in_bucket(x,"report") for x in rows), "accepted": sum(in_bucket(x,"accepted") for x in rows),
            "assigned": sum(in_bucket(x,"assigned") for x in rows),
            "arrived": sum(in_bucket(x,"arrived") for x in rows), "resolved": sum(in_bucket(x,"resolved") for x in rows), "queue_length": active_queue})
    waits = defaultdict(list); wait_counts = Counter()
    for x in rows:
        key = (x["priority"], x["zone"])
        if x["accepted"]: wait_counts[(key,"accepted")] += 1
        if x["assigned"]: wait_counts[(key,"assigned")] += 1
        if x["assignment"]:
            waits[key].append((x["assignment"]["_time"]-x["report"]["_time"]).total_seconds())
        else: wait_counts[(key,"waiting")] += 1
    wait_summaries = []
    for key in sorted(set(waits) | {k for k,_ in wait_counts}):
        vals = waits[key]
        wait_summaries.append({"priority": key[0], "zone": key[1], "incident_count": sum(1 for x in rows if (x["priority"],x["zone"])==key),
            "accepted": wait_counts[(key,"accepted")], "assigned":wait_counts[(key,"assigned")], "still_waiting": wait_counts[(key,"waiting")], "completed_wait_mean_seconds": mean(vals) if vals else None,
            "completed_wait_median_seconds": median(vals) if vals else None, "completed_wait_max_seconds": max(vals) if vals else None})
    incident_details = [{"incident_id": x["id"], "category": x["report"].get("category"),
        "priority": x["priority"], "zone": x["zone"], "reported_at": _time_output(x["report"]["_time"],meta["_numeric_clock"])}
        for x in rows]
    responders = log.get("responders")
    roster = responders.get("ids", []) if isinstance(responders, dict) else []
    if not isinstance(roster, list) or any(not isinstance(value, str) or not value.strip() for value in roster):
        raise ValueError("responders.ids must be an array of non-empty string identifiers")
    if len(roster) != len(set(roster)):
        raise ValueError("responders.ids must contain unique identifiers")
    if responders is None:
        diagnostics.append({"kind": "responder_roster_unavailable", "severity": "warning"})
    elif not isinstance(responders, dict) or responders.get("capacity_unit") != "individual_guardians":
        raise ValueError("responders must declare ids and capacity_unit='individual_guardians'")
    roster_declared = isinstance(responders, dict)
    known = set(roster)
    initial_availability = responders.get("initial_availability") if isinstance(responders, dict) else None
    if initial_availability is not None:
        if (not isinstance(initial_availability, dict)
                or set(initial_availability) - known
                or any(type(value) is not bool for value in initial_availability.values())):
            raise ValueError("responders.initial_availability must map known responder IDs to booleans")
    for guardian in guardians:
        if roster_declared and guardian not in known:
            diagnostics.append({"kind": "unknown_responder_reference", "guardian_id": guardian})
    workload = []
    workload_ids = sorted(known | set(guardians))
    missing_assignment_refs = [x["id"] for x in rows if x["assignment"] and not x["assignment"].get("guardian_id")]
    for incident_id in missing_assignment_refs:
        incident = next(item for item in rows if item["id"] == incident_id)
        diagnostics.append({"kind": "missing_responder_reference", "incident_id": incident_id,
                            "event": incident["assignment"]["type"]})
    for guardian in workload_ids:
        assigned = [x for x in rows if x["assignment"] and str(x["assignment"].get("guardian_id")) == guardian]
        explicit_accepted = [x for x in rows if x["accepted"] and str(x["accepted"].get("guardian_id")) == guardian]
        explicit_assigned = [x for x in rows if x["assigned"] and str(x["assigned"].get("guardian_id")) == guardian]
        completed = [x for x in assigned if x["resolved"] and str(x["resolved"].get("guardian_id")) == guardian]
        assignment_durations = [(x["resolved"]["_time"]-x["assignment"]["_time"]).total_seconds()
            for x in completed if x["resolved"]["_time"] >= x["assignment"]["_time"]]
        activity = [e for seq in by_incident.values() for e in seq if str(e.get("guardian_id")) == guardian]
        activity.extend(e for e in guardians.get(guardian, []) if e["type"] in ("available", "unavailable"))
        workload.append({"guardian_id": guardian, "incidents_handled": len({x["id"] for x in assigned}),
            "accepted_assignments": len({x["id"] for x in explicit_accepted}),
            "assigned_assignments": len({x["id"] for x in explicit_assigned}),
            "confirmed_assignments": len({x["id"] for x in assigned}), "completed_assignments": len({x["id"] for x in completed}),
            "outstanding_assignments": len({x["id"] for x in assigned if x not in completed}),
            "completed_assignment_duration": _duration(assignment_durations),
            "activity_event_counts": {kind: sum(e["type"] == kind for e in activity) for kind in ("assigned", "accepted", "arrived", "resolved", "available", "unavailable")}})
    capacity_events = sorted((e for values in guardians.values() for e in values if e["type"] in ("available", "unavailable")),
        key=lambda e: (e["_time"], e["_index"]))
    capacity_states = {}
    capacity_timeline = []
    if roster_declared:
        initial = dict(initial_availability or {})
        for event in capacity_events:
            if (event["guardian_id"] in known and event["guardian_id"] not in initial
                    and event["_time"] == meta["_start"]):
                initial[event["guardian_id"]] = event["type"] == "available"
        capacity_complete = set(initial) == known
        capacity_states = dict(initial)
        next_event = 0
        for trend in trends:
            stamp = _time(trend["end"])
            while next_event < len(capacity_events) and capacity_events[next_event]["_time"] <= stamp:
                event = capacity_events[next_event]
                if event["guardian_id"] in known:
                    capacity_states[event["guardian_id"]] = event["type"] == "available"
                next_event += 1
            unknown_count = len(known - set(capacity_states))
            active_demand = sum(x["report"]["_time"] <= stamp and (x["resolved"] is None or x["resolved"]["_time"] > stamp) for x in rows)
            available_count = sum(capacity_states.values()) if not unknown_count else None
            trend.update({"available_responders": available_count,
                "busy_responders": sum(not value for value in capacity_states.values()) if not unknown_count else None,
                "unknown_availability_count": unknown_count, "open_incident_demand": active_demand,
                "demand_to_capacity_ratio": active_demand / available_count if responders.get("one_guardian_per_incident") is True and available_count else None})
            capacity_timeline.append({"at": _time_output(stamp,meta["_numeric_clock"]), "total_responders": len(known),
                "available_responders": available_count,
                "busy_responders": sum(not value for value in capacity_states.values()) if not unknown_count else None,
                "unknown_availability_count": unknown_count, "open_incident_demand": active_demand,
                "demand_to_capacity_ratio": trend["demand_to_capacity_ratio"]})
    else:
        capacity_complete = False
    assignment_intervals = []
    for x in rows:
        if x["assignment"] and x["assignment"].get("guardian_id"):
            end = x["resolved"]["_time"] if x["resolved"] else horizon
            assignment_intervals.append((x["assignment"]["_time"], end, str(x["assignment"]["guardian_id"]), x["id"], x["resolved"] is None))
            for transition in (x["arrived"], x["resolved"]):
                if transition and transition.get("guardian_id") and str(transition["guardian_id"]) != str(x["assignment"]["guardian_id"]):
                    diagnostics.append({"kind": "responder_assignment_mismatch", "incident_id": x["id"], "assignment_guardian_id": str(x["assignment"]["guardian_id"]), "event_guardian_id": str(transition["guardian_id"])})
    peak_concurrent = {guardian: 0 for guardian in workload_ids}
    for guardian in workload_ids:
        points = [(start, 1) for start, end, owner, _, _ in assignment_intervals if owner == guardian]
        points += [(end, -1) for start, end, owner, _, _ in assignment_intervals if owner == guardian]
        concurrent = 0
        for _, change in sorted(points, key=lambda point: (point[0], point[1])):
            concurrent += change
            peak_concurrent[guardian] = max(peak_concurrent[guardian], concurrent)
    for item in workload:
        item["peak_concurrent_assignments"] = peak_concurrent[item["guardian_id"]]
    for point in capacity_timeline:
        stamp = _time(point["at"])
        point["active_assignments"] = sum(start <= stamp and (stamp < end or censored and stamp == end)
            for start,end,_,_,censored in assignment_intervals)
    for trend in trends:
        stamp = _time(trend["end"])
        trend["active_assignments"] = sum(start <= stamp and (stamp < end or censored and stamp == end)
            for start,end,_,_,censored in assignment_intervals)
    return {"schema_version": "1.0", "synthetic": True, "label": SYNTHETIC_LABEL,
        "metadata": {k:v for k,v in meta.items() if not k.startswith("_") and k not in ("start", "horizon")}, "configuration": {"bin_degrees": bin_degrees, "spatial_origin": origin,
            "spatial_shape": shape, "bucket_minutes": bucket_minutes}, "horizon": meta["horizon"],
        "incidents": {"reported": len(rows), "accepted": sum(x["accepted"] is not None for x in rows),
            "assigned": sum(x["assigned"] is not None for x in rows),
            "arrived": sum(x["arrived"] is not None for x in rows), "resolved": resolved, "unresolved": len(rows)-resolved, "statuses": dict(statuses),
            "accepted_not_arrived": statuses["accepted_not_arrived"], "arrived_not_resolved": statuses["arrived_unresolved"],
            "assigned_not_arrived":statuses["assigned_not_arrived"],
            "waiting_for_acceptance": statuses["waiting_for_acceptance"]},
        "report_to_accept": {**_duration(report_accept), "eligible": len(rows), "without_acceptance": len(rows)-len(report_accept), "unit": "seconds"},
        "report_to_assignment": {**_duration(report_assignment), "eligible": len(rows), "without_assignment": len(rows)-len(report_assignment), "unit": "seconds"},
        "report_to_arrival": {**_duration(report_arrival), "eligible": len(rows), "without_arrival": len(rows)-len(report_arrival), "unit": "seconds"},
        "waiting_by_priority_zone": wait_summaries, "incident_details": incident_details,
        "guardian_workload": {"available": bool(workload), "guardians": workload,
            "definitions": {"accepted_assignments": "Distinct incident IDs with an explicit accepted event attributed to this Guardian.",
                "assigned_assignments": "Distinct incident IDs with a confirmed assigned event attributed to this Guardian.",
                "confirmed_assignments": "Distinct incident IDs whose earliest confirmed assignment or acceptance is attributed to this Guardian.",
                "completed_assignments": "Confirmed assignments with a valid resolved event attributed to the same Guardian.",
                "outstanding_assignments": "Confirmed assignments unresolved by the simulation horizon.",
                "duration": "Resolved timestamp minus earliest confirmed assignment/acceptance; incomplete assignments are excluded and counted outstanding."}},
        "queue": {"mean_length": mean([item["queue_length"] for item in trends]) if trends else None,
            "peak_length": max([item["queue_length"] for item in trends], default=0),
            "horizon_end_length": trends[-1]["queue_length"] if trends else 0,
            "definition": "Reported incidents without a confirmed assignment or acceptance at each time bucket end."},
        "responder_capacity": {"available": roster_declared and capacity_complete, "capacity_unit": "individual_guardians" if roster_declared else None,
            "total_responders": len(roster) if roster_declared else None, "availability_timeline": capacity_timeline,
            "demand_to_capacity_ratio_available": bool(roster_declared and responders.get("one_guardian_per_incident") is True and capacity_complete),
            "limitation": "Requires a complete responder roster and an availability snapshot at simulation start. Demand ratios are emitted only when the run explicitly declares one Guardian per incident."},
        "hotspots": hotspots, "trends": trends, "diagnostics": diagnostics, "unknown_incident_references": unknown}


def _write_csv(path: Path, rows: list[dict[str, Any]], columns: list[str] | None = None) -> None:
    keys = list(rows[0]) if rows else (columns or [])
    with path.open("w", newline="", encoding="utf-8") as stream:
        writer = csv.DictWriter(stream, fieldnames=keys); writer.writeheader(); writer.writerows(rows)


def _chart(path: Path, title: str, rows: list[dict[str, Any]], fields: list[tuple[str,str]], context: str = "") -> None:
    width, height, left, top = 900, 440, 70, 80
    max_value = max([float(r.get(k,0) or 0) for r in rows for k,_ in fields] + [1])
    colors = ["#1f77b4", "#e45756", "#54a24b", "#f2cf5b", "#b279a2"]
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}">',
        f'<rect width="100%" height="100%" fill="white"/><text x="{width/2}" y="25" text-anchor="middle" font-size="13">{escape(SYNTHETIC_LABEL)}</text>',
        f'<text x="{width/2}" y="54" text-anchor="middle" font-size="20">{escape(title)}</text>',
        f'<text x="{width/2}" y="73" text-anchor="middle" font-size="11">{escape(context)}</text>',
        f'<path d="M{left} {top}V{height-55}H{width-25}" fill="none" stroke="#333"/>']
    for i,(key,label) in enumerate(fields):
        pts=[]
        for j,row in enumerate(rows):
            x=left+(width-left-45)*(j/max(1,len(rows)-1)); y=height-55-(height-top-90)*float(row.get(key,0) or 0)/max_value
            pts.append(f"{x:.1f},{y:.1f}")
        parts.append(f'<polyline fill="none" stroke="{colors[i%len(colors)]}" stroke-width="2" points="{" ".join(pts)}"/>')
        parts.append(f'<text x="{left+i*170}" y="{height-22}" fill="{colors[i%len(colors)]}" font-size="13">{escape(label)}</text>')
    parts.extend([f'<text x="{width/2}" y="{height-3}" text-anchor="middle" font-size="12">Time bucket</text>', '</svg>'])
    path.write_text("\n".join(parts), encoding="utf-8")


def _heatmap(path: Path, report: dict[str, Any]) -> None:
    grid=report["configuration"]; cells=report["hotspots"]
    rows,cols=grid["spatial_shape"]; size=36; left=84; top=90
    maximum=max([c["incident_count"] for c in cells]+[1])
    parts=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{left+cols*size+30}" height="{top+rows*size+62}">',
        '<rect width="100%" height="100%" fill="white"/>',
        f'<text x="{left+cols*size/2}" y="24" text-anchor="middle" font-size="12">{SYNTHETIC_LABEL}</text>',
        f'<text x="{left+cols*size/2}" y="54" text-anchor="middle" font-size="19">Synthetic incident hotspot grid</text>',
        f'<text x="{left+cols*size/2}" y="72" text-anchor="middle" font-size="11">Scenario {escape(str(report["metadata"]["scenario_name"]))}; seed {report["metadata"]["seed"]}; policy {escape(str(report["metadata"]["policy_name"]))}; horizon {escape(str(report["horizon"]))}</text>']
    for cell in cells:
        x=left+cell["column"]*size; y=top+(rows-1-cell["row"])*size; value=cell["incident_count"]
        intensity=value/maximum
        color=f"#{255:02x}{int(245-150*intensity):02x}{int(245-200*intensity):02x}"
        parts.append(f'<rect x="{x}" y="{y}" width="{size}" height="{size}" fill="{color}" stroke="#777"/>')
        parts.append(f'<text x="{x+size/2}" y="{y+size/2+5}" text-anchor="middle" font-size="13">{value}</text>')
    for col in range(cols):
        parts.append(f'<text x="{left+col*size+size/2}" y="{top+rows*size+11}" text-anchor="middle" font-size="9">{grid["spatial_origin"][1]+col*grid["bin_degrees"]:.3f}</text>')
    for row in range(rows):
        parts.append(f'<text x="{left-5}" y="{top+(rows-row-1)*size+size/2+3}" text-anchor="end" font-size="9">{grid["spatial_origin"][0]+row*grid["bin_degrees"]:.3f}</text>')
    parts.extend([f'<text x="{left+cols*size/2}" y="{top+rows*size+23}" text-anchor="middle" font-size="13">Longitude (degrees east)</text>',
        f'<text x="{left-8}" y="{top+rows*size/2}" text-anchor="middle" font-size="13" transform="rotate(-90 {left-8} {top+rows*size/2})">Latitude (degrees north)</text>',
        f'<text x="{left}" y="{top+rows*size+43}" font-size="11">Count scale: 0 to {maximum}; cell size {grid["bin_degrees"]}°; origin {grid["spatial_origin"]}</text>',
        '</svg>'])
    path.write_text("\n".join(parts),encoding="utf-8")


def export_run(log: dict[str, Any], output: Path, *, bin_degrees: float | None = None, bucket_minutes: int | None = None) -> dict[str, Any]:
    """Write stable JSON, CSV tables, and offline SVG charts for one run."""
    report=summarize(log, bin_degrees=bin_degrees, bucket_minutes=bucket_minutes)
    output.mkdir(parents=True, exist_ok=True)
    spatial = log.get("spatial")
    if report["metadata"].get("source_format") == _SHARED_SOURCE_FORMAT:
        configuration = report["configuration"]
        spatial = {"origin": configuration["spatial_origin"], "shape": configuration["spatial_shape"]}
    manifest={"schema_version":log["schema_version"],"synthetic":True,"source":log.get("metadata",{}).get("source_format","event_log"),
        "metadata_complete":True,"metadata":report["metadata"],"analysis":report["configuration"],
        "spatial":spatial,"responders":log.get("responders")}
    (output/"metadata.json").write_text(json.dumps(manifest,indent=2,allow_nan=False)+"\n",encoding="utf-8")
    (output/"summary.json").write_text(json.dumps(report,indent=2,allow_nan=False)+"\n",encoding="utf-8")
    _write_csv(output/"hotspot_counts.csv",report["hotspots"],["row","column","south","west","north","east","incident_count"])
    _write_csv(output/"incident_trends.csv",report["trends"],["start","end","reports","assigned","accepted","arrived","resolved","queue_length","available_responders","busy_responders","unknown_availability_count","open_incident_demand","active_assignments","demand_to_capacity_ratio"])
    _write_csv(output/"waiting_by_priority_zone.csv",report["waiting_by_priority_zone"],["priority","zone","incident_count","accepted","assigned","still_waiting","completed_wait_mean_seconds","completed_wait_median_seconds","completed_wait_max_seconds"])
    _write_csv(output/"incident_details.csv",report["incident_details"],["incident_id","category","priority","zone","reported_at"])
    guardian_rows = []
    for item in report["guardian_workload"]["guardians"]:
        duration = item["completed_assignment_duration"]
        guardian_rows.append({"guardian_id": item["guardian_id"], "incidents_handled": item["incidents_handled"],
            "accepted_assignments": item["accepted_assignments"], "completed_assignments": item["completed_assignments"],
            "assigned_assignments":item["assigned_assignments"], "confirmed_assignments":item["confirmed_assignments"],
            "outstanding_assignments": item["outstanding_assignments"], "peak_concurrent_assignments": item["peak_concurrent_assignments"],
            "completed_duration_count": duration["count"], "completed_duration_mean_seconds": duration["mean_seconds"],
            "completed_duration_median_seconds": duration["median_seconds"], "completed_duration_p90_seconds": duration["p90_seconds"],
            **{f"{name}_events": count for name,count in item["activity_event_counts"].items()}})
    _write_csv(output/"guardian_workload.csv",guardian_rows,["guardian_id","incidents_handled","assigned_assignments","accepted_assignments","confirmed_assignments","completed_assignments","outstanding_assignments","peak_concurrent_assignments","completed_duration_count","completed_duration_mean_seconds","completed_duration_median_seconds","completed_duration_p90_seconds","assigned_events","accepted_events","arrived_events","resolved_events","available_events","unavailable_events"])
    _heatmap(output/"hotspot_heatmap.svg",report)
    context=f'Scenario {report["metadata"]["scenario_name"]}; seed {report["metadata"]["seed"]}; policy {report["metadata"]["policy_name"]}; horizon {report["horizon"]}'
    clock_label="simulated time" if report["metadata"]["time_basis"]=="simulation" else "wall-clock replay time"
    _chart(output/"incident_trends.svg",f"Incident events over {clock_label}",report["trends"],[("reports","Reported"),("assigned","Assigned"),("accepted","Accepted"),("arrived","Arrived"),("resolved","Resolved")],context)
    _chart(output/"queue_trends.svg",f"Incidents waiting for confirmed assignment or acceptance over {clock_label}",report["trends"],[("queue_length","Waiting for assignment or acceptance")],context)
    if report["responder_capacity"]["available"]:
        _chart(output/"responder_demand.svg",f"Open incident demand and available Guardians over {clock_label}",report["trends"],
            [("open_incident_demand","Open incident demand (incidents)"),("available_responders","Available Guardians (people)")],context)
    return report


def compare_runs(first: dict[str, Any], second: dict[str, Any], *, bin_degrees: float | None=None, bucket_minutes: int | None=None) -> dict[str, Any]:
    """Compare paired runs only when metadata and analysis configuration match."""
    first_meta = first.get("metadata", {})
    second_meta = second.get("metadata", {})
    first_shared = isinstance(first_meta, dict) and first_meta.get("source_format") == _SHARED_SOURCE_FORMAT
    second_shared = isinstance(second_meta, dict) and second_meta.get("source_format") == _SHARED_SOURCE_FORMAT
    first_event_version = first_meta.get("event_schema_version") if isinstance(first_meta, dict) else None
    second_event_version = second_meta.get("event_schema_version") if isinstance(second_meta, dict) else None
    if first_shared or second_shared or first_event_version is not None or second_event_version is not None:
        if not (first_shared and second_shared):
            if first_shared or second_shared:
                raise ValueError("Paired comparison requires matching event_schema_version for shared simulation runs")
        try:
            from simulation.contracts.manifest import EVENT_VERSION
        except ImportError as exc:
            raise ValueError("Validating event_schema_version requires the shared simulation contract") from exc
        if (type(first_event_version) is not int or type(second_event_version) is not int or
                first_event_version != EVENT_VERSION or second_event_version != EVENT_VERSION):
            raise ValueError("Paired comparison requires both supported event_schema_version values")
        if first_event_version != second_event_version:
            raise ValueError("Paired comparison requires matching event_schema_version")
    _analysis_config({}, bin_degrees=bin_degrees, bucket_minutes=bucket_minutes)
    _, first_recorded = _analysis_config(first)
    _, second_recorded = _analysis_config(second)
    for key in set(first_recorded) & set(second_recorded):
        if first_recorded[key] != second_recorded[key]:
            raise ValueError(f"Paired comparison requires matching recorded analysis.{key}")
    options = {"bin_degrees":bin_degrees, "bucket_minutes":bucket_minutes}
    effective = {}
    for key in ("bin_degrees", "bucket_minutes"):
        left, right = first_recorded.get(key), second_recorded.get(key)
        if left is not None and right is not None:
            if options[key] is not None and options[key] != left:
                raise ValueError(f"CLI {key} cannot override recorded analysis settings")
            effective[key] = left
        elif options[key] is not None:
            recorded = left if left is not None else right
            if recorded is not None and recorded != options[key]:
                raise ValueError(f"CLI {key} cannot conceal a recorded analysis mismatch")
            effective[key] = options[key]
        else:
            raise ValueError("Paired comparison requires time-window configuration in both logs or explicit shared options")
    for log, recorded in ((first, first_recorded), (second, second_recorded)):
        _spatial_config(log, effective["bin_degrees"], recorded.get("bin_degrees"))
    a=summarize(first,bin_degrees=effective["bin_degrees"],bucket_minutes=effective["bucket_minutes"])
    b=summarize(second,bin_degrees=effective["bin_degrees"],bucket_minutes=effective["bucket_minutes"])
    if a["metadata"]["time_basis"] != "simulation" or b["metadata"]["time_basis"] != "simulation":
        raise ValueError("Paired policy comparisons require simulation-clock event times")
    if first.get("schema_version") != second.get("schema_version"):
        raise ValueError("Paired comparison requires matching event-log schema versions")
    for key in ("scenario_id","seed","time_unit","time_basis"):
        if a["metadata"].get(key)!=b["metadata"].get(key): raise ValueError(f"Paired comparison requires matching {key}")
    for key in ("simulation_start", "simulation_horizon"):
        if _time(a["metadata"][key]) != _time(b["metadata"][key]):
            raise ValueError(f"Paired comparison requires matching {key}")
    scenario_fingerprint = _scenario_fingerprint(first)
    if scenario_fingerprint != _scenario_fingerprint(second):
        raise ValueError("Paired comparison requires identical validated scenario content")
    if a["configuration"]!=b["configuration"]: raise ValueError("Paired comparison requires identical spatial and time-window configuration")
    if a["metadata"].get("policy_id")==b["metadata"].get("policy_id"): raise ValueError("Comparison requires two distinct policy identifiers")
    deltas={}
    paths=[("incidents",key) for key in ("reported","assigned","accepted","arrived","resolved","unresolved")]
    paths += [(section,key) for section in ("report_to_accept","report_to_assignment","report_to_arrival") for key in ("count","mean_seconds","median_seconds","p90_seconds")]
    paths += [("queue",key) for key in ("mean_length","peak_length","horizon_end_length")]
    for section,key in paths:
        av=a[section].get(key); bv=b[section].get(key)
        deltas[f"{section}.{key}"]=bv-av if av is not None and bv is not None else None
    first_wait = {(x["priority"],x["zone"]):x for x in a["waiting_by_priority_zone"]}
    second_wait = {(x["priority"],x["zone"]):x for x in b["waiting_by_priority_zone"]}
    waiting_differences=[]
    for group in sorted(set(first_wait)|set(second_wait)):
        left=first_wait.get(group,{}); right=second_wait.get(group,{})
        row={"priority":group[0],"zone":group[1]}
        count_fields={"incident_count","accepted","assigned","still_waiting"}
        for key in ("incident_count","accepted","assigned","still_waiting","completed_wait_mean_seconds","completed_wait_median_seconds","completed_wait_max_seconds"):
            av=left.get(key,0 if key in count_fields else None); bv=right.get(key,0 if key in count_fields else None)
            row[key]=bv-av if av is not None and bv is not None else None
        waiting_differences.append(row)
    hotspot_differences=[]
    for left,right in zip(a["hotspots"],b["hotspots"]):
        hotspot_differences.append({"row":left["row"],"column":left["column"],
            "first_count":left["incident_count"],"second_count":right["incident_count"],
            "difference":right["incident_count"]-left["incident_count"]})
    capacity_differences=[]
    for left,right in zip(a["responder_capacity"]["availability_timeline"],b["responder_capacity"]["availability_timeline"]):
        row={"at":left["at"]}
        for key in ("available_responders","busy_responders","open_incident_demand","active_assignments","demand_to_capacity_ratio"):
            av=left.get(key); bv=right.get(key); row[key]=bv-av if av is not None and bv is not None else None
        capacity_differences.append(row)
    return {"schema_version":"1.0","synthetic":True,"label":SYNTHETIC_LABEL,"paired":True,
        "scenario_id":a["metadata"]["scenario_id"],"scenario_name":a["metadata"]["scenario_name"],
        "scenario_fingerprint":scenario_fingerprint,
        "seed":a["metadata"]["seed"],"start":a["metadata"]["simulation_start"],"horizon":a["metadata"]["simulation_horizon"],
        "simulation_start":a["metadata"]["simulation_start"],"simulation_horizon":a["metadata"]["simulation_horizon"],"time_unit":a["metadata"]["time_unit"],
        "policies":{a["metadata"]["policy_id"]:a,b["metadata"]["policy_id"]:b},
        "differences_second_minus_first":deltas,"waiting_group_differences":waiting_differences,
        "hotspot_differences":hotspot_differences,"responder_capacity_differences":capacity_differences}
