# Bachao simulation quickstart

Use the simulation to study how dispatch choices affect waiting time, unfinished responses and Guardian workload under synthetic demand and limited capacity. The workflow runs locally and produces reviewable event logs, tables and SVG charts.

## Set up on Linux or Ubuntu WSL

Start in a fresh Bachao checkout and open Bash at the repository root. Python 3.14 and Git match the CI environment. The generator, engine and exporter use the standard library. Install the backend test dependencies to use the isolated replay.

```bash
python3 -m venv backend/venv
. backend/venv/bin/activate
python -m pip install -r backend/requirements-test.txt
```

You can reuse an existing `backend/venv` with the same test requirements. On Ubuntu, install the matching `python3-venv` system package if Python cannot create a virtual environment. The workflow needs only local files after setup. It uses an in-process backend for replay and has no Expo, Android, Docker, API credentials or model-service prerequisite.

## Generate, run and export

Run these commands from the root of the checkout with the environment activated. Each preset starts with the same seed. The `normal` preset sets the demand and responder inputs. The `fifo-nearest` policy decides which report and Guardian to consider first.

```bash
work=$(mktemp -d)
revision=$(git rev-parse HEAD)
for preset in normal surge shortage; do
  run="$work/$preset-141"
  python -m simulation.scenarios.generate \
    --preset "$preset" --seed 141 --code-version "$revision" --output "$run"
  python -m simulation.experiments.run "$run/manifest.json"
  PYTHONPATH=backend:packages python backend/export_simulation.py \
    "$run/manifest.json" "$work/$preset-export"
done
```

- `generation.json` records the generator settings. Keep it with the seed and revision to regenerate the input. The generator uses seeded random streams and stable synthetic IDs for citizens, Guardians, organizations and reports.
- `scenario.json` contains the versioned inputs: arrivals, coordinates, categories and subtypes, initial roster, duty changes, organization capacities and timing.
- `manifest.json` records the run and scenario IDs, seed, schema versions, policy ID and settings, timing, engine revision and synthetic provenance. Its paths identify the scenario and event files. Record the Python version and exporter configuration alongside a run when sharing results.
- `events.jsonl` records the measured virtual-time transitions. The run command validates and serializes the engine output, creates the event file once and reads the completed bundle through `simulation.contracts.events.read_run()`. Generate a new directory for another execution.

### Presets and customization

| Preset | Seeded inputs |
| --- | --- |
| `normal` | Exponentially spaced arrivals at a mean rate of 18 per hour. The east zone has twice the baseline hotspot weight of the west. Three Guardians in each zone start on duty. |
| `surge` | Adds an independent east-zone arrival stream at 60 per hour from second 900 to 1800, while retaining the normal arrivals and roster for the seed. |
| `shortage` | Retains normal arrivals and the roster. Two east Guardians go off duty from second 900 to 2700. |

These presets use a 3,600-second horizon, a 10 m/s travel speed and 300 seconds of service. Organizations start with one slot per Guardian in their roster. Category weights govern the mix of report categories. Category and subtype are separate from severity or priority.

Copy the generated configuration, edit demand, category mix, zone bounds and hotspot weights, duty windows or timing, then run the generator with `--config`. Availability and organization capacities are materialized in `scenario.json`. The [generator guide](../docs/simulation-scenarios.md) describes all settings.

```bash
cp "$work/normal-141/generation.json" "$work/custom.json"
# Edit "$work/custom.json" to change the assumptions.
python -m simulation.scenarios.generate --config "$work/custom.json" \
  --seed 141 --code-version "$revision" --output "$work/custom-141"
python -m simulation.experiments.run "$work/custom-141/manifest.json"
```

## Compare dispatch policies

Run `fifo-nearest` and `severity-wait` on the same scenario document. This keeps arrivals, seed, roster, duty changes, horizon and timing identical. Each run records its own policy settings and run ID. The experiment uses the same analytics configuration for both policies.

