# Simulation contract v1

Bachao simulation runs use synthetic inputs, a run manifest, and a simulated event stream. The contract package works with the Python standard library and can validate a run without loading the backend or the simulation engine.

| Path | Ownership |
|---|---|
| [`simulation/contracts/`](../simulation/contracts/) | Versioned scenario, event, and manifest validation. `events.py` also reads and writes the shared event log. |
| [`simulation/scenarios/`](../simulation/scenarios/) | Scenario definitions, fixtures, and seeded input generation. See the [generation guide](simulation-scenarios.md). |
| `simulation/agents.py`, `simulation/dispatch.py`, `simulation/runner.py`, `simulation/scheduler.py` | #142 engine and policy interface. |
| [`simulation/experiments/`](../simulation/experiments/) and [`simulation/analytics/`](../simulation/analytics/) | Matched policy runs in #143 and event-log analysis in #144. |
| [`simulation/integration/`](../simulation/integration/) | In-memory engine bridge, Bachao request projections, and [authenticated disposable replay](simulation-backend-replay.md). |
| [`simulation/tests/`](../simulation/tests/) | Shared contract tests and optional checks against the actual backend types. |

## Scenario JSON

The version fields are integers. IDs are case-sensitive strings of 1–64 ASCII letters, digits, `_` or `-`, starting with a letter or digit. IDs are unique within each collection. References include their collection through the field name. Identifiers remain stable for the same authored or generated scenario. Output filenames and backend IDs have their own namespaces.

| Object | Required fields | Optional fields |
|---|---|---|
| Scenario | `schema_version` (1), `scenario_id`, `seed` (non-negative integer), `time_unit` (`seconds`), `horizon_s`, `timing`, `citizens`, `guardians`, `organizations`, `reports` | `availability_changes` (defaults to empty) |
| Citizen | `id` | |
| Guardian | `id`, `location`, `categories`, `available` (initial duty flag) | `citizen_id` (if linked to a citizen), `accept_probability` (0–1, defaults to 1), `memberships` (defaults to independent) |
| Organization | `id`, `categories` (effective response categories), `capacity` (non-negative simultaneous reservations and assignments) | |
| Membership | `organization_id`, `active`, `can_respond` (effective simulated permission) | |
| Report | `id`, `reporter_id`, `time_s`, `location`, `category` | `subtype`, `description`, `location_accuracy_m`, `location_age_s`, `zone` (synthetic grouping ID) |
| Availability change | `guardian_id`, `time_s`, `available` | |
| Location | `latitude` and `longitude` in degrees, respectively −90 to 90 and −180 to 180 | |
| Timing | `speed_m_per_s` (positive), `service_seconds` (non-negative) | |

Guardian records represent approved synthetic guardians. Categories use Bachao's display values `Medical`, `Police`, `Fire`, `General`, `Natural Disaster`, and `Accident`. An empty category array grants no simulated capability. A member can act for an organization when their own skills, active membership, effective permission, organization categories and spare capacity all allow it. For a case with no memberships, the guardian can act in their own capacity.

Times are finite non-negative virtual seconds from run start, including fractional seconds. Report and availability arrays are chronological. Reports with the same timestamp can appear in either input order. Each guardian has at most one duty change at a timestamp. Inputs after the cutoff are retained in the scenario for reuse and have no events in the run. Optional fields are omitted when unknown.

The seed, distributions, duty schedule, category capabilities, capacity, zones and service and travel settings are simulation assumptions. Subtype, location quality and the chronology of similar reports can affect backend severity. Backend severity also depends on repeat reports, corroboration and waiting time. The application computes it from its own state and clock. [Bachao severity service](../backend/services/severity.py)

## Event JSON Lines

Each line is one UTF-8 JSON object. The shared writer validates the complete stream, sorts keys, emits compact JSON, and ends each record with LF. Every record carries `schema_version` (1), `run_id`, one-based `sequence`, `event_id` (`<run_id>:<sequence>`), `time_s`, `type`, `incident_id` and `payload`. Consumers join later events to the report by `run_id` and `incident_id`. `sequence` preserves exact processing order for equal timestamps. The baseline processes ready completions, duty changes and reports before further recommendations. Decisions are separate events, including at zero delay. [Record JSON Schema](../simulation/contracts/event-v1.schema.json)

