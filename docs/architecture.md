# Backend architecture

How the Bachao backend is put together. Written from the code in `backend/` on 2026-12-06; the app (`frontend/app/apps/expo-app`) is not covered here. Parts of the backend that were not read in full are marked "not read". For known problems see [ISSUES.md](ISSUES.md); for what was tested and how see [STATUS.md](STATUS.md).

## Overview

One FastAPI application (`backend/app/main.py`, object `app`) with a SQLAlchemy ORM on SQLite (the URL comes from the `DATABASE_URL` setting). Three kinds of client use it: the mobile app (Bearer token), the staff dashboard pages in a browser (cookie), and an Android gateway phone that forwards SMS (shared secret header). Real-time updates go out over three WebSocket channels.

```mermaid
flowchart LR
  App[Mobile app] -->|"POST /api/sos"| API[FastAPI routers]
  GW[SMS gateway phone] -->|"POST /api/sms/ingress"| API
  Staff[Staff dashboard] -->|cookie| API
  API --> SVC[Services]
  SVC --> DB[(SQLite)]
  SVC --> WS[WebSocket managers]
  WS --> Staff
  WS --> App
```

## Folder layout (`backend/`)

| Folder | Holds |
|---|---|
| `app/main.py` | The app object, middleware order, router and WebSocket registration, start-up. |
| `api/` | Routers (HTTP routes): users, guardians, organizations, organization incidents, volunteers, SOS, SMS, dispatch, dashboard, dashboard abilities, staff sign-in, metrics, health. |
| `services/` | Business rules: incidents and guardian responses, guardian search and tracking, severity, SMS intake, organizations, abilities, volunteers, users, road routing. |
| `model/` | SQLAlchemy tables (`database_models.py`, `ability_models.py`). The other files in `model/` are small request models. |
| `core/` | Settings, database engine and session, token and staff authentication, SMS gateway secret, WebSocket authentication, phone and geohash helpers, start-up table upgrades. |
| `ws/` | One connection manager per WebSocket channel and the `publish` helper. |
| `middleware/` | Request-wide middleware. |
| `sms_decoder_local.py` | The SMS text decoder (wrapped by `services/decoder.py`). |

Routers call services; the services use the models and the database session from `core/database.py` (`get_db`, one session per request). Not every route body was read (the dashboard router is 843 lines and only its route list was read), so this doc does not claim that no route touches the database directly.

## Middleware

Middleware is added in reverse: the last one added runs first. The order a request passes through is:

1. Request ID
2. Timing (slow request threshold 1 s)
3. Logging
4. Rate limiter (60 per minute and 1000 per hour per client; the SMS gateway route has its own 600 per minute and 10000 per hour, see I-36)
5. API metrics
6. API versioning (default and only supported version 1)
7. Request validation (maximum request size 10 MB)
8. Compression (gzip, from 1024 bytes)
9. CORS (origins from `ALLOWED_ORIGINS`, plus local development origins while `debug` is on)
10. Error handler (innermost; whether 500 responses carry details is its own flag, `EXPOSE_ERROR_DETAILS`, not `debug`)

An authentication wrapper middleware exists in `middleware/` but is imported and not enabled. The middleware bodies were not read for this document. The rate limiter and metrics counters live in process memory.

## Authentication

| Who | How | Where |
|---|---|---|
| App user | Bearer JWT (HS256). The user must exist and be active, otherwise 401. | `core/auth.py` (`get_current_user`) |
| Staff (admin, dispatcher) | A Bearer header or the `bachao_staff_session` cookie. A browser GET for HTML without a session is redirected (303) to the sign-in form, other calls get 401, a signed-in user who is not staff gets 403. The cookie is HttpOnly, SameSite=Strict, lasts 8 hours, is limited to the `/api` path and is marked secure only over HTTPS. | `core/staff_auth.py`, `api/staff_auth.py` |
| SMS gateway | Header `X-SMS-Secret` compared in constant time: missing gives 401, wrong gives 403, no secret configured gives 503 (except while `debug` is on, then the route stays open). | `core/sms_auth.py` |
| WebSocket client | A token in the URL (`?token=`) or a first message `{"type":"auth","token":"..."}` within 5 seconds, answered by `{"event":"AUTH_OK"}`; otherwise the socket is closed with code 1008. | `core/ws_auth.py` |

Login and the staff sign-in currently use the development one-time codes in `core/dev_otp.py` (see I-27 and I-40). The whole dashboard router (`api/dashboard.py`) and the abilities page are protected by `require_staff`; some dashboard actions also call `require_admin`. The staff session cookie is not sent to `/ws`, so the dashboard asks `GET /api/backend-dashboard/ws-token` for a 5 minute token and sends it as the first socket message.

