# Synthetic simulation exports

The exporter reads either the standalone versioned event-log format documented below or the shared synthetic run format from `simulation/contracts`. It derives reports from recorded events and does not run or alter a simulation. Issue #140 provides a validated manifest, scenario and JSON Lines event stream; the repository's example is a checked-in hand-authored synthetic run. There is not yet a general-purpose simulation runner that creates arbitrary policy runs. Run metadata comes from the validated manifest or standalone event-log producer; the exporter never invents it. Staff replay remains a separate wall-clock diagnostic flow.

## Reproduce

From the repository root, with Python 3.11 or later:

```bash
PYTHONPATH=backend python backend/export_simulation.py backend/tests/fixtures/simulation_event_log.json simulation-exports/run-fixture
```

Export the shared #140 example directly from its manifest (the manifest locates and validates `scenario.json` and `events.jsonl` through `simulation.contracts.events.read_run`):

```bash
PYTHONPATH=backend:packages python backend/export_simulation.py simulation/scenarios/example/manifest.json simulation-exports/example
```

Pair two standalone logs or two shared-run manifests generated from the same scenario content, seed, simulated start/horizon, spatial grid, time unit, event schema, and bucket configuration:

```bash
PYTHONPATH=backend:packages python backend/export_simulation.py path/to/local/manifest.json simulation-exports/paired --compare path/to/coordinated/manifest.json
```

Optional single-run analysis settings default to a 0.01 degree grid and 60 minute buckets. `bin_degrees` must be a finite positive number; `bucket_minutes` must be a positive integer. For paired runs, settings recorded in both logs must match before overrides are considered. A CLI option may fill a missing value, but it cannot replace or hide a recorded value. Paired inputs missing a setting require the same explicit CLI option for both runs. Comparison rejects missing metadata and mismatching scenario identity/content, seed, start, horizon, time unit/basis, event schema, policy ID, spatial grid, or effective analysis window. Shared-contract runs must both carry the same supported `event_schema_version`, independently of the exporter `schema_version`. Legacy standalone logs may omit the shared event schema only when both inputs are standalone; one modern shared run cannot be paired with a legacy log. Policy IDs must differ; policy names are carried separately. Filenames do not establish compatibility.

## Hotspot grid limits

An export can contain up to **10,000 hotspot cells** with up to **200 rows and 200 columns**. The exporter writes every cell to JSON and CSV, and the heatmap adds a rectangle and count label for each cell. The axis limit also bounds the number of coordinate labels and keeps either SVG dimension under 7,400 pixels at 36 pixels per cell.

The CLI validates the grid before creating any output files. An unsupported shape, non-finite grid calculation, or unusable resolution returns status 2 with an `Export failed:` message. For a shape over the limit, the message identifies the applicable limit. Paired exports validate both input grids before building either hotspot table.

For standalone logs, set a supported `spatial.origin` and `spatial.shape` together with a `bin_degrees` value that covers the intended reports. For a single shared-run export, supply a coarser `--bin-degrees` if the default 0.01° cells exceed the limits. The exporter uses that resolution for both deriving the grid from the in-horizon reports and counting them. Paired CLI runs keep the recorded-analysis compatibility rules above.

## Input format

Standalone input is UTF-8 JSON with `schema_version: "1.0"`, `metadata` (`run_id`, `scenario_id`, integer `seed`, `policy_id`, ISO-8601 or numeric simulated `simulation_start` and `simulation_horizon`, `time_unit: "seconds"`, and `time_basis: "simulation"` or `"wall_clock"`), optional `scenario_content`, `analysis` (`bin_degrees`, `bucket_minutes`), `spatial`, `responders`, and an `events` array. Display names are optional and fall back to their IDs. Legacy `start`/`horizon` aliases are accepted. Events include lifecycle transitions `reported`, `assigned`, `accepted`, `arrived`, and `resolved`, capacity transitions `available`/`unavailable`, and informational `responder_recommended`, `recommended`, or `assignment_proposed` records. Shared-run input is a `manifest.json` path or directory containing one; its scenario and event JSONL paths are read and validated by the shared contract reader, and manifest policy, seed, boundaries and provenance flow into the report. Event times stay as numeric simulated seconds in shared-run reports. The shared contract's scenario name and policy name fields do not exist, so identifiers are displayed instead of inventing names. Scenario report IDs and actual `reported` event IDs must each be valid and unique, and the two ID sets must match exactly; duplicate, missing, or unexpected report records invalidate paired scenario matching.

