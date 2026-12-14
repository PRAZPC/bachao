# Known Issues

Every known problem found while building Bachao, one block per issue (I-01 to I-103). Numbers are never reused or renumbered. GitHub issue numbers (for example #51) are separate from these I-numbers. Reorganised on 2026-12-06 (GitHub issue #51): no fact was removed, long entries were only cut into short bullets, and each entry keeps its original status tag word for word on the "Recorded state" line.

## How to read this file

- Severity is high, medium or low as the entry stated it; "not stated" means the old entry gave none.
- Status groups: Open (not fixed, or only a note or plan), Partly fixed (fixed or built but with a part still unverified or missing) and Fixed or closed.
- Verification words: "function-tested" means routes or functions were called on a throwaway copy of the database; "mock-tested" means helper logic was tested against fakes; "type-checked" means `tsc --noEmit` exited 0; "browser-checked" means the operator tried it in the browser; "read from code" means nothing was run. Nothing is verified on Android yet; those checks wait for the single Android round.
- Inside a block, bullets that start with "Update" are later notes; the newest state is usually in the last bullets.

## Index

| ID | Title | Severity | Status | Area |
|---|---|---|---|---|
| I-01 | API config lists endpoints the backend does not have | high | Open | API |
| I-02 | Online SOS path, redirect and type mismatches | not stated | Fixed or closed | API |
| I-03 | CORS from the web app | not stated | Fixed or closed | API |
| I-04 | Offline SMS used an invalid geohash | not stated | Fixed or closed | SMS |
| I-05 | SMS spec and app format disagree | medium | Partly fixed | SMS |
| I-06 | No SMS gateway code in the repository | medium | Open | SMS |
| I-07 | Offline Ready chip on sign-up | not stated | Fixed or closed | App |
| I-08 | Stale Metro cache after moving the project | low | Fixed or closed | Tooling |
| I-09 | Unused starter template folder | not stated | Fixed or closed | Cleanup |
| I-10 | Duplicate registration components | not stated | Fixed or closed | Cleanup |
| I-11 | Bachao and Bachau spellings | low | Open | Docs |
| I-12 | Console logging in the app | low | Partly fixed | App |
| I-13 | Hardcoded dev OTPs and no real tests | low | Open | Security |
| I-14 | File uploads sent as JSON | not stated | Fixed or closed | App |
| I-15 | Citizenship card front and back | not stated | Fixed or closed | Registration |
| I-16 | Emergency contact and blood group stored | not stated | Fixed or closed | Registration |
| I-17 | Volunteer form sends a real application | not stated | Fixed or closed | Registration |
| I-18 | Half-registered users after failed steps | not stated | Open | Registration |
| I-19 | WebSocket broadcast never sent | high | Partly fixed | WebSocket |
| I-20 | Bad incident type gave a 500 | medium | Partly fixed | API |
| I-21 | Active incidents route had no role check | not stated | Partly fixed | Security |
| I-22 | SOS could carry stale or fake coordinates | high | Partly fixed | SOS |
| I-23 | Profile screen shows real data | not stated | Fixed or closed | App |
| I-24 | Phone numbers compared as exact strings | not stated | Fixed or closed | API |
| I-25 | Token lifetime and no refresh | medium | Partly fixed | Security |
| I-26 | Global 401 handler not exercised | medium | Open | App |
| I-27 | Fixed OTP lets anyone log in | medium | Open | Security |
| I-28 | Unused auth files and types | low | Fixed or closed | Cleanup |
| I-29 | Staff dashboard needed no sign-in | not stated | Fixed or closed | Security |
| I-30 | Fake guardian prototype flow | not stated | Fixed or closed | App |
| I-31 | SECRET_KEY is the placeholder | high | Open | Security |
| I-32 | DEBUG on and SMS ingress open without a secret | high | Open | Security |
| I-33 | ValueErrors answered as plain 400 | low | Fixed or closed | API |
| I-34 | WebSocket token can reach logs | low | Open | Security |
| I-35 | README examples and api.json snapshot | low | Fixed or closed | Docs |
| I-36 | Rate limiter shared with the SMS gateway | not stated | Fixed or closed | SMS |
| I-37 | Staff dashboard figures were fake | not stated | Partly fixed | Staff dashboard |
| I-38 | Citizen nid shown in staff incident detail | low | Fixed or closed | Security |
| I-39 | No staff sign-out button | not stated | Fixed or closed | Staff dashboard |
| I-40 | Staff sign-in uses the dev OTP | medium | Open | Security |
| I-41 | Location confidence not shown for SMS sends | low | Open | App |
| I-42 | Retried SOS created a second incident | not stated | Fixed or closed | SOS |
| I-43 | tsc errors in template files | not stated | Fixed or closed | Tooling |
| I-44 | Unused offline types and old User fields | low | Fixed or closed | Cleanup |
| I-45 | Personal Threat and Robbery sent as General | medium | Partly fixed | SOS |
| I-46 | DATABASE_URL was ignored | not stated | Fixed or closed | Database |
| I-47 | @rnmapbox/maps fails in Expo Go | low | Open | App |
| I-48 | Newest incidents first | not stated | Fixed or closed | API |
| I-49 | Unfinished registration_sessions rows | not stated | Fixed or closed | Database |
| I-50 | Health response hard-codes the database name | low | Open | Deployment |
| I-51 | assign_admin.py works on SQLite only | low | Open | Deployment |
| I-52 | How DEBUG and error details work | low | Open | Deployment |
| I-53 | Move to Supabase (planned) | not stated | Open | Deployment |
| I-54 | Possible secrets in an old commit | low | Open | Security |
| I-55 | docker-compose not validated by Docker | low | Open | Deployment |
| I-56 | Guardian respond route hardening | medium | Partly fixed | Guardians |
| I-57 | SOS status route and sent screen | not stated | Fixed or closed | SOS |
| I-58 | Guardian alerts screen and location sharing | not stated | Partly fixed | Guardians |
| I-59 | Guardian applications | medium | Partly fixed | Guardians |
| I-60 | SMS gateway | medium | Partly fixed | SMS |
| I-61 | Organization onboarding | medium | Partly fixed | Organizations |
| I-62 | Organization emergency abilities | medium | Partly fixed | Organizations |
| I-63 | Organization alerts screen | medium | Fixed or closed | Organizations |
| I-64 | Old websocket helpers removed | not stated | Fixed or closed | Cleanup |
| I-65 | Live staff dashboard update and abilities | low | Partly fixed | Organizations |
| I-66 | Organization members screen | medium | Fixed or closed | Organizations |
| I-67 | Application details | medium | Partly fixed | Organizations |
| I-68 | Prototype screens not connected | low | Partly fixed | App |
| I-69 | register/step3 error handling | not stated | Fixed or closed | API |
| I-70 | Own photos served after the /uploads mount was removed | not stated | Fixed or closed | Security |
| I-71 | Volunteer registration | not stated | Partly fixed | Registration |
| I-72 | Untrue confirmation screen text | not stated | Fixed or closed | App |
| I-73 | Rejected volunteer photos deleted | low | Fixed or closed | Registration |
| I-74 | No own not-found screen | low | Open | App |
| I-75 | Incidents by type list was fake | low | Fixed or closed | Staff dashboard |
| I-76 | README said the dashboard was unauthenticated | low | Fixed or closed | Docs |
| I-77 | Severity scoring not validated | medium | Open | SOS |
| I-78 | Sub-type default in sos-preview | low | Fixed or closed | SOS |
| I-79 | Live guardian tracking not tested in use | medium | Open | Guardians |
| I-80 | Unconfirmed support address removed | low | Fixed or closed | App |
| I-81 | Recent Activity block not re-read | low | Open | Staff dashboard |
| I-82 | Alert-to-arrival time counting | low | Open | Staff dashboard |
| I-83 | api.json goes stale | low | Open | Docs |
| I-84 | Unused middleware config removed | not stated | Fixed or closed | Cleanup |
| I-85 | api-middleware.md may not match the code | low | Open | Docs |
| I-86 | Own photos on the profile screen | low | Open | App |
| I-87 | /ws/guardians event filtering | low | Open | WebSocket |
| I-88 | Guardian alerts socket client untested | low | Open | WebSocket |
| I-89 | Staff map tiles and Leaflet from public hosts | low | Open | Maps |
| I-90 | Staff details read the guardian from assigned_guardian_id | low | Fixed or closed | Staff dashboard |
| I-91 | App map tiles and web/WebView paths | low | Open | Maps |
| I-92 | Reporter live screen limits | medium | Open | SOS |
| I-93 | Staff status buttons may set IN_PROGRESS with no guardian | low | Open | Staff dashboard |
| I-94 | Role gating for active incidents | low | Open | Security |
| I-95 | Home map and place name limits | low | Open | Maps |
| I-96 | Road route limits | medium | Open | Maps |
| I-97 | Reject and reschedule limits | low | Open | Organizations |
| I-98 | Repository hygiene | low | Open | Repository |
| I-99 | Metrics routes need no sign-in | low | Open | Security |
| I-100 | Dashboard assign and unassign have no status checks | low | Open | Staff dashboard |
| I-101 | Registration photo upload checks only the declared type | low | Open | Registration |
| I-102 | Dispatch lists show the SMS sender phone number to guardians | low | Open | Privacy |
| I-103 | Stale comment about DATABASE_URL in the environment example | low | Fixed | Configuration |

## Open (42)

Not fixed, or only a note, a plan or a limit that is known.

### I-01 API config lists endpoints the backend does not have

- **Severity:** high | **Recorded state:** high, unverified | **Area:** API | **Original section:** API integration (app vs backend)
- `api.config.ts` lists endpoints the backend does not have: `/users/register`, `/users/verify-otp`, `/users/me`, `/users/refresh`, `/sos/{id}` (get, location, cancel, list), `/guardians` (list, get), `/guardians/{id}/approve` (backend uses `/guardians/approve/{id}`), `/sms/emergency`, `/sms/{id}/status`, `/sms/decode`, `/dashboard/*`.
- `AuthService`, `useAuth`, `SOSService`, `SMSService` are built on these.
- Need to check which are actually used by screens.

### I-06 No SMS gateway code in the repository

- **Severity:** medium | **Recorded state:** medium, verified by reading | **Area:** SMS | **Original section:** SMS protocol
- No SMS gateway code exists that posts to `/api/sms/ingress`.
- `backend/services/sms-ingest/main.py` is a one-line comment and its README is one sentence, so it is a placeholder.
- The ingress side does exist: `api/sms.py` takes an `SMSPayload` with a body and a separate sender (docstring: "SMS ingress from Android gateway"), `sms_decoder_local.py` parses "From : +977..." then "SOS-M-AAB-CCD", and `services/decoder.py` wraps it.
- The design intent looks like a gateway phone POSTing JSON to `/api/sms/ingress`, but how offline SMS reaches the backend (gateway phone, SMS service, or other) is still undecided.
- Sender numbers go through `UserService.get_user_by_phone`, which now canonicalizes (see I-24).

### I-11 Bachao and Bachau spellings

- **Severity:** low | **Recorded state:** low | **Area:** Docs | **Original section:** Template leftovers and cleanup
- Both "Bachao" and "Bachau" spellings (README, run_server.py, dashboards, app.json, sign-up.tsx, offline screens, smsEncoder, sms-core).

### I-13 Hardcoded dev OTPs and no real tests

- **Severity:** low | **Recorded state:** low, isolated, not fixed | **Area:** Security | **Original section:** Template leftovers and cleanup
- Hardcoded dev OTPs now live only in `backend/core/dev_otp.py` (VERIFY_PHONE_OTP=123456, LOGIN_OTP=1234, REGISTER_STEP1_OTP=123456; env `BACHAO_DEV_OTP`, default on).
- See I-27 for the risk.
- Dashboard sign-in is fixed (see I-29). docker-compose no longer references the missing `frontend/Dockerfile.dev` (changed 2026-12-03, not tested with Docker: the backend takes its settings from `backend/.env`, the frontend service was removed).
- Still open: no real tests.

### I-18 Half-registered users after failed steps

- **Severity:** not stated | **Recorded state:** open | **Area:** Registration | **Original section:** Registration slice (found while wiring auth)
- A new user whose steps 2/3 fail stays half-registered until the session expires; the app shows the backend message in an alert.

### I-26 Global 401 handler not exercised

- **Severity:** medium | **Recorded state:** medium | **Area:** App | **Original section:** Found while verifying login, session and online SOS (read from code unless marked)
- The global 401 handler (`services/session.ts`, `services/api/client.ts`) is implemented but not exercised: no signed-in screen makes an authenticated call yet, and `Session.check()` handles its own 401.
- It also only exists once `session.ts` is imported (today `index.tsx`, `(online)/_layout.tsx` and `profile.tsx` import it).

### I-27 Fixed OTP lets anyone log in

- **Severity:** medium | **Recorded state:** medium, dev-only | **Area:** Security | **Original section:** Found while verifying login, session and online SOS (read from code unless marked)
- With a fixed OTP, anyone who knows a registered number can log in as that user, and `/users/verify-phone` reveals whether a number is registered.
- Acceptable for a demo; must be replaced by a real OTP service before any real use.

### I-31 SECRET_KEY is the placeholder

- **Severity:** high | **Recorded state:** high, open, must fix before deployment | **Area:** Security | **Original section:** Found while merging and hardening (2026-12-03)
- `SECRET_KEY` is still the placeholder value.
- If the default is known, tokens can be forged.
- Replace it in `backend/.env` before any deployment.

### I-32 DEBUG on and SMS ingress open without a secret

- **Severity:** high | **Recorded state:** high, open, must fix before deployment | **Area:** Security | **Original section:** Found while merging and hardening (2026-12-03)
- DEBUG=True in `.env` adds dev CORS origins, and while `SMS_INGRESS_SECRET` is unset the SMS ingress endpoint stays open.
- Set DEBUG off and the secret before deployment.

### I-34 WebSocket token can reach logs

- **Severity:** low | **Recorded state:** low, open | **Area:** Security | **Original section:** Found while merging and hardening (2026-12-03)
- A WebSocket `?token=` can end up in uvicorn logs.
- The first-message form (`{"type":"auth","token":...}`) avoids this.
- No real client uses either form yet.

### I-40 Staff sign-in uses the dev OTP

- **Severity:** medium | **Recorded state:** medium, dev-only | **Area:** Security | **Original section:** Found while merging and hardening (2026-12-03)
- Staff sign-in uses the dev OTP (see I-27).
- It needs a real OTP service before deployment.

### I-41 Location confidence not shown for SMS sends

- **Severity:** low | **Recorded state:** low, open | **Area:** App | **Original section:** Found while merging and hardening (2026-12-03)
- Location confidence and search radius are now shown on the reporter live screen after an online send (helpers function-tested, the screen itself type-checked only and never run); the approximate-location banner on the review step already existed.
- They are not shown for SMS or offline sends, which never reach the live screen.

### I-47 @rnmapbox/maps fails in Expo Go

- **Severity:** low | **Recorded state:** low, open | **Area:** App | **Original section:** Found while merging and hardening (2026-12-03)
- `@rnmapbox/maps` fails in Expo Go.

### I-50 Health response hard-codes the database name

- **Severity:** low | **Recorded state:** low, open | **Area:** Deployment | **Original section:** Found while preparing the deployment (2026-12-03)
- The health response hard-codes the database name.
- `GET /api/health` in `backend/app/main.py` (line 136) always reports "SQLite with SQLAlchemy", even when `DATABASE_URL` points to another database (see I-46).
- It should report the engine's real dialect.
- Update 2026-12-06 (GitHub issue #55): the text is in the root route `GET /` (`root()` in `main.py`), not in `/api/health`, which returns only `{"status": "ok"}` (read from code). The remedy is the same: report the real database engine.

### I-51 assign_admin.py works on SQLite only

- **Severity:** low | **Recorded state:** low, open | **Area:** Deployment | **Original section:** Found while preparing the deployment (2026-12-03)
- `backend/assign_admin.py` opens the database with `sqlite3` directly, so it only works on the SQLite file and ignores `DATABASE_URL`.
- It must use the SQLAlchemy session before the move to PostgreSQL (I-53).

### I-52 How DEBUG and error details work

- **Severity:** low | **Recorded state:** low, open, information | **Area:** Deployment | **Original section:** Found while preparing the deployment (2026-12-03)
- The real setting is the lowercase `debug` in `backend/core/config.py` (default False); the upper-case `.env` key DEBUG reaches it (checked 2026-12-03 by loading `core.config`: DEBUG=true gave `debug` True, DEBUG=false gave False).
- With `debug` on, the local dev origins listed at the top of `config.py` are added to the CORS allow-list (`config.py` line 41).
- It does not control error details in responses: those use their own flag `EXPOSE_ERROR_DETAILS` (`main.py` lines 57-58).
- For the SMS ingress, an earlier read of the route found it stays open while `SMS_INGRESS_SECRET` is unset and debug is on, and answers 503 with debug off and no secret (not re-read now).
- `backend/.env` has a DEBUG key; its value was not read.
- Related to I-32.

### I-53 Move to Supabase (planned)

- **Severity:** not stated | **Recorded state:** planned, not started | **Area:** Deployment | **Original section:** Found while preparing the deployment (2026-12-03)
- Move the database and the uploaded files to Supabase (India, Mumbai region) later; the operator creates the project.
- Plan: (1) back up `bachao.db`; (2) create the tables from the models; (3) copy the rows and keep their ids; (4) reset the PostgreSQL id sequences; (5) verify row counts and checksums; (6) keep `bachao.db` as a fallback; (7) enable Row Level Security with no policies on every table (the backend connects as the `postgres` role, so it is not blocked); (8) use the pooled connection string for the server and the direct one for the one-time copy; (9) require SSL; (10) the operator sets a new `SECRET_KEY`, `SMS_INGRESS_SECRET` and `ALLOWED_ORIGINS` in `backend/.env` (changing `SECRET_KEY` logs everyone out).
- Uploads move to Supabase Storage (they are on local disk, 0 files at the last check, see I-46).
- Fix I-50 and I-51 first.
- Installed in the project venv (checked 2026-12-03): psycopg2-binary 2.9.11, alembic 1.17.2, SQLAlchemy 2.0.45.
- `backend/.env` still has `SUPABASE_URL`, `SUPABASE_KEY` and `SUPABASE_SERVICE_ROLE_KEY` entries (names only checked); whether any code uses them was not checked.

### I-54 Possible secrets in an old commit

- **Severity:** low | **Recorded state:** low, open | **Area:** Security | **Original section:** Found while preparing the deployment (2026-12-03)
- Commit 44bfd97 ("Repo fixes") touched 50 files (29 added, 20 modified, 1 deleted, 0 other).
- Checked on 2026-12-03 by counting matching lines only: pattern matches (line counts only) in: frontend/app/README.md (added: supabase.co 1); frontend/app/apps/expo-app/app/(online)/home.tsx (added: jwt-like 1).
- These are pattern matches, not confirmed secrets, and no values were read.
- If a real key or password sits in git history, rotate it.
- Follow-up (2026-12-03): the one JWT-like string that 44bfd97 added to `(online)/home.tsx` does not decode as a JWT payload, so it is probably not a token.
- It is no longer in the current file.
- Values were not printed.

### I-55 docker-compose not validated by Docker

- **Severity:** low | **Recorded state:** low, open | **Area:** Deployment | **Original section:** Found while preparing the deployment (2026-12-03)
- `docker-compose.yml` was syntax-checked on 2026-12-03 only as YAML: it parses with PyYAML 6.0.1 (system python3; the project venv has no yaml module), its services are backend, `frontend-dev` is gone and a service reads `./backend/.env`.
- `docker compose config -q` could not be completed (exit 1), so Docker did not validate the file.
- The stack was never started with Docker, so the images, ports and volumes are untested.

### I-74 No own not-found screen

- **Severity:** low | **Recorded state:** low | **Area:** App | **Original section:** Found while preparing the deployment (2026-12-03)
- With `app/(app)/+not-found.tsx` deleted (PR C), an unmatched route shows Expo Router's default screen.
- Add an own not-found screen in the UI/UX pass.

### I-77 Severity scoring not validated

- **Severity:** medium | **Recorded state:** medium, open | **Area:** SOS | **Original section:** Found while preparing the deployment (2026-12-03)
- Incident severity scoring (PR F) is not validated.
- The tiers in `backend/services/severity_tiers.py` were assigned by the author from the kind names and need review by a paramedic or dispatcher; dispatch protocol levels were not looked up.
- There is no outcome report (score against response time), so the weights cannot yet be tuned from real incidents.
- Scoring runs synchronously before the SOS reply is returned (it reads a few hundred rows and swallows its errors) and could move to a background task.
- Waiting time raises the order but never escalates, because there is no scheduler.
- The guardian alerts screen now has a websocket client that reloads the list on any server event, `INCIDENT_ESCALATED` included (see I-88: tested only against a fake socket), but nothing is highlighted for an escalated incident; the visible effects are the escalation flag, the note on the incident, the sort order, the staff page event and a list reload on the guardian screen.
- An offline SMS carries the kind code only when the phone knows the key.

### I-79 Live guardian tracking not tested in use

- **Severity:** medium | **Recorded state:** medium, open | **Area:** Guardians | **Original section:** Found while preparing the deployment (2026-12-03)
- Live guardian tracking (PR G) is text only and not tested in use.
- The staff incident details window now has a live map (see the staff map section in STATUS); the guardian alerts screen in the app now has a map too (see the incident map section in STATUS; it has never run on a phone), and the Google Maps button remains on the staff page.
- The phone sends only while the guardian alerts screen is open and the alert is ACCEPTED; sending in the background needs Android work (deferred).
- The pace numbers (assumed speed 10 m/s, 5 s floor, 60 s ceiling, 20 m stationary limit, 5 minute freshness) are assumptions in `backend/services/guardian_tracking.py`, not tuned on real trips.
- Only the latest position is kept, there is no history.
- The reporter's live screen (see the reporter live screen section in STATUS; never run) shows the distance, the accepted guardian's position on a map and a straight-line minutes-away estimate, through the status check that runs every 10 seconds (no socket).
- The staff line also shows after the guardian has ARRIVED (the age keeps growing and an old-position note appears after 5 minutes), and a row that becomes in progress shows its line only after the page reloads.
- Tracking was not tested for an incident a dispatcher assigned from the dashboard, only for one the guardian accepted.
- Each send uses the SOS position helper (`getLocationForSOS`), whose GPS timeout was not checked for this use.
- Real GPS sharing from a phone is still unverified (I-58).

### I-81 Recent Activity block not re-read

- **Severity:** low | **Recorded state:** low, open | **Area:** Staff dashboard | **Original section:** Found while preparing the deployment (2026-12-03)
- The Recent Activity block of the staff dashboard (the part after Quick Actions) was not re-read when I-75 was fixed.
- Only the incident type list, the Recent incidents table icons and colours, the arrival line and the Quick Actions block were checked, so Recent Activity may still hold text or figures that are not real.

### I-82 Alert-to-arrival time counting

- **Severity:** low | **Recorded state:** low, open | **Area:** Staff dashboard | **Original section:** Found while preparing the deployment (2026-12-03)
- The alert-to-arrival time on the staff dashboard is worked out when the page loads.
- It counts every ARRIVED response row that has a recorded arrival time, so an alert with two such rows would count twice; rows without an arrival time are ignored.
- Whether a guardian arriving makes an open dashboard reload by itself was not checked (the live reload from PR E is triggered by INCIDENT_STATUS_CHANGED).

### I-83 api.json goes stale

- **Severity:** low | **Recorded state:** low, open | **Area:** Docs | **Original section:** Found while preparing the deployment (2026-12-03)
- `backend/api/api.json` is a snapshot made by hand from `app.openapi()`.
- Nothing in the repository reads it and nothing checks that it still matches the routes, so it goes stale whenever a route is added or changed.
- The script that made it was not committed.

### I-85 api-middleware.md may not match the code

- **Severity:** low | **Recorded state:** low, open | **Area:** Docs | **Original section:** Found while preparing the deployment (2026-12-03)
- `expo-app/docs/api-middleware.md` now covers only the backend middleware.
- Its Python examples (which middlewares are enabled, the settings) were not compared with `backend/app/main.py` or `backend/middleware/`, so they may not match the code.

### I-86 Own photos on the profile screen

- **Severity:** low | **Recorded state:** low, open | **Area:** App | **Original section:** Found while preparing the deployment (2026-12-03)
- Own photos on the profile screen (I-70) were only mock-tested.
- Not verified: `response.arrayBuffer()` and `File.write` in the native runtime, the blob URL on web, how a large photo behaves.
- The request bypasses `ApiClient`, so a 401 does not sign the user out and there is no retry.
- Photos are fetched again on every visit (the backend sends no-store on purpose).
- The citizenship images are shown in full on screen, which is a shoulder-surfing risk the UI pass may want to soften (tap to reveal).
- The `UserProfile` type still lists `user_photo`, `citizenship_front`, `citizenship_back` and `nid`, which `GET /users/profile` does not return.

### I-87 /ws/guardians event filtering

- **Severity:** low | **Recorded state:** low, open | **Area:** WebSocket | **Original section:** Found while preparing the deployment (2026-12-03)
- `/ws/guardians` used to send every `GUARDIANS_PINGED` and `INCIDENT_ESCALATED` event, with the incident latitude and longitude, to every connected guardian, admin and dispatcher.
- Now these two events go only to staff and to the guardians the radius search found (the event's `guardians` list: the 5 nearest within 50 km, or up to 15 within 100 km on escalation); other events (for example `GUARDIAN_RESPONDED`, no coordinates) still go to everyone.
- Function-tested with fake sockets only, never watched on a real socket.
- Limits: a guardian outside the list gets no instant reload and relies on the 10 second check; only available, approved guardians with a stored position are in the list; staff status is read once when the socket connects, so a role change takes effect on the next connection; `GUARDIAN_RESPONDED` still reaches every guardian.

### I-88 Guardian alerts socket client untested

- **Severity:** low | **Recorded state:** low, open | **Area:** WebSocket | **Original section:** Found while preparing the deployment (2026-12-03)
- The guardian alerts socket client (`app/services/guardianSocket.ts` and `(online)/guardian-incidents.tsx`) was only tested against a fake socket with injected timers (10 checks) and by `tsc`.
- A real connection from Expo (web or Android) was never made, so the first-message auth, the 5 second reconnect and the live/off text on the screen are unverified.
- Any event reloads every connected guardian screen once, which is fine at this scale.
- Waits for the single Android round.

### I-89 Staff map tiles and Leaflet from public hosts

- **Severity:** low | **Recorded state:** low, open | **Area:** Maps | **Original section:** Found while preparing the deployment (2026-12-03)
- The staff incident map (`incoming_reports.html`) loads Leaflet from unpkg (same pinned version and integrity checksums as the old `components/OpenStreetMap.tsx`, since deleted) and tiles from the free public OpenStreetMap server, whose usage policy discourages heavy use: switch to a tile provider before deployment.
- There is no offline basemap, so with no internet the map box shows a message and the coordinates and the Google Maps button remain.
- A guardian position older than 5 minutes is not marked as old on the map (the table line still says so).
- The map was tested only against a fake Leaflet; the real library and tiles were never loaded (no browser checks, waits for the single test round).

### I-91 App map tiles and web/WebView paths

- **Severity:** low | **Recorded state:** low, open | **Area:** Maps | **Original section:** Found while preparing the deployment (2026-12-03)
- The app maps use the free public OpenStreetMap tile server (`tile.openstreetmap.org`), whose usage policy discourages heavy use: switch to a tile provider before deployment.
- Leaflet loads from unpkg, so there is no offline basemap and with no internet the map shows only its fallback message.
- The web iframe path and the phone WebView of `components/IncidentMap.tsx` are unverified (type-checked and mock-tested only; they wait for the Android round).
- The older `components/OpenStreetMap.tsx` has been deleted: Home moved to `IncidentMap` earlier and `(online)/sub-emergency.tsx` now uses it too (see the emergency type screen section in STATUS), so its problems (it treated the screen centre as the user, was sized to the whole window, put marker titles unescaped into JavaScript and only moved the centre after the page loaded) are gone with the file.
- Found while testing on the web, before the swaps: Home (`(online)/home.tsx`) shows no map because `react-native-webview` does not support the web (only the red text "React Native WebView does not support this platform."); React warns "Function components cannot be given refs" from `OpenStreetMap.tsx` on Home; Home shows "Location Unknown" (cause not checked; the location itself was cached and the geocoding call failed with the SDK 49 warning).
- Browser-checked (operator-confirmed) on the web: the `IncidentMap` iframe path loaded tiles on the guardian alerts screen and the organization alerts screen; the phone WebView and phone tiles stay unverified.
- Home now uses `IncidentMap` (mock-tested and type-checked only, not browser-checked): the web view message and the refs warning came from `OpenStreetMap.tsx` and should be gone from Home.
- "Location Unknown" was read from the code: the place-name lookup shared one `try` with the position, and an empty lookup result gave that text; the lookup is now separate (see I-95).
- The emergency type screen map is type-checked only, not browser-checked.
- See also I-89 for the staff page.

### I-92 Reporter live screen limits

- **Severity:** medium | **Recorded state:** medium, open | **Area:** SOS | **Original section:** Found while preparing the deployment (2026-12-03)
- Reporter live screen limits.
- The operator ran the screen on the web and reported that it worked (no per-step detail kept); it has never run on a phone (helpers and backend function-tested).
- A development-only road route now exists (see I-96): while the guardian is on the way the screen draws an OSRM road line and shows road time and distance; there is no turn-by-turn.
- When the lookup fails the screen falls back to minutes away as the straight-line distance at an assumed 10 m/s (untuned, `ASSUMED_SPEED_M_PER_S` in `backend/services/guardian_tracking.py`).
- The guardian pin moves in steps of up to 10 seconds because the reporter polls the status route every 10 seconds (no socket).
- The Call button dials the emergency number of that kind, not the guardian (no guardian phone is sent).
- SMS and offline reporters never see the screen (no reference to poll).
- The finished look waits for the UI pass.
- The privacy rule changed: the incident's own reporter now gets the accepted guardian's current position and road route while the guardian is on the way (staff get none from this route).
- Read from the design, not tested: someone who sends a false alert and gets it accepted learns the guardian's position for as long as the guardian is on the way; decide before deployment whether that is acceptable.

### I-93 Staff status buttons may set IN_PROGRESS with no guardian

- **Severity:** low | **Recorded state:** low, open | **Area:** Staff dashboard | **Original section:** Found while preparing the deployment (2026-12-03)
- Found while testing the map: the staff status buttons on the organization screen may set an incident IN_PROGRESS with no guardian, which hides it from guardians (the seed incident became IN_PROGRESS with no assigned guardian and no respond calls in the backend log).
- Which buttons were pressed was not asked; the cause is UNCONFIRMED.
- Not fixed.

### I-94 Role gating for active incidents

- **Severity:** low | **Recorded state:** low, open | **Area:** Security | **Original section:** Found while preparing the deployment (2026-12-03)
- Role gating: `GET /dispatch/incidents/active` shows all active incidents only to users whose `users.role` is GUARDIAN, DISPATCHER or ADMIN; a guardian row alone (role USER) sees only their own incidents.
- Update 2026-12-06 (GitHub issue #53): the approve route was read. `POST /api/guardians/approve/{guardian_id}` is admin-only and calls `GuardianService.approve_guardian`, which sets `users.role` to GUARDIAN when it was USER and leaves staff roles alone (read from code, not run). So approving does set the role; only the hand-set role in the real database remains.
- In the operator's real database the seed changed user 2's role to GUARDIAN by hand for map testing, and removing the seed did not set it back to USER.

### I-95 Home map and place name limits

- **Severity:** low | **Recorded state:** low, open | **Area:** Maps | **Original section:** Found while preparing the deployment (2026-12-03)
- Home map and place name limits.
- Home uses `IncidentMap` (mock-tested and type-checked only, not browser-checked).
- On the web the place name comes from the public Nominatim server (`nominatim.openstreetmap.org`): the user's coordinates go to a third party, its usage policy allows about one request a second and no heavy use, so a keyed free-tier provider is needed before deployment; successes are cached per position (4 decimals, 50 entries) and a failure falls back to the coordinates.
- On phones the name still comes from the Expo geocoder (unverified until the Android round).
- The `city` field is now empty, not "Kathmandu", when no name is found.
- Leaflet's own zoom buttons are hidden on Home, so pinch or scroll zoom can drift from the screen's zoom state and the next + or - press jumps from the stored zoom.
- The layer button was removed from Home.
- Operator observation: on his desktop browser the position is inexact and Google Maps was inexact for him too (probably a Wi-Fi or IP based position, not checked).
- `(online)/sub-emergency.tsx` now uses `IncidentMap` too, with the same blue pin rule and no layer button (type-checked only, not browser-checked; see I-91).

### I-96 Road route limits

- **Severity:** medium | **Recorded state:** medium, open | **Area:** Maps | **Original section:** Found while preparing the deployment (2026-12-03)
- Road route limits.
- The route comes from the public OSRM demo server (`router.project-osrm.org`), which is for development only: no guarantees, a usage policy, and the guardian and alert coordinates go to a third party.
- Before deployment switch to a keyed free-tier provider that needs no card (candidates, unverified: OpenRouteService, Geoapify, LocationIQ; check their current terms first).
- The time is a driving estimate without traffic.
- A lookup can hold one status poll for up to 4 seconds (cached about 30 seconds, a failure remembered 10 seconds).
- OpenStreetMap road coverage is uneven outside big cities.
- No turn-by-turn and no snapping of the user's own position to a road.
- The guardian alerts screen now draws the road route and road time on the current alert card only (the open-alerts list maps still show pins only, and Navigate still opens a Google Maps link).
- Function-tested and mock-tested only: the line was not browser-checked (the operator skipped it because his desktop position sits on the same tile as the alert) and has never run on a phone.
- The guardian screen route is function-tested, mock-tested and type-checked only, also not browser-checked.
- The staff incident map (`incoming_reports.html`) now draws the road route too, from the assigned guardian's stored position to the incident, only while the incident is IN_PROGRESS and the guardian is staff-assigned or ACCEPTED.
- The line is fixed when the details window is opened (the socket moves only the green pin, so the line does not follow it and is fetched again only when the window is reopened), and the lookup runs in a worker thread so the async handler is not blocked for up to 4 seconds.
- Function-tested (backend) and mock-tested (page) only, not browser-checked.

### I-97 Reject and reschedule limits

- **Severity:** low | **Recorded state:** low, open | **Area:** Organizations | **Original section:** Found while preparing the deployment (2026-12-03)
- Reject and reschedule limits.
- Function-tested (see the reject and reschedule section in STATUS): no bug found.
- There is no volunteer reschedule: a volunteer application has no meeting stage, so only organizations can be rescheduled (allowed while the stage is meeting_scheduled, refused after terms are agreed).
- Rejecting a volunteer deletes its photo files but keeps the document rows and the events, on purpose.
- If deleting a file fails it is only logged and the rejection still stands, so a photo can stay on disk; that failure path was not tested.
- Rejecting an organization does not delete its uploaded document file (read from the code, not tested), so the file stays on disk.
- The routes were called as functions, not over HTTP, and the real `uploads` folder was not used.

### I-98 Repository hygiene

- **Severity:** low | **Recorded state:** low, open | **Area:** Repository | **Original section:** Found while preparing the deployment (2026-12-03)
- Repository hygiene found while rewriting the README (read from the files, nothing run).
- There is no LICENSE file, so the README states no license (the old README claimed MIT; the owner must choose one).
- Update 2026-12-06 (GitHub issue #63): the owner chose MIT and a root `LICENSE` file was added, with the copyright line `Copyright (c) 2026 PRAZPC`. The README and CONTRIBUTING now state the licence. The other points in this issue are unchanged.
- Three Turbo daemon log files under `frontend/app/.turbo/daemon/` are tracked by git although `.turbo/` is not in `.gitignore`.
- `backend/Dockerfile` has `COPY ../packages ./packages` while the compose build context is `./backend`, so the copy points outside the context; the image was not built, so the Docker path is untested, and it uses Python 3.11 while development runs 3.14.
- The root `package.json` scripts `frontend:dev`, `frontend:build` and `frontend:test` use `cd frontend`, but the app is under `frontend/app/apps/expo-app`; `backend:test` runs `pytest` but no test files are committed, and there is no CI.
- Update for GitHub issue #136: `npm run dev` now uses the managed local workflow, and development tooling tests are committed. The legacy build and test scripts remain open. GitHub Actions now runs the Python and Expo checks on pull requests and pushes to `master`. Targeted ESLint on the original `(online)/sub-emergency.tsx` reports 22 unused-variable errors, counted across two rules, and a React Hook warning.
- The names Bachao and Bachau are both used (the package `@bachau/sms-core`, the spec title).
- `packages/sms-core/spec.md` still says the `SOS` prefix is required and its geohash is a placeholder, while the app sends `SMS` and the backend decoder accepts both; the spec was not reconciled.
- Update 2026-12-06 (docs PR, GitHub issue #57): the differences are now listed in `docs/sms-protocol.md`; the spec file itself is still unchanged.
- The README statements that the rate limiter and metrics live in process memory and that the geohash is 10 characters were carried over from the old README and not rechecked.
- Update 2026-12-06 (docs PR, GitHub issue #59): `frontend/app/LICENSE` exists and is the MIT licence of the MakerKit starter kit that the app workspace was built from (copyright line 2025 MakerKit). So the missing LICENSE file is the repository root only; whether that licence covers Bachao is for the owner to decide.

### I-99 Metrics routes need no sign-in

- **Severity:** low | **Recorded state:** low, open | **Area:** Security | **Original section:** Found while writing the API reference (2026-12-06, GitHub issue #55)
- `GET /api/metrics`, `GET /api/metrics/endpoint/{endpoint}` and `GET /api/metrics/summary` (`backend/api/metrics.py`) have no sign-in dependency and the router is registered without one, so anyone who can reach the server can read request counts, per-endpoint statistics and the error rate.
- Read from code only, not run. The counters live in process memory.
- Not fixed: protect the routes with the staff check or remove them before deployment.

### I-100 Dashboard assign and unassign have no status checks

- **Severity:** low | **Recorded state:** low, open | **Area:** Staff dashboard | **Original section:** Found while writing the API reference (2026-12-06, GitHub issue #55)
- `POST /api/backend-dashboard/assign-guardian` and `/unassign-guardian` (`backend/api/dashboard.py`) change an incident without looking at its current status.
- Assign refuses a guardian who is not available or not approved, but it sets an incident in any state, including RESOLVED, to IN_PROGRESS. It writes no `guardian_responses` row and publishes no WebSocket event.
- Unassign sets the status to ACTIVE whatever it was, so a resolved incident can be reopened, and frees the assigned guardian.
- Read from code only, not run. Related to I-93, which is about the organization status buttons. Not fixed.

### I-101 Registration photo upload checks only the declared type

- **Severity:** low | **Recorded state:** low, open | **Area:** Registration | **Original section:** Found while writing the API reference (2026-12-06, GitHub issue #55)
- `POST /api/users/register/step3` (`backend/api/user.py`) accepts the three photos after checking only the content type the client declares (image/jpeg, image/png or image/jpg). Unlike the guardian, organization and volunteer uploads, it does not check the file signature or the 5 MB limit.
- The only size limit is the 10 MB request limit set in `backend/app/main.py`; the middleware body was not read, so how it is enforced is unchecked.
- The stored file keeps the extension of the uploaded file name, so a file that is not an image can be stored under any extension. The photo routes send anything that is not a jpg or png as a plain download with `nosniff`, so it cannot render in a browser (I-70).
- Read from code only, not run. Not fixed.

### I-102 Dispatch lists show the SMS sender phone number to guardians

- **Severity:** low | **Recorded state:** low, open | **Area:** Privacy | **Original section:** Found while writing the API reference (2026-12-06, GitHub issue #55)
- `GET /api/dispatch/incidents` (`backend/api/dispatcher.py`) returns `sender_phone` and the creator name for every incident it lists. An approved guardian gets all active incidents, so every approved guardian can read the phone number of anyone who reported by SMS, wherever the incident is.
- `GET /api/dispatch/incidents/active` returns the creator name but not the phone number.
- Read from code only, not run. Decide before deployment whether guardians should see these fields. Not fixed.

## Partly fixed (19)

Fixed or built, but some part is unverified, untested in use or still missing.

### I-05 SMS spec and app format disagree

- **Severity:** medium | **Recorded state:** medium, partly fixed; function-tested | **Area:** SMS | **Original section:** SMS protocol
- `packages/sms-core/spec.md` says prefix `SOS` with a placeholder geohash.
- The app sends prefix `SMS` with a 10-char real geohash.
- Spec and app disagree; check what `/api/sms/ingress` really accepts.
- Update 2026-12-03 (found while reviewing the decoder): the decoder accepts both `SMS-` and `SOS-` prefixes, so the app's `SMS-` prefix is accepted.
- An earlier note saying the decoder uses `SOS-` was wrong.
- The spec file still disagrees with the app.
- Update 2026-12-06: the SMS format now has an optional fifth field, a two-character emergency kind code (`SMS-{TYPE}-{GEOHASH}-{ID}[-{KIND}]`), written by `app/utils/smsEncoder.ts` and read by `backend/sms_decoder_local.py`.
- Update 2026-12-06 (docs PR): `packages/sms-core` (encode.ts, decode.py, spec.md) now carries the optional kind code too (encode.ts takes `kindCode`, decode.py returns the raw two-character `kind_code`; the meaning of a code stays in `backend/services/sub_types.py`), and the README SMS format lines (near lines 60, 84, 259, 276, 460 and 489, plus the ingress example) show `[-{KIND}]`, with a paragraph on the kind code.
- The sms-core package is still not used by the backend.
- Function-tested with throwaway scripts (12 TypeScript and 15 Python checks); no test files are committed.
- Still open: spec.md still says `SOS` is the only prefix and still calls the geohash a placeholder although encode.ts has a real one, and spec.md says 160 characters at most while encode.ts allows 320.
- Update 2026-12-06 (docs PR, GitHub issue #57): `docs/sms-protocol.md` describes the format as the code handles it and lists the differences from spec.md in a table (prefix, geohash, length, errors, examples, ID length). It also records that `packages/sms-core/decode.py` accepts only `SOS`, and that the spec examples `SOS-F-abc123-DEF456` and `SOS-N-quick-FLOOD` are rejected because `a` and `i` are not geohash characters. spec.md itself is unchanged, so this issue stays open.
- `backend/services/sms-ingest/README.md` has no format line and was left as it is.

### I-12 Console logging in the app

- **Severity:** low | **Recorded state:** low, mostly fixed; type-checked only | **Area:** App | **Original section:** Template leftovers and cleanup
- `client.ts` no longer logs request bodies or response headers, and PR C removed the retry log, the token `console.error` calls and the base URL log.
- This change deleted four unused middleware files that held about 30 more logs (see I-84) and removed the logs that printed personal or position data: the session id and route params on the civilian profile screen, the SMS number and text in `sos-preview.tsx`, and the map click and found-location positions in `home.tsx`, `sub-emergency.tsx` and `OpenStreetMap.tsx`. 46 `console` calls remain in the app code.
- Most are plain error or status messages; they were not all read for content.
- The `[API]` lines in `client.ts` are guarded by `__DEV__`, and `locationService.ts` only prints messages and a distance, not coordinates (read from the grep listing, not line by line).
- `OpenStreetMap.tsx` has since been deleted, so the count of 46 is now lower; it was not recounted.

### I-19 WebSocket broadcast never sent

- **Severity:** high | **Recorded state:** high, fix on master, not verified | **Area:** WebSocket | **Original section:** Found while verifying login, session and online SOS (read from code unless marked)
- Commit e9c4772 ("send SOS broadcasts") addresses this.
- WebSocket delivery has not been tested, and no real client uses the sockets yet (WebSocket auth was added in efd35bd).
- Original finding: WebSocket broadcast never sends.
- `broadcast()` in `ws/incidents.py` and `ws/guardians.py` is a plain `def` that calls `connection.send_json(...)` without `await`, inside a bare `try/except: pass`, so nothing is sent and no error appears.
- Callers: `sos.py` (about lines 39 and 55) and `sms.py` (about lines 47 and 62), so the SMS path has the same bug.
- Neither manager prunes dead sockets, and `disconnect()` raises `ValueError` if the socket is already gone.

### I-20 Bad incident type gave a 500

- **Severity:** medium | **Recorded state:** medium, fix on master, not verified | **Area:** API | **Original section:** Found while verifying login, session and online SOS (read from code unless marked)
- Commit e9c4772 ("reject bad incident types") addresses this.
- Original finding: A bad incident type becomes a 500.
- `create_incident` raises `ValueError` on an unknown type and `sos.py` does not catch it.
- It should return 400 or 422.
- The app and backend type names also disagree (see I-02), so decide between mapping in the app or accepting aliases on the backend.

### I-21 Active incidents route had no role check

- **Severity:** not stated | **Recorded state:** fix on master, not tested | **Area:** Security | **Original section:** Found while verifying login, session and online SOS (read from code unless marked)
- Commit 75f7923 adds a role check so ordinary users only see their own active incidents.
- Original finding: `GET /api/dispatch/incidents/active` has no role check: any logged-in user sees all active incidents with creator names.
- `GET /api/dispatch/incidents` is role-aware (dispatchers and admins see all, guardians active ones, regular users their own).
- Update 2026-12-04: both routes now also answer 403 to a user with the GUARDIAN role who has no approved guardian record (function-tested on a throwaway database copy: no record, unapproved and approved cases; admin unchanged; not tried in the browser).

### I-22 SOS could carry stale or fake coordinates

- **Severity:** high | **Recorded state:** high, fixed on master; accuracy flags verified, refusal of the default location not tested | **Area:** SOS | **Original section:** Found while verifying login, session and online SOS (read from code unless marked)
- Commits f0c799e and d0fb377 send the last known position with accuracy flags and refuse to send the fake default location.
- The verified test incident stored accuracy 103 m, confidence approximate and radius 191 m.
- Original finding: An SOS can carry stale or fake coordinates.
- `LocationService.getCurrentLocation()` returns the cached location even after a fresh fix succeeded if it is within 5 km of the cache and the cache is under 30 minutes old.
- It silently falls back to a default Kathmandu location if permission is denied or GPS fails with no cache.
- Lines 170-302 of `locationService.ts` (`forceUpdateLocation`, `getDefaultLocation`, `getLocationDisplay`) have not been read yet.
- SOS should use a fresh fix, or refuse or clearly flag cached or default coordinates.

### I-25 Token lifetime and no refresh

- **Severity:** medium | **Recorded state:** medium, partly fixed | **Area:** Security | **Original section:** Found while verifying login, session and online SOS (read from code unless marked)
- Login tokens last 30 minutes (`create_user_token`) while the default in `core/auth.py` is 15 minutes, and there is no refresh (`API_ENDPOINTS.AUTH.REFRESH` is a stale stub).
- `get_current_user` returns 404, not 401, if the token's user no longer exists, so the global 401 handler will not fire for that case.
- An SOS sent with an expired token needs its own handling so the report is not lost.
- Update 2026-12-03: `get_current_user` now returns 401 for a deleted or inactive user (cec60a7, not tested). The login token lifetime was hard-coded to 30 minutes in `UserService.create_user_token`, and the `ACCESS_TOKEN_EXPIRE_MINUTES` setting was ignored. On this branch the token now uses that setting, and its default is 1440 minutes (24 hours), chosen by the operator as a stopgap so a token is less likely to expire mid-emergency. The value in `backend/.env` overrides the default and must be set by the operator. Verified on 2026-12-03 with `.env` set to 1440: the effective setting read 1440 and a token made by `create_user_token` lasted 1440.0 minutes. Not yet tested through a real login in the app. A real refresh flow is still wanted before deployment, and a longer lifetime means a stolen token stays useful longer (sign-out cannot revoke it, see I-39).

### I-37 Staff dashboard figures were fake

- **Severity:** not stated | **Recorded state:** mostly fixed in PR D; function-tested on a throwaway database copy by rendering the page through its route function, not looked at in a browser | **Area:** Staff dashboard | **Original section:** Found while merging and hardening (2026-12-03)
- The staff dashboard figures are real: average response time is alert created to guardian accepted, taken from the recorded responses (it says 'No accepted alerts yet' when there are none); the fake team cards became guardian counts (approved, available, waiting for approval); the fake System Health bars became the SMS versus app share of reports; the made-up +12.5% and 8.3% badges are gone; Recent Activity icons compared uppercase status values and never matched, now fixed.
- The type list, the Quick Actions and the time to the guardian arriving were made real later (I-75, I-82).

### I-45 Personal Threat and Robbery sent as General

- **Severity:** medium | **Recorded state:** medium, changed on this branch, not tested in the app | **Area:** SOS | **Original section:** Found while merging and hardening (2026-12-03)
- In `data/emergencyData.ts`, `safety/threat` (Personal Threat) and `safety/robbery` (Robbery) used backendCode G, so they went out as General.
- On 2026-12-03 the operator chose to send them as Police: both now use P (one place, separate fix: commit).
- Checked only by reading the file; not yet tested in the app.
- The threat and robbery entries in other categories already used P.

### I-56 Guardian respond route hardening

- **Severity:** medium | **Recorded state:** medium, backend fixed; accept, arrived and completed verified in the browser | **Area:** Guardians | **Original section:** Found while preparing the deployment (2026-12-03)
- The guardian response route `POST /api/guardians/respond/{incident_id}` trusts its caller too much (read from code, not tested): it never checks that the incident exists, so a DECLINED, ARRIVED or COMPLETED response for an unknown id is stored (only ACCEPTED fails, with 400); any approved guardian can record ARRIVED or COMPLETED for an incident they were never assigned; and a second guardian's ACCEPTED silently replaces the first, because `assign_guardian_to_incident` overwrites `assigned_guardian_id`.
- It also publishes nothing over WebSocket, does not mark the guardian busy (the dashboard assign route does), and in the code read nothing updates `total_responses` or `successful_responses`.
- Update: the route now answers 404 for an unknown incident, 403 when ARRIVED or COMPLETED comes from a guardian the alert is not assigned to, and 409 for ACCEPTED or DECLINED on an alert that is already taken or closed and for ARRIVED or COMPLETED on one that is no longer in progress.
- ACCEPTED is one conditional update, so two guardians cannot both take an alert; it marks the guardian busy and adds 1 to total_responses.
- COMPLETED resolves the alert, frees the guardian and adds 1 to successful_responses.
- The arrival estimate is limited to 0-1440 minutes and notes to 1000 characters.
- Every response publishes GUARDIAN_RESPONDED on the incident and guardian WebSockets (the route is now a plain def so the publish works).
- Checked by calling the route function on a throwaway copy of the database with the publish call replaced by a recorder, including a simulated lost race.
- The guardian alerts screen (app/(online)/guardian-incidents.tsx) now uses it.
- Verified in the browser on 2026-12-03 with user 1 accepting their own alert: ACCEPTED, ARRIVED and COMPLETED answered 200, the alert ended resolved, and the guardian was freed with both counters raised.
- Resolving the alert on COMPLETED is confirmed as the behaviour for now.
- Not verified live: DECLINED, the 403, 404 and 409 answers, two guardians competing, and the WebSocket events.
- The dashboard assign route (assign_guardian_to_incident in api/dashboard.py) was not changed.
- Update 2026-12-04: a guardian can no longer accept an alert created by their own user (403 'You cannot accept your own alert', function-tested on a throwaway database copy; someone else's alert is still accepted).
- The browser check above, with user 1 accepting their own alert, was made before this and cannot be repeated that way: test with an SMS incident that has no linked user or an alert from a second account.

### I-58 Guardian alerts screen and location sharing

- **Severity:** not stated | **Recorded state:** reload fixed and verified in the browser; smaller limits remain | **Area:** Guardians | **Original section:** Found while preparing the deployment (2026-12-03)
- The guardian alerts screen (app/(online)/guardian-incidents.tsx) reads /api/dispatch/incidents/active, which returns only ACTIVE alerts for a guardian.
- Once a guardian accepts, the alert is IN_PROGRESS and leaves that list.
- The screen used to keep it only in memory, so a reload lost it; it now reads the newest unfinished alert back from GET /api/guardians/my-alert.
- Declined alerts are hidden only on the screen and come back after a reload.
- The guardian position is sent only when the guardian goes available or taps Share my location, and only a fresh GPS fix is sent.
- Home asks /api/guardians/profile on every load to decide whether to show the Alerts button, which logs a 404 for people who are not guardians.
- Checked with mock tests of the logic and the request shapes and by tsc.
- In the browser on 2026-12-03 the Alerts button, the alert list, going available, accept, arrived and completed worked; Decline and Go unavailable were not tried.
- The reload fix was checked with 11 function-call tests on a throwaway database copy and in the browser on 2026-12-03: the panel came back after a reload following accept and arrived, and stayed gone after completed.
- Location sharing is not verified: the screen was reported to say Location shared, but the server log of that session shows no POST /api/guardians/location and the guardian had no stored position afterwards.
- On hold until it is tried in the Expo app on Android.
- Update 2026-12-06 (PR G): while an alert is ACCEPTED the screen now also sends the position repeatedly at the pace the server answers (function-tested only); the first manual send is unchanged.
- The question of why the earlier 'Location shared' left no request in the backend log is still open and is still waiting for the Android test.
- Update 2026-12-06 (real HTTP check): the guardian profile, availability and the form POST to `/api/guardians/location`, sent with the app's headers, were run against the real server on a throwaway database copy (port 8011) and all returned 200 and the position was stored.
- So the backend and the request shape are fine.
- The earlier 'Location shared' with no POST in the log is therefore on the app side (an old bundle or a different API URL) or a different backend process.
- Still waiting for the Android test round.

### I-59 Guardian applications

- **Severity:** medium | **Recorded state:** medium, partly fixed | **Area:** Guardians | **Original section:** Found while preparing the deployment (2026-12-03)
- Guardian applications.
- The backend gave the guardian role and availability before approval, and did not check the certificate file; both are fixed and tested by function calls on a throwaway database copy.
- The app form now sends the application (mock tests, then verified in the browser on 2026-12-03).
- The organization, zone, shift preference and specialization from the form are now stored and shown to staff (I-67).
- The staff dashboard (All Users page) now lets an admin view the certificate and approve; tested by function calls and verified in the browser on 2026-12-03.
- The stale registerGuardian service method and the unused app/hooks/useGuardians.ts that called it have been removed (type-checked).

### I-60 SMS gateway

- **Severity:** medium | **Recorded state:** medium, partly fixed | **Area:** SMS | **Original section:** Found while preparing the deployment (2026-12-03)
- SMS gateway.
- Repeated deliveries no longer create new incidents, senders match with or without the +977 code, and incoming sizes are limited (tested by function calls on a throwaway database copy).
- On 2026-12-03 a real text sent to an Android gateway phone was forwarded over the local network and stored as an incident; a repeated delivery was not tried on the phone.
- The app no longer opens a text to the placeholder 0000: `getForwardingReceiver()` returns nothing unless EXPO_PUBLIC_SMS_FORWARDING_RECEIVER is a plain phone number, and `sos-preview` then shows 'SMS number not set' with the real emergency number (the number check is function-tested; the alert itself is only type-checked, not run on a device).
- Open: the in-app SMS from Android to the gateway phone is not tested end to end; a repeated delivery from the phone is not tried; the general rate limit also applies to the gateway.
- Two deliveries of the same text arriving at the same moment are now stored once (a lock around the repeat check and the insert, which holds for one server process only; function-tested with 8 simultaneous calls on a throwaway database copy, not tried on the phone).
- Update 2026-12-04.

### I-61 Organization onboarding

- **Severity:** medium | **Recorded state:** medium, in progress; mid sign-up application, the staff stages followed live on the status screen, adding a member and the role picker browser-checked (operator-confirmed, with the backend log); rejection and rescheduling not browser-checked | **Area:** Organizations | **Original section:** Found while preparing the deployment (2026-12-03)
- Organization onboarding.
- Any signed-in user can apply (`POST /api/organizations/register`, name, type and a JPEG/PNG registration document up to 5 MB, hardened like the guardian certificate).
- Bachao staff then move it through stages on the dashboard (All Users page, panel 'Organization applications in progress', admins only): submitted, verified, meeting scheduled, terms agreed (needs and terms recorded after the meeting), approved; or rejected with a reason, after which the owner may apply again.
- Stages only move forward one step; every change is stored in `organization_events` with who, when and a note.
- The owner link in `organization_members` becomes active only on approval.
- After approval the owner can add registered users by phone (`POST /api/organizations/{id}/members`) and remove members (`DELETE /api/organizations/{id}/members/{user_id}`); the owner cannot be removed.
- `GET /api/organizations/mine` shows the owner or an active member their organization.
- Choices made: one non-rejected organization per owner, at most 50 members, staff actions through the dashboard only (no JWT admin routes).
- New tables are created by `create_all` at startup (the running dev server created the three empty tables in the real database on reload; no rows were added).
- Tested by 61 function-call checks on a throwaway database copy, and the dashboard template was compiled and rendered; on 2026-12-04 one application was taken through the apply form, the dashboard panel, viewing the document, verify, meeting, terms and approve in the browser (rejection, rescheduling and the member routes were function-tested only); the test rows and file were then removed.
- Open: what an approved organization may do in an emergency is undecided (no new roles, no dispatch); the meeting time is stored as typed with no time zone; member changes are not logged; the public `/uploads` mount has been removed, so uploaded documents and guardian certificates are no longer served by file URL and staff open them through the dashboard routes (the removal is function-tested, not browser-checked); the app form now sends the application (mock-tested, type-checked, browser-checked on 2026-12-04 as the signed-in admin with a 56 KB photo, and mid sign-up (operator-confirmed, with the backend log); mid sign-up it asks for the owner's age and uses the contact name and official email for the account), the app has a members screen (I-66) and a status screen `(online)/organization-status`, which shows the stage and, where the server sends them, the rejection reason, meeting and agreed terms, and refreshes about every 10 s; Home shows a "Status" item to anyone with an organization and the submitted screen opens it (logic mock-tested, type-checked, not browser-checked).
- A 5.6 MB photo (over the 5 MB limit) left the form on Sending until the app's 30 s timeout aborted it, while the server logged a 400 after 30.2 s; why the refusal took that long is unexplained, and the guardian form probably behaves the same (untested).
- Both forms now check the picked photo's size on the device and show 'Photo must be 5 MB or smaller.' at once (mock-tested and type-checked, not browser-checked; the check is skipped if the picker reports no size, and the server still refuses).
- The 30 s wait before the 400 on a 5.6 MB photo was seen once in the browser and never explained: probes against the server from WSL and from Windows were all fast, and the wait did not come back once the size check was in place (not reproduced; no cause found).

### I-62 Organization emergency abilities

- **Severity:** medium | **Recorded state:** medium, function-tested; alert delivery, member list and status change browser-checked through the I-63 screen; the staff abilities page not confirmed item by item; nothing on Android | **Area:** Organizations | **Original section:** Found while preparing the deployment (2026-12-03)
- Organization emergency abilities.
- What an approved organization may do in an emergency is data that staff edit on the dashboard page 'Emergency abilities' (`/api/backend-dashboard/abilities`, admin only), not code.
- An organization's abilities are its type's defaults (matched to `organization_type` by name, ignoring case and spacing) plus its own grants or denials; a member can use an ability only if their role (`organization_roles`, edited by staff; the names owner and member are kept) includes it; anything not granted is denied; only approved organizations count.
- Every change is written to `ability_audit_log`.
- The abilities themselves are defined in code (`ABILITIES` in `services/ability_service.py`) with typed parameters (choice lists and whole numbers); three exist and are enforced: `receive_alerts` (parameter: incident types, none means all), `view_incident_details`, `update_incident_status` (parameter: allowed statuses; also needs `receive_alerts`).
- SOS and SMS incidents now also send `ORGANIZATION_ALERT` (type, exact position, id; not the reporter) over `/ws/organizations` to the eligible members, and `GET /api/organizations/mine/incidents` and `POST /api/organizations/incidents/{id}/status` are the matching routes.
- Seeded once: roles owner, dispatcher, member, viewer and the type 'Medical Center' (Medical and Accident alerts).
- Gaps: alert delivery was first tested with fake sockets and later browser-checked through the I-63 screen; `manage_members` is now an ability (see I-65); the dashboard does not listen to the staff event an organization status change sends (I-63); types the app offers must be added on the page (it lists applied types with no setup); a user in two organizations acts for the first one whose role can receive alerts (I-65); the alert carries the caller's exact position to everyone with the ability.

### I-65 Live staff dashboard update and abilities

- **Severity:** low | **Recorded state:** low; the live dashboard update is function-tested only, not browser-checked | **Area:** Organizations | **Original section:** Found while preparing the deployment (2026-12-03)
- Organization abilities.
- Live update (PR E): `GET /api/backend-dashboard/ws-token` (staff only) returns a token that lives 5 minutes, because the staff session cookie is limited to the /api path and is never sent to /ws.
- The incoming-reports page and the dashboard overview call it, open `/ws/incidents`, send the token as the first message (not in the URL) and reload half a second after INCIDENT_STATUS_CHANGED.
- The timed reload stays as the fallback (30 s on incoming reports, 5 minutes on the overview), and the page reconnects after 15 s if the socket drops.
- The All Users page did not get the live update.
- Checked by 10 backend checks on a database copy (the route, the token lifetime, the real websocket auth function with a fake socket, refusal of a non-staff token and of a made-up token) and a syntax check of the page script; no browser has connected a real websocket yet.
- Earlier work, done and function-tested on a database copy: a user in two organizations acts for the first one (by membership order) whose role can receive alerts, and the abilities, list and status routes all use it (the status route no longer falls through to a second organization); roles can be renamed (members move with the role; the owner role is protected) and deleted when no member has them (audited); `manage_members` is an ability: the owner can always add and remove members, another member only if their role has it and the organization has it (type default or grant); the owner still cannot be removed; the app members screen (I-66) lists, adds and removes members and changes their roles; function-tested on a database copy; the owner's list, add and remove were browser-checked (I-66).

### I-67 Application details

- **Severity:** medium | **Recorded state:** medium, function-tested on a database copy and type-checked; the first set of details browser-checked on web; the contact phone and the approved lists function-tested only; nothing on Android | **Area:** Organizations | **Original section:** Found while preparing the deployment (2026-12-03)
- Application details.
- The organization form now sends zone, public or private, number of staff, shift hours, specialization, vehicles and equipment, and additional details; the guardian form sends organization, zone, shift preference and specialization.
- All are optional on the server (lengths checked, the staff count must be a whole number up to 100000) and stored in new columns on `organizations` and `guardians`, which `init_db` adds to an existing database at start-up.
- The staff All Users page shows them under each pending application.
- Browser-checked: both forms were submitted and the details appeared there.
- Added in PR E: the organization form's primary contact phone is saved in `organizations.contact_phone` (added at start-up like the other columns; checked as a 10-digit Nepal number with the +977 prefix optional, a bad value gives 400, empty means not given) and shown to staff with the other details.
- The All Users page now also lists approved organizations and approved guardians with the details they gave (admins only). 19 backend checks on a database copy, which include the migration on a table without the column and the page rendered through its route function; the app change is type-checked; none of this is browser-checked.

### I-68 Prototype screens not connected

- **Severity:** low | **Recorded state:** low | **Area:** App | **Original section:** Found while preparing the deployment (2026-12-03)
- Prototype screens that are not connected to the backend.
- `volunteer-kyc` was one of them until PR B (I-71).
- `guardian_acceptance` (mock guardian profiles, nothing opened it) is deleted in PR C.
- The guardian confirmation screen `application-submitted` is static but its text is now honest.

### I-71 Volunteer registration

- **Severity:** not stated | **Recorded state:** implemented; backend function-tested, app mock-tested and type-checked; not browser-checked | **Area:** Registration | **Original section:** Found while preparing the deployment (2026-12-03)
- Volunteer registration is real.
- New tables `volunteer_applications`, `volunteer_documents` and `volunteer_events` (the audit trail), one open application per user, a rejected user may apply again.
- Stages: submitted, verified, approved, rejected; each step moves one stage forward and a rejection needs a reason.
- The form sends license number, specialization, years of experience, organization and phone (stored as a contact phone, not verified and not the account phone) and up to six photos (only the profile photo is required, each must be a JPEG or PNG up to 5 MB).
- Photos are stored under generated names in `uploads/volunteer_documents`; only admins can open them from the staff page.
- Name and email from the form are used only mid sign-up, to create the account (which asks for an age).
- By the operator's decision an approved volunteer gets a status only: the role stays USER, there are no alerts or dispatch, and the status screen polls about every 10 s.

## Fixed or closed (42)

Fixed or closed; remaining notes are minor.

### I-02 Online SOS path, redirect and type mismatches

- **Severity:** not stated | **Recorded state:** fixed, verified | **Area:** API | **Original section:** API integration (app vs backend)
- Originally: SOS create calls `/api/sos`, but the backend route is `POST /api/sos/` (trailing slash).
- The server answers with a redirect.
- A browser blocks redirects on CORS preflight, so online SOS may fail on web.
- Findings (read from code, not tested): the real path is `POST /api/sos/` and the app calls `/sos` (API_ENDPOINTS.SOS.CREATE). Fix: declare `""` or register both paths, then test CORS for it.
- `SOSRequest` is `{type, lat, lng, device_id}`, all required, Bearer token required. `device_id` only lands in the incident description. Response: `{status, incident_id, database_id, guardians_notified}`.
- App side: `types.ts` `CreateSOSRequest` (`{emergency_type, description?, location, priority?}`) and the SOS `emergency_type` union do not match the backend. `SOSService.createSOS` and `hooks/useSOS.ts` exist but no screen uses them.
- `(offline)/sos-preview.tsx` `handleSendSOS` always takes the SMS route (button reads "SEND SMS ALERT") even when `useNetworkStatus().isOnline` is true, so the online POST is not wired.
- No device id source: expo-application, expo-device, expo-crypto and uuid are not in package.json.
- Type mapping: backend IncidentType values are Medical, Police, Fire, General, "Natural Disaster" (with a space), Accident. The app `FrontendToBackendTypeMap` (smsEncoder.ts) yields NaturalDisaster (no space), maps guardian and safety to General, and nothing maps to Accident. See I-20.
- Update 2026-12-03 (verified on merged master): `/sos-preview` now sends the SOS online and falls back to SMS, with a device id and backend-matching types. The backend log shows OPTIONS /api/sos 200 then POST /api/sos 200 from localhost:8081 with no redirect. The stored incident had source APP, type ACCIDENT and the device id in its description. The test incident was deleted afterwards. The Home SOS flow is still a fake prototype (see I-30).

### I-03 CORS from the web app

- **Severity:** not stated | **Recorded state:** fixed, verified | **Area:** API | **Original section:** API integration (app vs backend)
- CORS (originally `allow_origins=["*"]`) works from http://localhost:8081 for JSON and Bearer requests: the backend log showed OPTIONS /api/users/verify-phone 200, POST 200, then Bearer GET /api/users/profile 200.
- Update 2026-12-03: CORS is now an allow-list read from `ALLOWED_ORIGINS` (4fd54b1).
- Verified from localhost:8081 on merged master: login and the online SOS (OPTIONS /api/sos 200, POST 200) work.
- With DEBUG=True extra dev origins are allowed (see I-32).

### I-04 Offline SMS used an invalid geohash

- **Severity:** not stated | **Recorded state:** fixed, verified end to end | **Area:** SMS | **Original section:** SMS protocol
- Originally the offline fallback in `(offline)/sos-preview.tsx` builds `SMS-X-kathmandu-EMG...`.
- "kathmandu" is not a valid geohash (letters a, i, l, o are not in the geohash alphabet), so the gateway or backend would reject it.

### I-07 Offline Ready chip on sign-up

- **Severity:** not stated | **Recorded state:** done in PR D; not type-checked because the file has `// @ts-nocheck`, not browser-checked | **Area:** App | **Original section:** Web-specific
- The chip on `(auth)/sign-up.tsx` now uses `useNetworkStatus`: it shows 'Offline Ready' when the phone cannot reach the internet and 'Online' otherwise, and it opens the offline screens with `onPress` (a mouse click works).
- It always opens the offline screens, whatever the connection.

### I-08 Stale Metro cache after moving the project

- **Severity:** low | **Recorded state:** low | **Area:** Tooling | **Original section:** Web-specific
- Stale Metro cache after moving the project made the bundler look in the D: archive.
- Fix: start Expo with `--clear` once after moving or copying the project (verified, bundle compiled in 13.5s).

### I-09 Unused starter template folder

- **Severity:** not stated | **Recorded state:** closed in PR C | **Area:** Cleanup | **Original section:** Template leftovers and cleanup
- `app/(app)/*` was the unused starter template (`@kit/auth`, `@kit/supabase`, `@kit/ui`, `@kit/account`, Supabase env keys).
- Nothing reached it by import or by route string, so the folder is deleted (26 files together with `components/registration` and `components/settings`).
- The `@kit/ui` package is still used by `components/root-provider.tsx` and `components/theme-provider.tsx`.
- Type-checked only; not browser-checked.

### I-10 Duplicate registration components

- **Severity:** not stated | **Recorded state:** closed in PR C | **Area:** Cleanup | **Original section:** Template leftovers and cleanup
- Duplicate registration components: both copies (`components/registration/*` and `app/(app)/auth/registration/*`) are deleted; the real sign-up flow is under `app/(auth)`.

### I-14 File uploads sent as JSON

- **Severity:** not stated | **Recorded state:** fixed | **Area:** App | **Original section:** Registration slice (found while wiring auth)
- `client.ts` sent `Content-Type: application/json` on file uploads, so multipart bodies would be rejected.
- It also called `JSON.parse` on form-encoded bodies when logging, which made register step 2 fail before sending.
- Both fixed.

### I-15 Citizenship card front and back

- **Severity:** not stated | **Recorded state:** fixed, mock-tested and type-checked; not browser-checked | **Area:** Registration | **Original section:** Registration slice (found while wiring auth)
- The document screen now has a front slot and a back slot for the citizenship card, and Continue needs both.
- The registration draft keeps two images and sends each under its own field instead of the same image twice (9 mock-test checks on the draft; the screen is type-checked only).

### I-16 Emergency contact and blood group stored

- **Severity:** not stated | **Recorded state:** fixed, backend function-tested on a database copy; app mock-tested and type-checked; not browser-checked | **Area:** Registration | **Original section:** Registration slice (found while wiring auth)
- Emergency contact name and phone and blood group are now stored.
- The users table has three optional columns, added to an existing database at start-up by `ensure_user_profile_columns` in `core/init_db.py`.
- `register/step3` accepts the three values and checks them before any file is saved (name up to 100 characters, phone 7 to 20 characters of digits, spaces and + - ( ), blood group up to 20 letters, spaces, + or -); `GET /users/profile` returns them.
- The civilian form passes them through the registration draft, the profile screen shows them, and the staff All Users page shows them. 19 backend checks and 6 draft checks passed; `civilian.tsx` and `profile.tsx` are type-checked only.

### I-17 Volunteer form sends a real application

- **Severity:** not stated | **Recorded state:** fixed for volunteers, see I-71 | **Area:** Registration | **Original section:** Registration slice (found while wiring auth)
- The volunteer form now sends a real application.
- `register/step3` still always creates role USER: a volunteer is a user with an application, not a role.
- The guardian and organization forms were wired earlier (I-59, I-61).

### I-23 Profile screen shows real data

- **Severity:** not stated | **Recorded state:** fixed, browser-checked | **Area:** App | **Original section:** Found while verifying login, session and online SOS (read from code unless marked)
- `profile.tsx` now shows real data: the user from `/users/profile` and, for guardians, the status from `/guardians/profile`.
- The invented address, emergency contact, blood type, medical notes, SOS counts and the fake Edit/Save are removed.
- Still open: no profile editing, and the backend has no address, emergency contact, blood type or medical fields.
- Update 2026-12-04.

### I-24 Phone numbers compared as exact strings

- **Severity:** not stated | **Recorded state:** fixed, a7417e7 | **Area:** API | **Original section:** Found while verifying login, session and online SOS (read from code unless marked)
- Phone numbers were compared as exact strings, so `98XXXXXXXX` and `97798XXXXXXXX` were two different users, "+" or spaces gave 422, and `/login` with the 977 form gave 401.
- Fixed with one canonical form (the 10-digit national number) in `backend/core/phone.py`, used by `PhoneVerification`, the three user lookups, `/login` and the sign-up field.
- Verified live and in the browser.
- Side effect from testing the old backend: one stray `registration_sessions` row for a 13-digit number; it expires on its own within 24 hours and has not been deleted.

### I-28 Unused auth files and types

- **Severity:** low | **Recorded state:** low, fixed; type-checked only | **Area:** Cleanup | **Original section:** Found while verifying login, session and online SOS (read from code unless marked)
- `useAuth.ts` and `auth.service.ts` are not in the repository any more (not in the file list and nothing imports them; when they went was not traced).
- `UserService.logout`, which nothing called and which duplicated `Session.logout`, was removed.
- The stale auth request types `LoginRequest`, `RegisterRequest`, `AuthResponse` and `VerifyOTPRequest` still exist in `services/api/types.ts`; whether anything uses them was not checked.
- Update: the four stale types `LoginRequest`, `RegisterRequest`, `AuthResponse` and `VerifyOTPRequest` were found unused (whole-word search) and removed from `types.ts` (type-checked only).

### I-29 Staff dashboard needed no sign-in

- **Severity:** not stated | **Recorded state:** fixed, verified | **Area:** Security | **Original section:** Found while merging and hardening (2026-12-03)
- The backend dashboard and all `/api/backend-dashboard/*` routes needed no sign-in.
- Commit d80563b adds a staff sign-in (login dev OTP, 8-hour HttpOnly SameSite=Strict cookie) and requires an active ADMIN or DISPATCHER.
- Verified: the backend log shows an unauthenticated `GET /api/backend-dashboard` answered 303 to `/api/staff/login`, and after the sign-in the dashboard returned 200.

### I-30 Fake guardian prototype flow

- **Severity:** not stated | **Recorded state:** closed | **Area:** App | **Original section:** Found while merging and hardening (2026-12-03)
- `guardian_acceptance.tsx` and the Home SOS flow are a fake prototype.
- Pressing SOS from Home lands on a fake "Dr. Sujal Koirala" screen.
- The real flow only works at `/sos-preview`.
- Update 2026-12-03 (read from code, not tried in the browser): the Quick SOS button on Home already opens `/(offline)/sos-preview` (`handleSOS` in `home.tsx`, sub-type `general`).
- Only tapping a sub-emergency card on Home (`handleSubEmergencySelect`) opens the fake `guardian_acceptance` screen.
- In `(offline)/sub-emergency.tsx` the SOS button opens `sos-preview` without the emergency type, so it defaults to medical/accident.
- `(online)/sub-emergency.tsx` sends both handlers to `sos-preview`, but no `router.push` to that screen was found.
- Update 2026-12-03 (entry points): the Home sub-emergency cards now open `sos-preview` (76c8f53) and the offline sub-emergency SOS button keeps the emergency type (b1524c6).
- The operator confirmed in the browser that both open the SOS Alert screen with the right type.
- `guardian_acceptance.tsx` is no longer reachable from Home but is still a fake prototype; the real guardian response flow is not built.
- Update (PR C): `guardian_acceptance.tsx` is deleted (nothing opened it).
- Update 2026-12-06 (closed): the sentences above saying the real guardian response flow is not built are out of date.
- The real flow exists in `(online)/guardian-incidents.tsx` (alert list, accept, arrived, completed, reload from `GET /api/guardians/my-alert`) and the operator checked the Alerts button, the list, going available, accept, arrived and completed in the browser on 2026-12-03.
- The Home entry points open `sos-preview`.
- Remaining unverified parts of that flow are tracked in I-58, I-77 and I-79.

### I-33 ValueErrors answered as plain 400

- **Severity:** low | **Recorded state:** low, reviewed; no code change | **Area:** API | **Original section:** Found while merging and hardening (2026-12-03)
- The user and guardian APIs answer ten ValueErrors from their services as a plain 400 with the message text (five in `api/user.py`, five in `api/guardians.py`; `guardians.py` line 210 uses the status of its own error class and is not one of the ten).
- All 29 `raise ValueError` sites in the backend were read: the messages are fixed validation texts such as 'User not found', 'Invalid or expired session' or the phone number rule, and none carries internal details such as a path, a query or a stack trace.
- A few messages repeat a value the caller sent; whether every such message can reach these ten routes was not traced.
- The ValueErrors are kept as they are.
- If a stray ValueError from library code must answer 500 instead, a dedicated error class would be needed at about 20 raise sites; not done.

### I-35 README examples and api.json snapshot

- **Severity:** low | **Recorded state:** low, fixed; function-tested | **Area:** Docs | **Original section:** Found while merging and hardening (2026-12-03)
- The README curl and PowerShell examples for `/api/sms/ingress` send the `X-SMS-Secret` header (PR D).
- `backend/api/api.json` was an old snapshot with 30 paths and was regenerated from the running app (`app.openapi()`, on a throwaway database copy), so it now lists 55 paths: the volunteer, organization, staff sign-in, dashboard, SOS status and other routes that were missing, and `/api/sos` plus `/api/sos/{external_id}/status` in place of `/api/sos/`.
- Checked by comparing its paths with the app's route list.
- It is still a snapshot and will go stale again (see I-83).

### I-36 Rate limiter shared with the SMS gateway

- **Severity:** not stated | **Recorded state:** fixed in PR D; function-tested by calling the middleware directly, not tried with a real gateway phone | **Area:** SMS | **Original section:** Found while merging and hardening (2026-12-03)
- The rate limiter ran before the SMS secret check, so a gateway phone shared the 60/min and 1000/hour limit with ordinary traffic.
- The SMS route now has its own counters and limits (600/min, 10000/hour per IP); every other route keeps 60/min and 1000/hour, and the route still checks the shared secret itself.
- The counters are in memory and cover one process only.

### I-38 Citizen nid shown in staff incident detail

- **Severity:** low | **Recorded state:** low, decided: left as is | **Area:** Security | **Original section:** Found while merging and hardening (2026-12-03)
- The staff incident detail (`incident/{id}`) includes the citizen's `nid`.
- The route is staff-only and the staff page `incoming_reports.html` displays it on purpose, so it stays.
- Revisit only if non-staff clients ever use this route.

### I-39 No staff sign-out button

- **Severity:** not stated | **Recorded state:** fixed, verified | **Area:** Staff dashboard | **Original section:** Found while merging and hardening (2026-12-03)
- There was no staff logout button, so the 8-hour cookie could only be cleared through the API.
- The three dashboard pages (`backend_dashboard.html`, `incoming_reports.html`, `users_dashboard.html`) now have a fixed top-right "Sign out" form that posts to the existing `POST /api/staff/logout`.
- Verified by the operator in the browser on 2026-12-03: the button works, lands on the staff sign-in form, and opening `/api/backend-dashboard` afterwards returns to the sign-in form.
- The logout is cookie-only: a token already issued stays valid until it expires (8 hours), because the backend keeps no server-side session list.

### I-42 Retried SOS created a second incident

- **Severity:** not stated | **Recorded state:** fixed, function-tested and mock-tested; not browser-checked | **Area:** SOS | **Original section:** Found while merging and hardening (2026-12-03)
- A retried SOS no longer creates a second incident.
- The app sends one `request_id` per button press (retries reuse it) and `POST /api/sos` stores an incident once per id: the same user repeating an id gets the stored incident back with `duplicate: true` and nothing is rebroadcast; another user's id gets 409; a race on the id returns the stored incident. 14 backend checks on a database copy and 13 app checks passed.

### I-43 tsc errors in template files

- **Severity:** not stated | **Recorded state:** closed in PR C | **Area:** Tooling | **Original section:** Found while merging and hardening (2026-12-03)
- The seven `tsc` errors were all in the template files `components/registration/*` and `components/settings/*`.
- Those files are deleted and `tsc --noEmit` now exits 0 with 0 errors on this machine (Python 3.14.4, Node 24, pnpm 9.12.0).
- The new baseline is 0.

### I-44 Unused offline types and old User fields

- **Severity:** low | **Recorded state:** low, fixed; type-checked only | **Area:** Cleanup | **Original section:** Found while merging and hardening (2026-12-03)
- `getOfflineSubEmergencyTypes` (a table with different ids, no callers) is deleted, and the old `phone` and `full_name` fields are removed from the `User` type.
- The `full_name` field that was left in `RegisterRequest` in `services/api/types.ts` is now removed too; a grep found no other `full_name` in the app.
- The earlier note that `SubEmergencyTypeMap` is unused was wrong: `smsEncoder.ts` uses it, so it stays.

### I-46 DATABASE_URL was ignored

- **Severity:** not stated | **Recorded state:** code fixed, verified; Supabase move planned, not started | **Area:** Database | **Original section:** Found while merging and hardening (2026-12-03)
- `DATABASE_URL` was ignored because `core/database.py` hardcoded the database path.
- It now reads `settings.DATABASE_URL` (default `sqlite:///./bachao.db`, so the real database is unchanged); the SQLite-only `check_same_thread` option applies only to SQLite URLs.
- Verified on 2026-12-03: a throwaway `DATABASE_URL` in `/tmp` redirected the engine and the default still points at `./bachao.db`.
- The old `backend/.env` value was a PostgreSQL URL on port 54322 (probably a local Supabase leftover); it was commented out.
- Planned later: a Supabase project in the India (Mumbai) region for the database and for file storage, with row copy, id-sequence reset and Row Level Security on every table.
- Nothing of that is built.
- Uploaded photos still live on local disk.
- Update 2026-12-03 (restart): the backend was restarted on the new `core/database.py`; the startup log showed the tables created, "Database ready" and "Application startup complete" with no errors.
- The operator then confirmed in the browser that dashboard sign-out and sign-in, app login and an online SOS all worked (status codes were not seen by the runner).
- The SOS test incident (id 2) was deleted after a backup; incident 1 remains.

### I-48 Newest incidents first

- **Severity:** not stated | **Recorded state:** fixed, function-tested | **Area:** API | **Original section:** Found while merging and hardening (2026-12-03)
- `get_active_incidents` now lists the newest incidents first (checked in the I-42 backend test).

### I-49 Unfinished registration_sessions rows

- **Severity:** not stated | **Recorded state:** done, verified | **Area:** Database | **Original section:** Found while merging and hardening (2026-12-03)
- `registration_sessions` had 5 rows: one completed registration and four unfinished step-1 rows, one of them for a 13-digit number.
- On 2026-12-03 the operator chose deletion.
- The four unfinished rows were deleted after a backup (`bak/police-code-and-cleanup/`); the completed row was kept.
- Verified from the printed result (1 row remaining, is_completed = 1).

### I-57 SOS status route and sent screen

- **Severity:** not stated | **Recorded state:** fixed, verified in the browser; stale config entries remain | **Area:** SOS | **Original section:** Found while preparing the deployment (2026-12-03)
- The app had no way to learn what happened to its alert: only `POST /api/sos` existed.
- `GET /api/sos/{reference}/status` now returns the status and the accepting guardian's name, type, stage and arrival estimate; `reference` is the `incident_id` (UUID) that `POST /api/sos` returns.
- Only the creator, a dispatcher or an admin can read it; anyone else gets 404.
- It was tested by calling the route function on a throwaway copy of the database, and the response has no phone, email or ID number.
- The app still shows a fixed "sent" text, and `config/api.config.ts` still lists the stale `SOS.GET(id)` route.
- Update: the sent screen of /sos-preview now checks this route every 10 seconds (app/services/sosStatusPoller.ts) and shows Alert received, Guardian accepted (name and arrival estimate) or Resolved; the sentence above about a fixed "sent" text no longer applies.
- A failed check leaves the sent banner as it was.
- The calls use a 5 s timeout, no retries and no sign-in redirect on a 401 (ApiClient.get now accepts request options).
- Checked with mock tests of the polling logic and of the request options, and in the browser on 2026-12-03: the sent screen showed Alert received, Guardian accepted and Resolved, and the status calls answered 200.
- A stored guardian location was not needed to accept.
- From the code, an arrival does not change the banner title.
- The older SOS.GET(id), UPDATE_LOCATION(id) and CANCEL(id) entries in config/api.config.ts and SOSService.getSOS, updateSOSLocation and cancelSOS still point at routes that do not exist; left as they are.
- Update: the sent screen now shows 'Guardian arrived' when the guardian stage is ARRIVED (function-tested with a mock, not browser-checked).

### I-63 Organization alerts screen

- **Severity:** medium | **Recorded state:** medium, browser-checked by the operator; nothing on Android | **Area:** Organizations | **Original section:** Found while preparing the deployment (2026-12-03)
- Organization alerts screen for members.
- `GET /api/organizations/mine/abilities` (new) tells the app what the signed-in member may do (receive alerts, view details, allowed statuses) and answers 200 with "no" for non-members; Home shows an "Org alerts" item only when it says the member can receive alerts.
- The screen `(online)/organization-alerts` lists active incidents from `GET /api/organizations/mine/incidents` every 10 s and reloads at once when `/ws/organizations` sends ORGANIZATION_ALERT (token sent in the first message, reconnects every 5 s after a drop).
- Status buttons show only the statuses the role and organization allow and call `POST /api/organizations/incidents/{id}/status`.
- A status change now also publishes INCIDENT_STATUS_CHANGED on the staff channel (`/ws/incidents`); the dashboard pages do not listen to it yet; the reporter's sent screen shows the new status through its existing 10 s check.
- Function-tested on a database copy: abilities route, list, status change (allowed, refused, unknown, wrong role, non-member), staff event.
- Socket helper also tested with a fake socket.
- Browser-checked (operator-confirmed): member opens the screen from Home, a new SOS arrives, status buttons work, the change shows on the dashboard and on the reporter's sent screen.
- Not tested: Android, a member in two organizations, rejected or unapproved members in the browser.

### I-64 Old websocket helpers removed

- **Severity:** not stated | **Recorded state:** closed | **Area:** Cleanup | **Original section:** Found while preparing the deployment (2026-12-03)
- The older websocket helpers (`websocket.middleware.ts`) did not match the backend.
- They have been removed together with the unused monitoring service, alert notification service, two monitoring components, the middleware examples file and the monitoring setup guide (type-checked, not browser-checked).
- The organization alerts screen has its own socket code and did not use them.

### I-66 Organization members screen

- **Severity:** medium | **Recorded state:** medium, function-tested, mock-tested and type-checked; owner flow, role change and the auto-refreshing list browser-checked (operator-confirmed), plain member's view only confirmed as 'it all works', nothing on Android | **Area:** Organizations | **Original section:** Found while preparing the deployment (2026-12-03)
- Organization members screen.
- `GET /api/organizations/mine` now also sends `can_manage_members` once the organization is approved (true for the owner, and for a member whose role and organization have `manage_members`).
- The screen `(online)/organization-members` lists members with their roles and, only when that flag is true, lets the user add a member by phone number (`POST /api/organizations/{id}/members`) and remove one (`DELETE /api/organizations/{id}/members/{user_id}`, second tap confirms; the owner has no remove button).
- Home shows a "Members" item only for those people.
- People who may manage can also change a member's role (`POST /api/organizations/{id}/members/{user_id}/role`): any existing role except owner, and the owner's role cannot change, so a delegated manager can give someone else manager rights.
- The screen refreshes about every 10 s.
- The route is function-tested, the picker choices are mock-tested, the screen is type-checked.
- Gaps: new members start with the plain `member` role; role changes are not logged; a user in two organizations sees the one `GET /organizations/mine` returns (own organization first, otherwise the first active membership), which can differ from the acting organization of the alerts screen (I-65).

### I-69 register/step3 error handling

- **Severity:** not stated | **Recorded state:** fixed, function-tested | **Area:** API | **Original section:** Found while preparing the deployment (2026-12-03)
- `register/step3` now lets its own `HTTPException` through, so a wrong photo type returns the 400 'must be a JPEG or PNG image' instead of a 500.
- Found by reading the route while adding the profile values; fixed together with volunteer registration because volunteers sign up through the same route.

### I-70 Own photos served after the /uploads mount was removed

- **Severity:** not stated | **Recorded state:** fixed; backend function-tested, staff page compile-checked only, app part mock-tested and type-checked only | **Area:** Security | **Original section:** Found while preparing the deployment (2026-12-03)
- With the public `/uploads` mount gone, nothing served citizens' photos.
- Added `GET /api/users/profile/photo/{kind}` (the signed-in user's own `photo`, `citizenship_front` or `citizenship_back`) and the admin-only `GET /api/backend-dashboard/user-photo/{user_id}/{kind}`, which the staff All Users page links to.
- Both use one helper that takes only the file name of the stored path, sends anything that is not a jpg or png as a plain download (so an uploaded .html file cannot render), and sets `nosniff` and `no-store`. 17 backend checks passed; the admin check itself was stubbed in the test.
- The app part is now built: `app/services/profile-photo.ts` fetches the photo with the Bearer token and `(online)/profile.tsx` shows the user photo and the citizenship images (11 mock checks, tsc exit 0; not run in a browser or on a device, see I-86).

### I-72 Untrue confirmation screen text

- **Severity:** not stated | **Recorded state:** closed in PR C; type-checked only, not browser-checked | **Area:** App | **Original section:** Found while preparing the deployment (2026-12-03)
- Static text on the confirmation screens was not true.
- Removed or replaced: the `[Organization Name]` placeholder, the fake timeline, the email, push notification and background-check promises, the 24-48 hours claims and the 'Profile > Application Status' pointer.
- The dead 'View Application Status' button on `application-submitted` now opens the profile.
- The Medical ID/License star on the volunteer form is removed because nothing enforces it; whether it should be required is a product decision.
- Still shown and not verified: the support address `help@bachau.org` on `v-application-submitted`.

### I-73 Rejected volunteer photos deleted

- **Severity:** low | **Recorded state:** low, fixed for new rejections; function-tested | **Area:** Registration | **Original section:** Found while preparing the deployment (2026-12-03)
- When staff reject a volunteer application, its photos are now deleted from `uploads/volunteer_documents`; the database rows and the audit trail stay, so the staff document route answers 404 for a deleted photo.
- A photo that is already missing, or a failure while deleting, does not undo the rejection (it is logged).
- Only the generated file name is used, so a stored name cannot delete a file outside the folder.
- Photos of applications rejected before this change stay on disk, and nothing cleans them up.
- Not looked at in a browser.

### I-75 Incidents by type list was fake

- **Severity:** low | **Recorded state:** low, fixed; function-tested, not browser-checked | **Area:** Staff dashboard | **Original section:** Found while preparing the deployment (2026-12-03)
- The 'Incidents by type' list on the staff dashboard showed made-up shares (42%, 28%, 15%, 8%, 7%) and counts worked out from them, and its icons compared uppercase names that never matched the real values.
- It now lists all six real types (Medical, Police, Fire, General, Natural Disaster, Accident) with the real number of reports and the real share, biggest first, and the icons and colours of the Recent incidents table use the real values (Accident a car, General a user-shield, Natural Disaster a water drop).
- The four Quick Actions buttons that did nothing (Broadcast, Live Map, Export Data, Settings) were replaced by links to the incoming reports and users pages, a Refresh button and a Sign out button.
- The time from an alert being created to a guardian arriving is now shown under the average response time (see I-82).
- Checked on a throwaway database copy by rendering the page through its route function; the page was not looked at in a browser and no button was clicked.

### I-76 README said the dashboard was unauthenticated

- **Severity:** low | **Recorded state:** low, fixed; text only | **Area:** Docs | **Original section:** Found while preparing the deployment (2026-12-03)
- The README still says 'Dashboard routes are currently unauthenticated' and lists protecting them as a to-do (near lines 586 and 601), but the staff pages now need a staff sign-in (cookie, admin-only routes).
- Update 2026-12-06 (docs PR): corrected.
- The Backend Dashboard section of the README now describes the staff sign-in (the form, the 8-hour cookie, the admin-only routes, and what answers 303, 401 and 403), the caveat line says the sign-in still uses the hardcoded dev OTP, and the checklist item was reworded.
- The text was written from the code (`core/staff_auth.py`, `api/staff_auth.py`, `require_admin`) and was not checked in a browser or rendered on GitHub.

### I-78 Sub-type default in sos-preview

- **Severity:** low | **Recorded state:** low, fixed; helper behaviour function-tested, screen type-checked only | **Area:** SOS | **Original section:** Found while preparing the deployment (2026-12-03)
- `(offline)/sos-preview.tsx` (line 84) defaults the sub-type to 'accident' when the screen is opened without one, so such a report would be sent as `medical.accident`.
- Update 2026-12-06: fixed.
- The screen now defaults to an empty sub-type, so a report opened without a kind is sent by type only (no kind in the SMS, no `sub_type` in the online request).
- The Quick SOS buttons (Home, online sub-emergency, offline sub-emergency) no longer pass `general`, which is not a known kind; it was already scored by type only, so that part is a cleanup.
- Checked with a throwaway script (55 checks) on the real helpers `getSubEmergencyTypeById`, `getBackendCodeForEmergency`, `getSubTypeDisplayName`, `getSubTypeCode` and `encodeSMS` for every emergency type: with no kind or with `general` the SMS has 4 fields, with a real kind it has 5 and ends with the kind code.
- `sos-preview.tsx` was not rendered.

### I-80 Unconfirmed support address removed

- **Severity:** low | **Recorded state:** low, fixed; type-checked only | **Area:** App | **Original section:** Found while preparing the deployment (2026-12-03)
- The volunteer confirmation screen (`(auth)/(profile-forms)/v-application-submitted.tsx`) showed a Support row with `help@bachau.org`.
- Nothing in the repository shows that this address exists, so the row and its separator were removed instead of keeping a contact nobody has confirmed.
- If a real support address exists, it can be added back.
- Not looked at on a screen.

### I-84 Unused middleware config removed

- **Severity:** not stated | **Recorded state:** fixed, type-checked only | **Area:** Cleanup | **Original section:** Found while preparing the deployment (2026-12-03)
- `app/config/middleware.config.ts` was written for the four middleware files that were deleted.
- A search for the module path in quotes, `MIDDLEWARE_CONFIG` and `MiddlewareConfig` found no use in app code (only the barrel export and an old guide).
- The file, the `MIDDLEWARE_CONFIG` export and the stray `// Middleware exports` comment in `services/api/index.ts` were removed.
- `tsc --noEmit` exit 0; the app was not run.

### I-90 Staff details read the guardian from assigned_guardian_id

- **Severity:** low | **Recorded state:** low, closed | **Area:** Staff dashboard | **Original section:** Found while preparing the deployment (2026-12-03)
- The staff incident details route reads the guardian from `incident.assigned_guardian_id`.
- Checked in `backend/services/incident_service.py`: when a guardian accepts an alert, the single conditional update (the `claimed = ...` statement, from line 185) sets `assigned_guardian_id` (line 194) in the same update that sets the status to IN_PROGRESS (line 195), so a guardian's own acceptance does set the field and the green pin has a guardian to show.
- Read from the code only, not run in this check.
- The route is protected (the whole dashboard router uses `require_staff`).

### I-103 Stale comment about DATABASE_URL in the environment example

- **Severity:** low | **Recorded state:** low, open | **Area:** Configuration | **Original section:** Found while writing the setup guide (2026-12-06, GitHub issue #59)
- `backend/.env.example` says `DATABASE_URL` is "currently ignored by the code (core/database.py hardcodes the path)".
- `backend/core/database.py` reads `settings.DATABASE_URL` and applies the SQLite-only connection option when it starts with `sqlite`, so the comment is out of date.
- Update for GitHub issue #136: the example now explains that the setting is read and how relative SQLite paths resolve.

## Notes kept from the earlier version

These lines were in the old file outside the numbered issues and are kept as they were.

Found by reading code only unless marked verified. Severity: high / medium / low.
Updated 2026-12-03 after PRs #4, #5 and #6 were merged (origin/master 10a705e). "Verified" means the operator checked it in the browser or the backend log showed it. "Fix on master, not verified" means a commit exists but it has not been tested yet.
### Prototype stubs (intentional, to be built for real)

The app started as a UI prototype. These are known stubs, not bugs:
- Registration (phone and OTP, photos, citizen steps 2 and 3) and login are wired to the backend and verified in the browser. The guardian and organization forms are wired too (I-59, I-61); the volunteer form is wired too (I-71).
- The "Offline Ready" chip used to be a fake toggle; it now checks the connection (I-07, fixed in PR D).
- `api.config.ts` and `AuthService`/`SOSService`/`SMSService` describe an API that was planned, not the one the backend has (see I-01).
### Planned build order

1. Auth: phone, OTP, profile, photos, login, stored token.
2. Online SOS (needs the token).
3. Offline SMS: real connectivity check, valid geohash, SMS gateway to `/api/sms/ingress`.
4. Guardian network, live tracking, dashboard.