The `users.role` column holds USER, GUARDIAN, DISPATCHER or ADMIN. The GUARDIAN role only counts together with an approved guardian record. Approving a guardian (`GuardianService.approve_guardian`) sets the role to GUARDIAN when it was USER and leaves staff roles alone.

## From a report to an incident

### Online SOS (`POST /api/sos`)

1. The signed-in user's request carries type, position, device id and optionally a `request_id`, accuracy, age and a sub-type. A repeated `request_id` from the same user returns the stored incident (`duplicate: true`) and sends nothing again; another user's id gives 409.
2. `assess_location` turns accuracy and age into a confidence and a search radius, stored on the incident.
3. `IncidentService.create_incident` saves it with source `APP` and status ACTIVE. An unknown type gives 422.
4. `GuardianService.find_nearest_guardians` picks up to 5 available, approved guardians with a stored position within 50 km (Haversine distance).
5. Two broadcasts: `INCIDENT_CREATED` to staff and `GUARDIANS_PINGED` to staff and to the guardians found.
6. `notify_organizations` sends `ORGANIZATION_ALERT` to the members whose organization and role have the `receive_alerts` ability.
7. `score_and_escalate` works out severity. It never raises, so a scoring problem cannot fail the SOS.

### Offline SMS (`POST /api/sms/ingress`)

1. The gateway secret is checked, then the text is decoded (`SMS-` or `SOS-` prefix). A text that does not decode gives 422.
2. The sender is matched to a registered user by phone number variants (with or without +977).
3. A repeat is detected only when the text carries an ID: the same text, sender, position and type within 1 hour gives `status: duplicate` and the first incident. The check and the insert run under one lock, which holds for one server process only.
4. The incident is saved with source `SMS` and no location quality fields, then the same broadcasts, organization alert and scoring as above run (without the creator name).

### Reading the result

`GET /api/sos/{external_id}/status` is readable by the incident's creator, a dispatcher or an admin (anyone else gets 404). Only the creator gets the coordinates and, while the guardian is on the way, the guardian's position and the road route; the app polls it about every 10 seconds. `GET /api/dispatch/incidents` and `/incidents/active` list incidents by role: staff and approved guardians see all active ones, other users see their own.

## Incident life cycle

```mermaid
stateDiagram-v2
  [*] --> ACTIVE: report saved
  ACTIVE --> IN_PROGRESS: guardian accepts, or staff assign
  IN_PROGRESS --> RESOLVED: guardian completes
```

- `IncidentStatus` also has `CANCELLED`. The only code that sets it is the organization status route (`POST /api/organizations/incidents/{id}/status`), which lets a member with the right ability set IN_PROGRESS, RESOLVED or CANCELLED (see api.md); no other code that was read does.
- **Accept** (`GuardianResponseService.create_response`) is one conditional update that only succeeds while the incident is ACTIVE and has no guardian, so two guardians cannot both take it. It sets the guardian, the status IN_PROGRESS and the arrival estimate, marks the guardian busy and adds 1 to `total_responses`. A guardian cannot accept an alert created by their own user (403).
- **Declined** is allowed only on an open alert (409 otherwise).
- **Arrived** and **Completed** are allowed only for the assigned guardian (403) while the alert is IN_PROGRESS (409). Completed sets RESOLVED and `resolved_at`, frees the guardian and adds 1 to `successful_responses`.
- Every response is a row in `guardian_responses` (`ACCEPTED`, `DECLINED`, `ARRIVED`, `COMPLETED`), and the route publishes `GUARDIAN_RESPONDED` to the incident and guardian channels.
- `GET /api/guardians/my-alert` returns the newest IN_PROGRESS incident assigned to the guardian that they have not completed, with the stage and, while ACCEPTED and with a stored position, the road route.
- The dashboard has assign and unassign routes (`/backend-dashboard/assign-guardian`, `/unassign-guardian`, staff only). Assign refuses a guardian who is not available or not approved, then sets the guardian, the status IN_PROGRESS and marks the guardian busy; it does not check the incident's current status, writes no `guardian_responses` row and publishes no WebSocket event. Unassign sets the status back to ACTIVE whatever it was and frees the assigned guardian (see I-100). `IncidentService.assign_guardian_to_incident`, which has no checks at all, is a separate service function that these routes do not call; `update_incident_status` has no transition rules.

## Live guardian tracking

The phone sends its position to `POST /api/guardians/location`. While the guardian's alert is in the ACCEPTED stage the answer carries `next_update_in_s` (between 5 and 60 seconds, from the distance and an assumed speed of 10 m/s; 60 when the guardian barely moved), and the server publishes `GUARDIAN_LOCATION` to staff. Only the latest position is stored. The numbers are untuned assumptions (`services/guardian_tracking.py`, I-79). The reporter receives the position before the road route is ready. The route and driving estimate can arrive on a later status poll. #110

