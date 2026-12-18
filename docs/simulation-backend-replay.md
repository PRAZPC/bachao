# Replay a synthetic incident through Bachao

The replay command sends one completed incident from a shared simulation run through Bachao's registered SOS, guardian response, and reporter status handlers. It mounts the routers inside an in-process FastAPI test client. Each invocation owns a new in-memory SQLite database and uses short-lived credentials for only its fixture actors. The Python `replay_incident()` API runs that command in a separate process so it leaves the caller's authentication settings, database, and route handlers alone.

From the repository root in Bash, using the backend environment with `backend/requirements-test.txt` installed:

```sh
PYTHONPATH=backend:packages backend/venv/bin/python -m simulation.integration.replay \
  simulation/scenarios/example/manifest.json --incident incident-a
```

Pass a generated run's `manifest.json` after the engine has written its event log to replay another scenario. Omit `--incident` to pick the first incident resolved in the log. The command validates the full shared bundle before creating the database. A pending, unfinished, or unknown incident produces an error.

## What the replay measures

- Report creation uses the existing SOS request projection and its run-scoped request ID. The backend's external reference and integer database ID come from the response. Guardian form requests use the integer ID and reporter status uses the external reference.
- Guardian decline, acceptance, arrival, and completion are sent as authenticated requests in event order. The result records the simulated event ID and time, and the backend's response ID. Simulated timestamps remain authoritative for analytics. The backend writes its own wall-clock timestamps.
- The replay owns the database, HTTP transport, and JWT credentials. The command accepts a manifest path and incident ID. Routes execute without a server, notification delivery, live routing, SMS, or calls. Backend route errors identify the event and HTTP status.
- Fixture organization membership grants read access according to active memberships and the scenario's allowed categories. Organization action tests check allowed access, a denied status change, and reporter-safe closure in their own fixtures.

The dashboard replay in #111 remains the staff workflow for staging and diagnosing its own fixtures. The shared-log command tests authenticated requests, ID mapping, and fixture isolation directly. [Staff replay and diagnostics](incident-replay.md) · [Shared event format](simulation-contract.md)

## Verify the route contracts

```sh
PYTHONPATH=backend:packages backend/venv/bin/python -m unittest discover \
  -s simulation/tests/backend -v
```