| Event type | Responder | Payload or meaning |
|---|---|---|
| `report_created` | | Report's `reporter_id`, `category`, `location` and supplied optional report fields |
| `responder_recommended` | Required | `distance_m`, non-negative, rounded to three decimal places by the engine bridge for output. A recommendation holds capacity provisionally. |
| `guardian_accepted` | Required | The guardian has claimed the reservation and starts travel. |
| `guardian_declined` | Required | The reservation is released and the report is eligible for another recommendation. |
| `no_eligible_guardian` | | The report waits for an eligible guardian. |
| `guardian_arrived` | Required | The guardian starts service. |
| `incident_resolved` | Required | Service is complete. |
| `responder_released` | Required | The assignment frees the guardian and any organization slot. A guardian on duty can again be dispatched. Duty changes are in the scenario. |
| `pending_at_horizon` | | The report is still awaiting assignment. |
| `unfinished_at_horizon` | Required | `stage` is `travelling` or `servicing`. |

Responder events require `guardian_id` and carry `organization_id` when the guardian acts through a membership. Both IDs must refer to the scenario roster. The responder identity stays fixed from recommendation until decline or release. Types without payload fields use `{}`. Horizon rows follow every operational event at the cutoff, including work triggered at the cutoff. Every report due by the horizon is created once and ends in release after resolution, pending, or unfinished. Reports that have yet to arrive are outside the run.

The JSON Schema checks one record. The stream validator also checks IDs against the scenario and manifest, enforces sequence and timestamp order, separates horizon summaries from operational events, validates response progression and capacity, and checks that every due report is accounted for. A shape or meaning change that breaks existing consumers requires a new version.

## Run manifest JSON

The manifest requires `schema_version` (1), `run_id`, `scenario_id`, `scenario_schema_version`, `event_schema_version`, `scenario_path`, `seed`, `time_unit`, `horizon_s`, `timing`, `policy` (`id` and a JSON `settings` object), `code_version`, `provenance` (`synthetic: true` and a `description`), and `outputs` (`events`). `scenario_path` and `outputs.events` are distinct relative paths from the manifest directory. Scenario ID, schema version, seed, horizon, units, and timing bind the manifest to its input. Use a distinct run ID for each run and record the engine revision that produced it. Policies compared on the same inputs use separate manifests and retain the shared scenario and seed.

## Mapping to the Bachao backend

| Simulation concept | Current Bachao contract |
|---|---|
| Citizen | A backed replay would map a synthetic citizen ID to a synthetic active `User.id` and authenticate as that user. `get_current_user` checks a bearer token and retrieves the active user. |
| Guardian | `Guardian.id` is distinct from the guardian's `User.id`. The registered response route rejects callers without an approved guardian record. Availability and approval are separate fields. |
| Organization and member | `Organization.id` and `OrganizationMember.user_id` form the membership link. Active membership and the member's role matter. An approved organization's type supplies defaults, with per-organization grants and denials. An ability must also be present in the role for an ordinary member to use it. |
| Incident | Authenticated `POST /api/sos` accepts `SOSRequest` with category `type`, coordinates `lat`/`lng`, `device_id`, and optional `request_id`, `sub_type`, description and location quality. The backend uses a supplied request ID as `Incident.external_id`, otherwise it generates one. The reply gives the external reference in `incident_id` and the integer primary key in `database_id`. The same creator's repeated request ID returns the existing report. Another creator gets a conflict. |
| Guardian response | `POST /api/guardians/respond/{incident_id}` takes the integer incident key and a form `response_type`. The backend supports `ACCEPTED`, `DECLINED`, `ARRIVED`, and `COMPLETED`. Acceptance claims an active unassigned incident and marks the guardian busy. A guardian cannot accept their own report. Arrival and completion require the assigned guardian and an in-progress incident. Completion resolves it and frees the guardian. |

The backend `IncidentStatus` API values are `active`, `in_progress`, `resolved`, and `cancelled`. The current SQLAlchemy column stores the corresponding enum names `ACTIVE`, `IN_PROGRESS`, `RESOLVED`, and `CANCELLED`. Response actions live on `GuardianResponse.response_type`, and dispatch recommendations, queueing and horizon summaries are simulation concepts. Simulated time remains authoritative for analytics. The database and API use their own timestamps. [Models and enums](../backend/model/database_models.py) · [SOS request](../backend/model/sos.py) · [SOS route](../backend/api/sos.py) · [Guardian routes](../backend/api/guardians.py) · [Incident and response services](../backend/services/incident_service.py) · [Route registration](../backend/app/main.py)

