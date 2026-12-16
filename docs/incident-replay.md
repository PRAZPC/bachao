# Staff incident replay

The Incident Replay page is at /api/backend-dashboard/incident-replay. The page and its APIs require an active ADMIN or DISPATCHER account. Create a synthetic scenario, select the guardian with the incident’s matching reference, and run the lifecycle. Previous attempts and routing diagnostics are visible after refresh and after cleanup.

## Database setup and fixture identity

Set BACHAO_REPLAY_ENABLED=true. File-backed databases also require BACHAO_REPLAY_DB_URL to exactly match the application’s SQLAlchemy SQLite URL. Use a dedicated filename with a replay component, such as sqlite:///local-replay.sqlite. SQLite URI and query options are rejected. The check uses the active session’s database URL and checks the resolved filename as well. Use a file-backed SQLite database for staff workflows, concurrency, and restart testing. Use in-memory SQLite only for tests with a shared connection and sequential calls.

The incident must have source SIMULATION, a valid SIM reference, the exact synthetic description, and no reporter account. The guardian must have the replay email with the same reference suffix, the Guardian role, and both simulation certificate markers. Discovery and cleanup use these same marker checks. Replays require the two fixtures from the same scenario.

Execution history uses the unique incident reference, which new fixtures generate from a UUID. Integer incident and guardian IDs are retained as audit context and used for live relational lookups. A new fixture can reuse either row ID and still has independent history.

The first replay operation on a database from the original PR adds the fixture reference, lease column, and replacement index transactionally. Stop old backend processes before upgrading. Legacy attempts are associated with a live fixture only when the original paired timestamp markers and attempt start time establish the association. Cleaned or ambiguous audit rows retain their original IDs and events with an empty fixture reference. Legacy running attempts become interrupted during the upgrade.

## Execution and recovery

SQLite takes a write reservation with BEGIN IMMEDIATE before each claim, lifecycle checkpoint, renewal, or cleanup. A partial unique index permits one running attempt per fixture reference. Each attempt ID is also its ownership token. The worker checks the token, lease, and fixture identity inside every lifecycle write transaction.

The lease lasts 60 seconds. Checkpoints renew it, and a separate short database transaction renews it every 15 seconds during file-backed routing. Workers release the database lock while contacting OSRM, so different fixtures can route concurrently. If a process crashes or cannot renew its lease for a full lease interval, the next run may mark the old attempt interrupted and claim a successor. An expired worker cannot save results, add failure events, or change fixture state. Committed lifecycle history survives a process exit. A transaction that was in progress at exit rolls back. Pause or renewal delays beyond the lease can interrupt an otherwise healthy worker. Use one host with a stable system clock and a local SQLite file.

Acceptance, movement, arrival, and completion each commit their domain changes and audit checkpoints together. Completion also commits the execution’s completed status. On retry, the adapter checks the persisted incident state, guardian assignment, and ordered responses. It reuses committed transitions and records reconciliation when an older attempt lacks a checkpoint. Inconsistent fixtures produce a conflict and can be cleaned up. Unexpected failures roll back the current stage, preserve earlier checkpoints, and surface as server errors. The audit records a safe failure message while the request’s exception follows the server error path.

Cleanup is a single transaction. An active lease prevents deletion. Expired attempts can be marked interrupted as part of cleanup. Cleanup refuses to break references from unrelated incidents or responses. It retains execution and event history, and marks the attempts whose fixtures it removed. A failed deletion rolls back and, if the database remains available, stores a cleanup failure event.

## Routing and HTTP responses

Only the synthetic coordinates are sent to the public OSRM demo server. The existing route/distance callers keep their straight-line fallback. Replay records a safe category and message for unavailable routes, timeouts, provider errors, and malformed responses. The lifecycle continues when routing is unavailable. Neither raw provider responses nor exception strings are exposed in replay history.

The replay APIs return a structured detail object with code and message for domain errors. HTTP 403 covers disabled or unsafe databases and non-owned or mismatched fixtures. HTTP 404 covers missing fixtures. HTTP 409 covers active or completed attempts, inconsistent lifecycle data, interrupted ownership, and cleanup conflicts. FastAPI returns HTTP 422 for invalid path parameters. Authentication still returns HTTP 401 or 403, and page navigation redirects unauthenticated browsers to sign-in.

Replay calls the guardian response and validated location persistence services directly. Endpoint-level guardian alerts, tracking publications, WebSocket broadcasts, SMS, voice calls, and push notifications are outside this call path. Keep the replay database dedicated to synthetic fixtures and test staff accounts.

## Checks

Install backend/requirements-test.txt in the backend virtual environment. From the repository root:

```bash
PYTHONPATH=backend DATABASE_URL=sqlite:// python -m unittest discover -s backend/tests -p 'test_incident_replay.py' -v
node --test backend/tests/test_incident_replay_ui.cjs
```