```bash
for preset in normal surge shortage; do
  python -m simulation.experiments.compare \
    --preset "$preset" --code-version "$revision" --output "$work/$preset-pair"
  matched="$work/$preset-pair/seed-141"
  PYTHONPATH=backend:packages python backend/export_simulation.py \
    "$matched/fifo-nearest/manifest.json" "$work/$preset-paired-export" \
    --compare "$matched/severity-wait/manifest.json"
done
```

The experiment defaults to seeds 141, 142 and 143. Use repeated `--seed` options to choose other seeds, or replace `--preset` with `--config "$work/custom.json"`. For each seed, start with `comparison.json`. It includes policy summaries, paired differences, workload by Guardian, waiting by tier and zone and a capacity-conflict trace when detected. The comparison experiment derives a static severity tier from known Bachao subtypes and records unknowns as `unspecified`. The manifest-only exporter has no recorded priority for shared reports and uses `unspecified` in its priority groups. See the [comparison guide](../docs/simulation-policy-comparison.md).

### Read the outputs

- `summary.json` and `incident_details.csv` report incident totals and separate category and priority. `hotspot_counts.csv` and `hotspot_heatmap.svg` show counts on an offline degree grid, including empty cells.
- `incident_trends.csv`, `incident_trends.svg` and `queue_trends.svg` show event volumes and bucket-end queue snapshots. The default 60-minute bucket means a one-hour demo reports a single queue snapshot. Temporary queues can occur between snapshots. `responder_demand.svg` compares open demand and available Guardians when the roster and availability history support it.
- `guardian_workload.csv` separates confirmed, completed and outstanding work. The paired exporter also writes `comparison_summary.json` and CSVs for metric differences, hotspot counts, waiting groups and responder capacity. Differences are coordinated minus FIFO for the commands above.
- Delay means use explicit acceptances or arrivals, respectively. Read each mean with its sample count and all reports as the eligible denominator. Unobserved transitions are censored at the horizon. Unresolved counts include both reports still waiting and accepted work still unfinished. Missing measurements appear as JSON `null` or blank CSV cells. [Metric definitions and grid limits](../docs/simulation-exports.md)

### Representative synthetic results

The seed-141 runs below use the default 60-second credit per severity step. An accept or arrival column shows the mean seconds and observed count. Reports are the denominator for both.

| Preset | Reports | Mean accept seconds (count), FIFO → weighted | Mean arrival seconds (count), FIFO → weighted | Resolved / unresolved, both | Still waiting / active at horizon, both |
| --- | ---: | --- | --- | --- | --- |
| Normal | 17 | 59.4 (17) → 59.4 (17) | 193.0 (16) → 193.0 (16) | 16 / 1 | 0 / 1 |
| Surge | 24 | 188.0 (24) → 198.9 (24) | 320.4 (23) → 324.1 (23) | 22 / 2 | 0 / 2 |
| Shortage | 17 | 242.4 (17) → 242.4 (17) | 386.3 (16) → 386.3 (16) | 15 / 2 | 0 / 2 |

In the seed-141 surge, `guardian-1-1` could serve one of two waiting east-zone reports at second 1380.6. FIFO took the older tier B report, `report-surge-000003`. Severity-weighted dispatch took the tier A report, `report-base-000007`. In each policy, the other report was accepted at second 1616.1. The priority rule shifted about 235.5 seconds of waiting between these reports. This trade-off describes one synthetic conflict.

The [demo excerpt](scenarios/demo/comparison-excerpt.json) records the unrounded results, policy settings, horizon capacity, workload, conflict, Python version and engine revision. The [generation settings](scenarios/demo/generation.json), [baseline manifest excerpt](scenarios/demo/manifest.json) and [hotspot map](scenarios/demo/hotspot_heatmap.svg) are representative outputs. Recreate the full bundles from the pinned engine revision without storing the event streams in Git:

```bash
python -m simulation.experiments.compare \
  --config simulation/scenarios/demo/generation.json --seed 141 \
  --code-version 712c6ddc254d2e68ac1c3523ac0a9cc30e7e2bc4 \
  --output "$work/demo-pair"
PYTHONPATH=backend:packages python backend/export_simulation.py \
  "$work/demo-pair/seed-141/fifo-nearest/manifest.json" "$work/demo-export"
cmp simulation/scenarios/demo/manifest.json "$work/demo-pair/seed-141/fifo-nearest/manifest.json"
cmp simulation/scenarios/demo/hotspot_heatmap.svg "$work/demo-export/hotspot_heatmap.svg"
```

Use Python 3.14.4 and the recorded engine implementation for byte-for-byte reproduction. The checked-in demo manifest describes the generated bundle. The generation command supplies its companion scenario and event files.

## Replay a completed incident in the disposable backend

```bash
PYTHONPATH=backend:packages backend/venv/bin/python -m simulation.integration.replay \
  simulation/scenarios/example/manifest.json --incident incident-a
PYTHONPATH=backend:packages backend/venv/bin/python -m simulation.integration.replay \
  "$work/normal-141/manifest.json"
```

The second command selects the first generated incident that resolved. The adapter projects the report into the registered SOS create route, then sends authenticated Guardian acceptance, arrival and completion actions, and reads the reporter's final status. The test fixture checks repeat submission with a stable run-and-report request ID, response conflicts, authorization and organization permissions. Backend integer IDs and the external incident reference come from route responses and stay opaque to the engine.

Each replay invocation owns its in-memory SQLite database, short-lived fixture credentials and TestClient. It accepts a shared manifest and incident ID, with no remote target or database URL to configure. Fixture teardown disposes the database. The adapter isolates routing and notifications, and the replay sends neither SMS nor calls. Backend responses use wall-clock timestamps and temporary backend IDs. Simulation metrics use the event stream's virtual clock. [Replay and API contract details](../docs/simulation-backend-replay.md)

## Architecture and ownership

```mermaid
flowchart LR
    Config["Preset or saved generation.json"] --> Generator["Seeded scenario generator"]
    Generator --> Inputs["Shared scenario and run manifest"]
    Inputs --> Engine["Virtual scheduler and agents"]
    Engine --> Policy["Dispatch policy"]
    Policy -->|Select eligible Guardian| Engine
    Engine --> Events["Validated v1 event stream"]
    Events --> Analytics["Offline JSON, CSV and SVG exporter"]
    Events --> Replay["Authenticated replay adapter"]
    Replay --> API["In-process FastAPI routes"]
    API --> DB["Disposable SQLite"]
```

| Change | Start here |
| --- | --- |
| Scenario inputs, preset assumptions or population | [scenarios/generate.py](scenarios/generate.py) |
| Citizen and Guardian decisions, locations or abilities | [agents.py](agents.py) |
| Queue and candidate choice, matched experiment | [dispatch.py](dispatch.py), [experiments/compare.py](experiments/compare.py) |
| Event ordering, capacity and response lifecycle | [scheduler.py](scheduler.py), [runner.py](runner.py), [integration/engine.py](integration/engine.py) |
| Run formats and validation | [contracts/](contracts/), [tests/test_contracts.py](tests/test_contracts.py) |
| Metrics, hotspot grid and chart output | [backend/services/simulation_export.py](../backend/services/simulation_export.py), [backend/export_simulation.py](../backend/export_simulation.py) |
| Bachao API projection, route harness and tests | [integration/bachao.py](integration/bachao.py), [integration/replay.py](integration/replay.py), [tests/backend/](tests/backend/) |

## ODD model description

### Overview