The dispatcher module registers incident reads at `GET /api/dispatch/incidents` and `GET /api/dispatch/incidents/active`. Staff can read across reporters, approved guardians can read active incidents, and regular users are scoped to their own reports. Assignment enters through guardian acceptance or `POST /api/backend-dashboard/assign-guardian`. The dashboard router requires active staff (`ADMIN` or `DISPATCHER`). Its assignment form uses the integer incident and guardian IDs, checks guardian approval and availability, and sets the incident and guardian directly. It has no guardian-response row for that assignment. [Dispatcher routes](../backend/api/dispatcher.py) · [Staff dashboard routes](../backend/api/dashboard.py) · [Staff authentication](../backend/core/staff_auth.py)

`receive_alerts` controls access to organization alerts and incident types. `view_incident_details` affects the displayed fields. The organization status endpoint also requires `update_incident_status`, with the target status in the permitted list. It uses the acting eligible membership, which the backend chooses in membership order. The simulator takes already-resolved category capabilities and response permission as inputs. Its organization capacity is a simulation assumption. [Ability models](../backend/model/ability_models.py) · [Effective abilities](../backend/services/ability_service.py) · [Organization incident routes](../backend/api/organization_incidents.py)

The pure `sos_payload` projection derives a stable synthetic SOS `request_id` from the run and incident IDs. A replay can keep a mapping from each synthetic incident to both API identifiers returned by Bachao. It uses the external reference for reporter reads and the integer key for guardian forms, with authenticated fixture actors. [Bachao projections](../simulation/integration/bachao.py)

## Validate and consume the example

From the repository root, run `python -m unittest discover -s simulation/tests -v`. The standard-library suite validates the scenario, manifest and event file. If `jsonschema` is installed it also checks the standalone schema against the example. The engine round-trip test runs when the #142 modules are present.

```python
from pathlib import Path
from simulation.contracts.events import read_run

scenario, manifest, events = read_run(
    Path("simulation/scenarios/example/manifest.json")
)
```

At second 0, two medical incidents compete for an organization with one slot. Guardian A declines the first, and guardian B takes over, arrives at second 3 and resolves it at second 5. B is released and can respond to the second report at its own location immediately. At second 6, a fire report is pending and the second medical report is still in service. [Scenario](../simulation/scenarios/example/scenario.json) · [Event log](../simulation/scenarios/example/events.jsonl) · [Manifest](../simulation/scenarios/example/manifest.json)

After the #140 and #142 branches share a checkout, use the existing engine through the bridge. When recording a new run, set the run identity, code revision, and output references in its manifest, then write the returned records with the shared serializer.

```python
from simulation.contracts.events import serialize_events
from simulation.integration.engine import run_scenario

records = run_scenario(scenario, manifest)
output = serialize_events(records, scenario, manifest)
```

Run the backend compatibility suite with the repository's backend environment and `backend` on `PYTHONPATH`. The tests validate `SOSRequest` directly and exercise membership and ability resolution with in-memory SQLite. They load no server and make no network calls.

```sh
PYTHONPATH=backend DATABASE_URL=sqlite:// backend/venv/bin/python -m unittest discover -s simulation/tests/backend -v
```

When backend fields, enums or routes change, trace the new behavior in the request schema, registered API, and services. Update the mapping and pure projections, then run the backend compatibility suite. Update the fixture and validators if the shared contract changes, and publish a new version for breaking changes. When changing the event shape, regenerate the checked-in JSON Schema with `event_json_schema()` and run the stream tests.

## Milestone handoffs

- #141 supplies generated scenarios and provenance that pass the scenario validator.
- #142 converts valid inputs to in-memory agents and emits the shared output through the bridge.
- #143 supplies alternate policies with explicit settings and distinct run IDs on matched scenarios.
- #144 joins reports to later events and uses horizon classifications for unresolved denominators.
- #145 projects eligible events onto authenticated, disposable Bachao fixtures and records backend ID mappings.
- #146 brings generation, simulation, comparison, analytics and replay together in the contributor quickstart.