## Metrics and interpretation

- Report-to-accept uses only the first explicit `accepted` event minus first report time. Report-to-assignment uses the first confirmed `assigned` event. Report-to-arrival uses the first arrival. These are separate measures. `responder_recommended`, `recommended`, and `assignment_proposed` are informational candidate/proposal events and never satisfy acceptance, confirmed assignment, or queue departure. The shared #140 contract's `guardian_accepted` maps to explicit acceptance; its `responder_recommended` remains a candidate event. Only completed, nonnegative intervals enter latency statistics. Missing acceptances/arrivals are separately counted as right-censored at the horizon.
- The horizon is the metadata timestamp. End-of-horizon categories are mutually exclusive: resolved; arrived but unresolved; explicitly accepted but not arrived; assigned but not arrived; waiting for a confirmed response. Acceptance and assignment convenience counts remain distinct. Duplicate lifecycle records and invalid ordering are diagnosed; first valid event wins. Duplicate reports, unknown incident references, invalid events/timestamps, after-horizon events, and out-of-grid locations are diagnostics. Defective records remain represented when a valid report exists.
- Waiting means elapsed time from report to the first confirmed assignment or explicit acceptance. Completed waits have summary statistics grouped by report priority and zone; reports with only a recommendation or proposal remain in the queue and are counted as still waiting at the horizon. Group output keeps explicit accepted and assigned counts separate. The shared scenario contract provides categories but no priority field; category is retained independently, while absent priority is recorded as `unspecified`. Category labels such as `Medical` or `Fire` are never inferred to be priorities. `summary.json` and `incident_details.csv` retain category and priority as separate fields.
- Queue length is the number of reported incidents with neither a confirmed assignment nor acceptance by each bucket end. Event counts use half-open windows `[start, end)`; an event exactly at the simulation horizon belongs to the final bucket. For active-work snapshots, a resolved assignment is active only for `start <= t < resolution`; an unresolved right-censored assignment remains active at `t == horizon`. The completion/censoring state, rather than a fabricated time offset, determines the boundary. Windows anchor to the run start and the final bucket ends at the horizon.
- Hotspots use a deterministic latitude/longitude degree grid. For shared runs, grid bounds are calculated only from scenario reports at or before the inclusive simulation horizon, matching the shared reader's report inclusion rule. Future reports do not affect origin, dimensions, or counts. An empty included report set uses origin `(0,0)` and a `1×1` grid. Origin is the southwest corner; rows increase north and columns east. For standalone logs, the defaults are origin `(0,0)`, shape `10×10`, and cell size `0.01°`. This is a simple coordinate grid, not an equal-area projection; a degree has different ground distance by latitude. No street-level precision is implied. All cells, including zero counts, are exported.
- The application's Guardian is an individual approved responder profile with an `is_available` state. Accepting an incident sets the profile unavailable; completing it sets the profile available. Each incident stores at most one assigned Guardian. The API and response service do not consistently enforce one active assignment per Guardian, so incident-to-Guardian demand ratios require an explicit scenario declaration and are not inferred from the application model alone.
- Guardian summaries keep explicit accepted-assignment and confirmed-assignment counts separate. A standalone `assigned` event is a confirmed assignment; an `accepted` event also starts an assignment interval when no earlier assignment is recorded. Completed work requires a resolution attributed to the same Guardian; work unresolved at the horizon is outstanding and right-censored. Duration and peak concurrency use the confirmed assignment start and resolution. Recommendations/proposals count only as informational event diagnostics, never as workload. These are assignment records, not effort-hours.
- Responder capacity requires an explicit roster plus availability snapshots at start. Bucket-end counts include total, available, busy, unknown availability, open incident demand, active assignments, and an optional demand/capacity ratio only when the event log explicitly declares one Guardian per incident. Missing roster or snapshots produce `null` counts, not zero. Demand and available Guardian counts can still be plotted as separate units when complete.
- Missing Guardian references, references outside a supplied roster, and unavailable roster data are structured diagnostics. Missing values remain null in JSON; JSON serialization disallows NaN/Infinity.

