# Synthetic simulation exports

The exporter reads a versioned event log and derives reports from recorded lifecycle events. It does not run or alter a simulation. Repository inspection found no scenario runner, simulation clock, policy selector, seeded RNG, or saved simulation-run artifact. The staff replay is a wall-clock, one-incident diagnostic flow; it does not represent a reproducible policy simulation. As a result, run metadata must currently come from the event-log producer. The exporter validates and preserves it, but does not invent it.

## Reproduce

From the repository root, with Python 3.11 or later:

```bash
PYTHONPATH=backend python backend/export_simulation.py backend/tests/fixtures/simulation_event_log.json simulation-exports/run-fixture
```

Pair two runs generated from the same scenario, seed, simulated start/horizon, spatial grid, time unit, event-log schema, and bucket configuration:

```bash
PYTHONPATH=backend python backend/export_simulation.py local.json simulation-exports/paired --compare coordinated.json
```

Optional single-run analysis settings default to a 0.01 degree grid and 60 minute buckets. Paired files should include matching `analysis` settings; matching explicit CLI options can supply them when absent. Comparison rejects missing required run metadata and mismatching scenario, seed, start, horizon, time unit, time basis, schema, policy ID, spatial grid, or time window. Paired policy runs must use simulation-clock timestamps. Policy IDs must differ; their names remain visible in the result. It never assumes filename similarity implies a match.

## Input format

Input is UTF-8 JSON with `schema_version: "1.0"`, `metadata` (`run_id`, `scenario_id`, `scenario_name`, integer `seed`, `policy_id`, `policy_name`, ISO-8601 `simulation_start` and `simulation_horizon`, `time_unit: "seconds"`, and `time_basis: "simulation"` or `"wall_clock"`), optional `analysis` (`bin_degrees`, `bucket_minutes`), optional `spatial` (`origin: [latitude, longitude]`, `shape: [rows, columns]`), optional `responders`, and an `events` array. Legacy `start`/`horizon` names are accepted as aliases, but outputs use the canonical names. The current contract rejects incomplete metadata for a run export rather than treating it as reproducible. Paired comparisons require `time_basis: "simulation"`. Supported events are `reported`, `accepted`, `arrived`, `resolved`, `assigned`, `available`, and `unavailable`. Incident events include `incident_id` and `at`; reports should also include `priority`, `zone`, `latitude`, and `longitude`. Assignment lifecycle events should include `guardian_id`. `responders` declares a roster with `capacity_unit: "individual_guardians"`; availability needs explicit `available` or `unavailable` events at simulation start for every listed Guardian. It can declare `one_guardian_per_incident: true` only when that scenario rule is actually enforced. Timestamps with no offset are interpreted as UTC; output is UTC. Unknown fields are ignored. The sample fixture is hand-checkable and synthetic.

## Metrics and interpretation