`services/routing.py` reads `OSRM_ROUTE_URL` from the backend environment. Set it to the full route endpoint, such as `http://osrm:5000/route/v1/driving`, when running your own OSRM service. Bachao appends the two coordinates and route options. The URL accepts HTTP or HTTPS and has no credentials, query string, or fragment. When unset, the backend uses the public OSRM demo for development. The configured provider receives both coordinates. [OSRM deployment guide](https://github.com/Project-OSRM/osrm-backend#using-docker) · [Public demo limits](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server)

## Severity

`services/severity.py` scores each new incident from 0 to 100 (levels critical, high, medium, low) from its type, the sub-type, nearby reports of the same type, repeat sends by the same person and, when a list is read, waiting time. The score only orders and raises priority; only the critical level escalates, once per incident (a note, a wider guardian search and `INCIDENT_ESCALATED`). The weights are guesses and not validated (I-77).

## WebSocket channels

| Path | Who may connect | What it sends |
|---|---|---|
| `/ws/incidents` | Admin and dispatcher | `INCIDENT_CREATED`, `GUARDIAN_RESPONDED`, `GUARDIAN_LOCATION`; `INCIDENT_STATUS_CHANGED` is sent by the organization status route. |
| `/ws/guardians` | Admin, dispatcher and guardian roles | `GUARDIANS_PINGED` and `INCIDENT_ESCALATED` only to staff and to the guardians listed in the event (they carry the incident position); every other event, such as `GUARDIAN_RESPONDED`, to every connection. |
| `/ws/organizations` | Any signed-in user | `ORGANIZATION_ALERT` only to the user ids named in the message (that key is removed before sending). |

Sync routes publish through `ws/publish.py`, which runs the async broadcast from a worker thread; a failed broadcast is logged and never turns a saved incident into an error. A failed send prunes the dead connection. The managers keep their connections in process memory, so there is one process and no fan-out between servers. The clients only listen: the server ignores what they send after authentication.

## Data model

Seventeen tables, created by `Base.metadata.create_all` at start-up.

| Group | Tables |
|---|---|
| People | `users`, `registration_sessions` (sign-up steps, expire) |
| Incidents | `incidents`, `guardian_responses` |
| Guardians | `guardians` (certificate, approval, availability, last position, counters) |
| Organizations | `organizations` (stage, details, document), `organization_members` (role name, active flag), `organization_events` (one row per stage change) |
| Volunteers | `volunteer_applications`, `volunteer_documents` (generated file names only), `volunteer_events` |
| Abilities | `organization_types`, `organization_type_abilities`, `organization_roles`, `organization_role_abilities`, `organization_ability_overrides`, `ability_audit_log` |

Key links: an incident has an optional creator (`creator_id`, empty for SMS from an unknown number) and an optional `assigned_guardian_id`; a guardian belongs to one user; guardian responses link an incident and a guardian. Enumerations: `UserRole`, `IncidentStatus`, `IncidentType` (Medical, Police, Fire, General, Natural Disaster, Accident), `OrganizationStage` (submitted, verified, meeting_scheduled, terms_agreed, approved, rejected), `VolunteerStage` (submitted, verified, approved, rejected).

An incident also stores location quality (accuracy, age, confidence, search radius), the optional `sub_type` and the severity fields (score, level, reasons, `escalated_at`). The abilities themselves (`receive_alerts`, `view_incident_details`, `update_incident_status`, `manage_members`) are defined in code in `services/ability_service.py` (not read in full for this document); staff edit which organization types, roles and organizations have them.

### Start-up and schema changes

`init_database()` runs `create_all`, then four functions that add missing columns to tables that already exist (incident location quality, application details, user profile, severity), then `seed_defaults` for the ability tables. `create_all` never alters an existing table and there is no migration tool: a new column on an old table needs a matching `ensure_*` entry in `core/init_db.py`.

### Files

Uploads live on local disk under `uploads/`: `user_photos`, `citizenship` and `certificates` are created at start-up, the organization and volunteer document folders on the first upload. There is no public `/uploads` mount; photos and documents are served by authenticated routes (the user's own photo route, and staff dashboard routes).

## Known limits of this design

- One process: WebSocket connections, the rate limiter, metrics and the SMS repeat lock are in memory. Several server processes would not share them.
- SQLite and local file storage; a move to PostgreSQL and object storage is planned and not started (I-53).
- No migration tool (see above).
- The three `/api/metrics` routes have no sign-in at all, so anyone who can reach the server can read the request counts (I-99).
- The root route (`GET /`) still says "SQLite with SQLAlchemy" whatever the database is; `/api/health` only returns `{"status": "ok"}` (I-50).
- Incident status changes have no transition rules outside the guardian response route (I-93, I-100).
- Role membership in an organization is a name (`organization_members.role`), not a foreign key to `organization_roles`, and `ability_audit_log` has no foreign keys.
