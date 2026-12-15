# Staff incident replay

The Incident Replay page is available to authenticated ADMIN and DISPATCHER staff at `/api/backend-dashboard/incident-replay`. All replay APIs are protected by the same `require_staff` dependency.

Replay is disabled unless `BACHAO_REPLAY_ENABLED=true`. It accepts an in-memory SQLite database, or a SQLite URL whose exact value is also set in `BACHAO_REPLAY_DB_URL`, whose URL contains `replay`, and whose URL is not the conventional `bachao.db`. The database URL is checked from the active SQLAlchemy connection. Never point this at production or a database containing real users.

Create a synthetic scenario from the page. It creates an incident with source `SIMULATION` and paired replay ownership markers, plus a guardian with replay-only email and simulation certificate markers. Replay uses the existing guardian response service for acceptance, arrival and completion, and the same validated location update operation used by the authenticated location endpoint for movement. Routing diagnostics use the existing OSRM demo route helper and report unavailable when it returns no route. Replay does not call the guardian endpoint over HTTP, invoke the location endpoint tracking publisher, or publish WebSocket events. The focused integration test mocks and asserts both WebSocket publish and location tracking publication remain untouched through a complete lifecycle. Repository call-path inspection found no outbound SMS, phone-call, push-notification or guardian-alert provider reachable from replay. The backend SMS route is inbound gateway intake only; SMS ingress, SOS broadcasts, severity alerts and organization alerts are separate application paths and are not called by replay. The normal authenticated location endpoint still follows its existing tracking publication path.

Each execution and lifecycle event is stored in `replay_executions` and `replay_events`. Dashboard refreshes retrieve this persisted history. Cleanup requires confirmation and deletes only replay incidents matching the source, reference and description markers, plus guardians matching both replay-only account and simulation certificate markers; execution/event history is retained with a cleanup marker.

Run the focused checks with the backend virtual environment:

```bash
PYTHONPATH=backend DATABASE_URL=sqlite:// backend/venv/bin/python -m unittest discover -s backend/tests -p 'test_incident_replay.py' -v
```

Install `backend/requirements-test.txt` in that virtual environment to run the FastAPI staff-route and authenticated guardian-location endpoint tests. The repository's normal `requirements.txt` remains the runtime dependency set.

The replay adapter is intentionally local to the staff interface. Future generated-fixture infrastructure (issue #145) can be connected by supplying fixture creation while retaining these execution/event records and staff routes.

Retries create linked execution attempts and consult persisted successful checkpoints so acceptance and movement are not repeated after a later failure. An active attempt is rejected, and a completed or resolved incident cannot be replayed. SQLite enforces one running execution per incident with a partial unique index; concurrent claims are rejected and are covered with a disposable file-backed SQLite test. Cleanup runs in one transaction; failures roll back fixture deletions and retain a cleanup failure event/status. Route-provider exceptions are recorded as unavailable diagnostics while the valid incident lifecycle continues. Staff-route authorization and authenticated location behavior have integration coverage. The dashboard has been exercised in a real browser against disposable SQLite, including lifecycle completion, a controlled movement failure, checkpointed retry, cleanup and unauthenticated redirect. There are no external delivery providers in this backend call graph to exercise; other production notification/broadcast paths are outside replay and were inspected but not executed. Do not use this feature as a production diagnostic or dispatch tool.