- Report-to-accept is the first accepted time minus first report time. Report-to-arrival is the first arrival minus first report time. Only completed, nonnegative intervals enter mean, median, and nearest-rank p90. `eligible` is the number reported; missing acceptances/arrivals are separately counted as right-censored at the declared horizon and receive no invented duration.
- The horizon is the metadata timestamp. End-of-horizon categories are mutually exclusive: resolved; arrived but unresolved; accepted but not arrived; waiting for acceptance. Accepted/unresolved counts are also exposed as named convenience counts. Duplicate lifecycle records and invalid ordering are diagnosed; first valid event wins. Duplicate reports, unknown incident references, invalid events/timestamps, after-horizon events, and out-of-grid locations are diagnostics. Defective records remain represented when a valid report exists.
- Waiting means elapsed time from report to first valid acceptance. Completed waits have summary statistics grouped by report priority and zone; not-yet-accepted reports are counted as still waiting at the horizon. These group totals are per priority/zone pair.
- Queue length is the number of reported incidents not yet accepted at each bucket end. The time series counts event occurrences in half-open windows `[start, end)`, with events exactly at the final horizon included in the last bucket. Windows anchor to metadata start and the final bucket ends at the horizon, so paired policy windows remain identical even if their first report times differ.
- Hotspots use a deterministic latitude/longitude degree grid. Origin is the southwest corner; rows increase north and columns east. Defaults are origin `(0,0)`, shape `10×10`, cell size `0.01°`. This is a simple coordinate grid, not an equal-area projection; a degree has different ground distance by latitude. No street-level precision is implied. All cells, including zero counts, are exported.
- The application's Guardian is an individual approved responder profile with an `is_available` state. Accepting an incident sets the profile unavailable; completing it sets the profile available. Each incident stores at most one assigned Guardian. The API and response service do not consistently enforce one active assignment per Guardian, so incident-to-Guardian demand ratios require an explicit scenario declaration and are not inferred from the application model alone.
- Guardian summaries count distinct accepted incident assignments, completed assignments attributed to the same Guardian, outstanding accepted assignments, accepted-to-resolved duration for completed work, peak concurrent assignments from those intervals, and separately labeled activity-event counts. Incomplete assignments are excluded from duration statistics and counted outstanding. These are assignment records and event activity, not effort-hours.
- Responder capacity requires an explicit roster plus availability snapshots at start. Bucket-end counts include total, available, busy, unknown availability, open incident demand, active assignments, and an optional demand/capacity ratio only when the event log explicitly declares one Guardian per incident. Missing roster or snapshots produce `null` counts, not zero. Demand and available Guardian counts can still be plotted as separate units when complete.
- Missing Guardian references, references outside a supplied roster, and unavailable roster data are structured diagnostics. Missing values remain null in JSON; JSON serialization disallows NaN/Infinity.

## Outputs

A single run writes `metadata.json`, `summary.json`, hotspot, trend, waiting, and Guardian CSV files, plus offline SVG incident and queue charts. A responder-demand chart is produced only when the roster and start availability snapshots are complete. Every chart carries the required synthetic-data notice and run context. A paired comparison writes its own `metadata.json`, `comparison_summary.json`, metric, hotspot, waiting, and capacity CSVs, plus policy trend charts. Differences are second policy minus first; unavailable differences remain blank/null.

The event-log and report schema are version `1.0`; each summary includes the synthetic marker, scenario and policy metadata, seed, time bounds and units, spatial/time configuration, lifecycle counts, latency denominators, waiting summaries, capacity availability, Guardian assignment metrics, all grid cells, trends, and diagnostics. Outputs are deterministic for identical input and options.

## Integration status

`services.simulation_export.replay_records_to_log` adapts persisted synthetic incidents and replay records. It maps report/accept/arrival/close records and recorded busy/available transitions; failed and route-unavailable records do not become lifecycle transitions. The adapter marks its timestamps `time_basis: "wall_clock"`; paired comparisons reject this basis. The caller must still supply scenario, random seed, policy, and an observation interval because `ReplayExecution` stores only database start/completion timestamps, not simulation metadata. These wall-clock timestamps must not be relabeled as simulation time. The replay also lacks a full historical Guardian roster and start-time availability snapshots, so its records alone do not support population capacity metrics or a valid paired policy comparison. No actual demand/capacity ratio is claimed for this adapter.

No current command creates simulation-run metadata automatically. The repository has no simulation runner, seeded random source, scenario selector, or policy selection path to instrument. When such a runner is added, it should capture the actual scenario config, generated seed, policy identifier, time unit, spatial/time config, and simulation-clock boundaries at run creation/finalization. Until then, use the fixture as the reproducible exporter example; do not use the staff replay as a policy benchmark.

Run focused tests with `PYTHONPATH=backend python -m unittest discover -s backend/tests -p 'test_simulation_export.py' -v`. They assert lifecycle metrics, paired-run compatibility, capacity and workload arithmetic, unknown capacity handling, and generated outputs using small deterministic logs.