## Outputs

A single run writes `metadata.json`, `summary.json`, hotspot, trend, waiting, and Guardian CSV files, plus offline SVG incident and queue charts. A responder-demand chart is produced only when the roster and start availability snapshots are complete. Every chart carries the required synthetic-data notice and run context. A paired comparison writes its own `metadata.json`, `comparison_summary.json`, metric, hotspot, waiting, and capacity CSVs, plus policy trend charts. Differences are second policy minus first; unavailable differences remain blank/null.

The standalone event-log and report schema are version `1.0`; shared-run input is contract v1. Its scenario fingerprint is SHA-256 over the shared contract's canonical JSON serialization of the validated scenario document (sorted keys, compact separators, UTF-8). This includes seed, timing, reports and their schedules, citizens, Guardian roster/locations/categories/memberships/availability and duty changes, organizations/capacities, and geometry represented by the scenario. The manifest's run ID, policy ID/settings, code version and output paths are excluded because they describe the run or policy, not the scenario. Paired runs compare this computed fingerprint and check report IDs/times/locations against the event stream. A supplied fingerprint alone is never trusted. Standalone paired logs need a complete valid `scenario_content` object; otherwise the pairing is rejected.

## Integration status

`services.simulation_export.replay_records_to_log` adapts persisted synthetic incidents and replay records. It maps report/accept/arrival/close records and recorded busy/available transitions; failed and route-unavailable records do not become lifecycle transitions. The adapter marks its timestamps `time_basis: "wall_clock"`; paired comparisons reject this basis. The caller must still supply scenario, random seed, policy, and an observation interval because `ReplayExecution` stores only database start/completion timestamps, not simulation metadata. These wall-clock timestamps must not be relabeled as simulation time. The replay also lacks a full historical Guardian roster and start-time availability snapshots, so its records alone do not support population capacity metrics or a valid paired policy comparison. No actual demand/capacity ratio is claimed for this adapter.

The shared #140 format supplies actual scenario, seed, policy ID/settings, time unit, horizon and event-stream metadata through its manifest. The checked-in example can be exported now; a general runner for creating arbitrary runs is outside this export integration. The adapter derives scenario start as zero seconds, uses manifest `horizon_s`, and uses validated scenario content. The staff replay still has only wall-clock timestamps and caller-supplied run metadata; paired comparisons reject it as non-simulation data.

Run the exporter and shared contract tests with:

```bash
PYTHONPATH=backend:packages python -m unittest discover -s backend/tests -p 'test_simulation_export.py' -v
PYTHONPATH=packages python -m unittest discover -s simulation/tests -v
```

The end-to-end exporter test reads `simulation/scenarios/example/manifest.json` through the shared contract reader, checks exact incident and latency values, generates offline JSON/CSV/SVG output, and compares two compatible manifests. Small deterministic logs cover malformed analysis settings, paired overrides, fingerprint mismatches, assignments, censoring, capacity and workload arithmetic. The complete backend suite can be run with `PYTHONPATH=backend:packages DATABASE_URL=sqlite:// python -m unittest discover -s backend/tests -v`.
