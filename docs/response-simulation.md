# Emergency response simulation engine

The Python engine runs in memory with synthetic inputs. Run its scheduler and response lifecycle tests from the repository root with Python and the standard library.

```sh
python -m unittest discover -s simulation/tests -v
```

## Responsibilities

| Module | Responsibility |
|---|---|
| [`simulation/agents.py`](../simulation/agents.py) | Citizens create incident reports from supplied inputs. Guardians decide whether to accept using a configured probability and the run's seeded random generator. The module also holds simulated locations, membership and capabilities. |
| [`simulation/dispatch.py`](../simulation/dispatch.py) | The dispatcher orders pending reports and chooses among candidates the engine has checked. A replacement policy can change both decisions. |
| [`simulation/runner.py`](../simulation/runner.py) | The runner schedules reports and availability changes, owns reservations and responses, and passes observations to an optional in-process sink. It returns the pending reports and active response stages at the horizon. |
| [`simulation/scheduler.py`](../simulation/scheduler.py) | The scheduler advances the virtual clock and breaks equal-priority ties by insertion order. |

## Dispatch and capacity

At a given timestamp, ready travel and service completions run first, followed by duty changes, report arrivals, guardian decisions, and dispatch. Report arrivals at the same time use incident ID order. A callback that schedules new work for the same time hands it back to the scheduler after the callback returns. For example, acceptance can schedule an immediate arrival, and both can occur before the next dispatch.

The baseline considers pending reports by report time, then incident ID. For each it chooses the shortest great-circle distance, breaking ties by guardian ID, then organization ID if the same guardian can act through several organizations. Reports without an eligible candidate stay pending while the dispatcher considers subsequent reports.

A guardian must be on duty, free, and skilled in the report's category. A guardian linked to the reporting citizen is excluded. A guardian with affiliations needs an active membership that allows response, a matching organization capability, and a free organization slot. The roster represents guardians eligible to participate in the simulation, and the organization categories and member permissions represent effective capabilities supplied by the caller. A guardian with no affiliations can respond independently. Each guardian gets at most one reservation or response. An organization slot is held from recommendation through decline or resolution.

The engine issues one recommendation and processes its decision before choosing the next. A decline returns the report to its original FIFO position and makes the slot available immediately. The same guardian stays excluded from that incident until the guardian returns to duty or finishes another assignment. Going off duty during an accepted response leaves that response in progress and prevents the guardian from taking new reports while off duty.

## Synthetic timing and horizon

The clock uses seconds. Distance uses the Haversine formula with a spherical Earth radius of 6,371 km. Travel divides distance by a constant configurable speed, 10 m/s by default, and rounds up to a whole second. Zero distance allows immediate arrival. Service takes a configurable duration, 60 seconds by default. The guardian's position becomes the incident location on arrival and is used for the next response. These durations are assumptions for synthetic experiments.

The horizon includes callbacks scheduled exactly at the cutoff, including any same-time work they trigger. An accepted response still travelling or servicing is counted separately from a report awaiting assignment. Reports scheduled after the cutoff are outside the run.

The lifecycle test gives a small example. A report arrives at second 2 and is accepted immediately. With a distance of about 111 m and a configured speed of 40 m/s, the guardian arrives at second 5. Four seconds of service end at second 9, when the guardian is released and can take a new report at that same location.

## Shared contract integration

The contract bridge builds the engine inputs from the scenario and manifest and converts engine observations into shared events. The writer validates the complete stream, including reservation ownership and the horizon records, before serializing it as JSON Lines. [Shared contract and backend mapping](simulation-contract.md)

Run this from the repository root to reproduce the published example in memory.

```python
from pathlib import Path

from simulation.contracts.events import read_run, serialize_events
from simulation.integration.engine import run_scenario

manifest_path = Path("simulation/scenarios/example/manifest.json")
scenario, manifest, _ = read_run(manifest_path)
records = run_scenario(scenario, manifest)
output = serialize_events(records, scenario, manifest)
assert output == (manifest_path.parent / manifest["outputs"]["events"]).read_bytes()
```

The example produces 19 events. One report is resolved, one remains pending, and one is still in service at the six-second horizon. The combined tests also verify the shared unfinished response record before arrival and when arrival occurs exactly at the cutoff.