The model observes how queue rules and finite response capacity affect simulated delay and completion. Citizens generate pre-scheduled reports at synthetic coordinates. Guardians have location, skills, duty status, affiliations and at most one reservation or accepted response. Reports progress from pending to recommended, accepted, en route, arrived and resolved, with declines returning reports to the queue. Organizations contribute category capabilities and finite slots. The clock uses simulated seconds. At equal times, ready completions precede duty changes, reports, Guardian decisions and dispatch. [Scheduler and engine details](../docs/response-simulation.md)

### Design concepts

Dispatchers rank pending reports and choose the nearest eligible Guardian from the engine's candidate set. FIFO ranks by arrival time. The weighted policy subtracts bounded subtype-tier credit from the timestamp so a higher tier can move ahead within the credit window. Both use stable ID tie-breaks. Guardians can decline using seeded acceptance probabilities. The generated default roster accepts deterministically. Queues, waiting and unfinished responses emerge when multiple reports compete for the same actors and slots. The validated event stream and paired summaries provide observations. [ODD reference](https://www.jasss.org/23/2/7.html)

### Details

Generation samples arrival times, locations and categories using configured rates and weights. A candidate must be on duty, free, category-qualified and separate from the reporting citizen. Affiliated Guardians also require an eligible active membership and an available organization slot. Recommendations reserve capacity through decline or completion. A Guardian going off duty can finish an accepted response. Travel uses great-circle distance divided by constant speed and rounded up to a whole second. Arrival updates location, and fixed service duration schedules completion. The engine includes events exactly at the horizon and records pending reports separately from accepted unfinished responses.

Fictional geography, synthetic demand, constant travel speed and fixed service duration are configured assumptions. Event counts and delays are observed outcomes of that model. The workflow has no operational calibration and provides no evidence of real-world response effectiveness.

## Verify and maintain the contracts

```bash
python -m unittest discover -s simulation/tests -v
PYTHONPATH=backend:packages python -m unittest discover \
  -s backend/tests -p 'test_simulation_export.py' -v
DATABASE_URL=sqlite:// PYTHONPATH=backend:packages backend/venv/bin/python \
  -m unittest discover -s simulation/tests/backend -v
backend/venv/bin/python -m simulation.experiments.smoke
```

The smoke check runs all three presets in a temporary directory. It compares the four repeated FIFO bundle files byte-for-byte, checks matched policy inputs and output contents, parses generated SVGs and verifies a resolved incident through authenticated replay. Replay database IDs and wall-clock data are outside the byte comparison. The check cleans up its temporary workspace and exits with an error if a check fails.

When the backend changes SOS schemas, type or subtype mappings, Guardian response actions, route paths, authentication, organization abilities, statuses or ID formats:

1. Review the affected registered routes and live Pydantic or ORM definitions. Update the pure projection in [integration/bachao.py](integration/bachao.py) and the isolated replay fixtures or route calls as required. Keep response IDs mapped from the API.
2. Update synthetic fixtures and exercise acceptance and denial in the backend contract tests. Verify stable request IDs, repeat behavior, permissions, conflict responses and reporter readback against the disposable database.
3. If a change alters the shared scenario, manifest or event semantics, version the affected contract and update its validator, published schema, writer, reader, fixtures and consumer compatibility checks together. Preserve v1 meaning for stored runs. [Shared contract and backend mapping](../docs/simulation-contract.md)

### Troubleshooting

- Import errors in backend checks usually mean the environment lacks the pinned test dependencies or the command lacks `PYTHONPATH=backend:packages`. Start at the checkout root.
- An existing run or event file requires a fresh output directory. A changed manifest, mismatched policy or invalid JSONL must pass shared validation before export.
- For a custom scenario that exceeds the dense grid limit, a standalone export accepts a coarser `--bin-degrees`. Keep the same supported grid when comparing policies. The default preset geography fits the default grid.
- Replay needs a resolved incident. Use the checked-in example or a generated run with at least one resolution. The generated command chooses the first completed incident if you omit `--incident`.
- The quickstart files stay under the path printed by `printf '%s\n' "$work"`. Remove that temporary directory when finished.
