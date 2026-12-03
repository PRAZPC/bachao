# Known Issues

Found by reading code only unless marked verified. Severity: high / medium / low.

Updated 2026-12-03 after PRs #4, #5 and #6 were merged (origin/master 10a705e). "Verified" means the operator checked it in the browser or the backend log showed it. "Fix on master, not verified" means a commit exists but it has not been tested yet.

## API integration (app vs backend)
- **I-01 (high, unverified)** `api.config.ts` lists endpoints the backend does not have: `/users/register`, `/users/verify-otp`, `/users/me`, `/users/refresh`, `/sos/{id}` (get, location, cancel, list), `/guardians` (list, get), `/guardians/{id}/approve` (backend uses `/guardians/approve/{id}`), `/sms/emergency`, `/sms/{id}/status`, `/sms/decode`, `/dashboard/*`. `AuthService`, `useAuth`, `SOSService`, `SMSService` are built on these. Need to check which are actually used by screens.
- **I-02 (fixed, verified)** Originally: SOS create calls `/api/sos`, but the backend route is `POST /api/sos/` (trailing slash). The server answers with a redirect. A browser blocks redirects on CORS preflight, so online SOS may fail on web.
  - Findings (read from code, not tested): the real path is `POST /api/sos/` and the app calls `/sos` (API_ENDPOINTS.SOS.CREATE). Fix: declare `""` or register both paths, then test CORS for it.
  - `SOSRequest` is `{type, lat, lng, device_id}`, all required, Bearer token required. `device_id` only lands in the incident description. Response: `{status, incident_id, database_id, guardians_notified}`.
  - App side: `types.ts` `CreateSOSRequest` (`{emergency_type, description?, location, priority?}`) and the SOS `emergency_type` union do not match the backend. `SOSService.createSOS` and `hooks/useSOS.ts` exist but no screen uses them.
  - `(offline)/sos-preview.tsx` `handleSendSOS` always takes the SMS route (button reads "SEND SMS ALERT") even when `useNetworkStatus().isOnline` is true, so the online POST is not wired.
  - No device id source: expo-application, expo-device, expo-crypto and uuid are not in package.json.
  - Type mapping: backend IncidentType values are Medical, Police, Fire, General, "Natural Disaster" (with a space), Accident. The app `FrontendToBackendTypeMap` (smsEncoder.ts) yields NaturalDisaster (no space), maps guardian and safety to General, and nothing maps to Accident. See I-20.
  - Update 2026-12-03 (verified on merged master): `/sos-preview` now sends the SOS online and falls back to SMS, with a device id and backend-matching types. The backend log shows OPTIONS /api/sos 200 then POST /api/sos 200 from localhost:8081 with no redirect. The stored incident had source APP, type ACCIDENT and the device id in its description. The test incident was deleted afterwards. The Home SOS flow is still a fake prototype (see I-30).
- **I-03 (fixed, verified)** CORS (originally `allow_origins=["*"]`) works from http://localhost:8081 for JSON and Bearer requests: the backend log showed OPTIONS /api/users/verify-phone 200, POST 200, then Bearer GET /api/users/profile 200. Update 2026-12-03: CORS is now an allow-list read from `ALLOWED_ORIGINS` (4fd54b1). Verified from localhost:8081 on merged master: login and the online SOS (OPTIONS /api/sos 200, POST 200) work. With DEBUG=True extra dev origins are allowed (see I-32).

## SMS protocol
- **I-04 (fixed, verified end to end)** Originally the offline fallback in `(offline)/sos-preview.tsx` builds `SMS-X-kathmandu-EMG...`. "kathmandu" is not a valid geohash (letters a, i, l, o are not in the geohash alphabet), so the gateway or backend would reject it.
- **I-05 (medium)** `packages/sms-core/spec.md` says prefix `SOS` with a placeholder geohash. The app sends prefix `SMS` with a 10-char real geohash. Spec and app disagree; check what `/api/sms/ingress` really accepts. Update 2026-12-03 (found while reviewing the decoder): the decoder accepts both `SMS-` and `SOS-` prefixes, so the app's `SMS-` prefix is accepted. An earlier note saying the decoder uses `SOS-` was wrong. The spec file still disagrees with the app.
- **I-06 (medium, verified by reading)** No SMS gateway code exists that posts to `/api/sms/ingress`. `backend/services/sms-ingest/main.py` is a one-line comment and its README is one sentence, so it is a placeholder. The ingress side does exist: `api/sms.py` takes an `SMSPayload` with a body and a separate sender (docstring: "SMS ingress from Android gateway"), `sms_decoder_local.py` parses "From : +977..." then "SOS-M-AAB-CCD", and `services/decoder.py` wraps it. The design intent looks like a gateway phone POSTing JSON to `/api/sms/ingress`, but how offline SMS reaches the backend (gateway phone, SMS service, or other) is still undecided. Sender numbers go through `UserService.get_user_by_phone`, which now canonicalizes (see I-24).

## Web-specific
- **I-07 (low, intentional)** The "Offline Ready" button in `(auth)/sign-up.tsx` is a deliberate fake for the demo (no wifi detection yet) and uses `onTouchEnd`, which a mouse click does not fire in a browser. To build: real connectivity check, and `onPress` instead of `onTouchEnd`.
- **I-08 (low)** Stale Metro cache after moving the project made the bundler look in the D: archive. Fix: start Expo with `--clear` once after moving or copying the project (verified, bundle compiled in 13.5s).

## Template leftovers and cleanup
- **I-09 (medium)** `app/(app)/*` is the unused starter template (`@kit/auth`, `@kit/supabase`, `@kit/ui`, `@kit/account`, Supabase env keys). It also has `(main)/index.tsx`, which may clash with `app/index.tsx` for route `/`. Decide: remove or isolate.
- **I-10 (low)** Duplicate registration components: `components/registration/*` and `app/(app)/auth/registration/*`.
- **I-11 (low)** Both "Bachao" and "Bachau" spellings (README, run_server.py, dashboards, app.json, sign-up.tsx, offline screens, smsEncoder, sms-core).
- **I-12 (low, mostly fixed)** `client.ts` no longer logs request bodies or response headers (commits f20754f and 894ae67). Still to remove: the retry-attempt log in `client.ts`, the `console.error` calls in token get/set/remove, and the base URL log in `api.config.ts`. Other files have not been audited.
- **I-13 (low, isolated, not fixed)** Hardcoded dev OTPs now live only in `backend/core/dev_otp.py` (VERIFY_PHONE_OTP=123456, LOGIN_OTP=1234, REGISTER_STEP1_OTP=123456; env `BACHAO_DEV_OTP`, default on). See I-27 for the risk. Dashboard sign-in is fixed (see I-29). Still open: docker-compose references the missing `frontend/Dockerfile.dev`; no real tests.

## Prototype stubs (intentional, to be built for real)
The app started as a UI prototype. These are known stubs, not bugs:
- Registration (phone and OTP, photos, citizen steps 2 and 3) and login are wired to the backend and verified in the browser. The guardian, volunteer and organization forms are not wired (see I-17).
- "Offline Ready" is a fake toggle (see I-07).
- `api.config.ts` and `AuthService`/`SOSService`/`SMSService` describe an API that was planned, not the one the backend has (see I-01).

## Planned build order
1. Auth: phone, OTP, profile, photos, login, stored token.
2. Online SOS (needs the token).
3. Offline SMS: real connectivity check, valid geohash, SMS gateway to `/api/sms/ingress`.
4. Guardian network, live tracking, dashboard.

## Registration slice (found while wiring auth)
- **I-14 (fixed)** `client.ts` sent `Content-Type: application/json` on file uploads, so multipart bodies would be rejected. It also called `JSON.parse` on form-encoded bodies when logging, which made register step 2 fail before sending. Both fixed.
- **I-15 (open, stopgap)** The document screen has one citizenship slot, but the backend needs front and back. The same image is currently sent for both. Needs a second slot in the UI.
- **I-16 (open)** Emergency contact and blood group are collected on the citizen form but the backend has no fields for them yet, so they are not saved.
- **I-17 (open)** Guardian, volunteer and organization forms are not wired. The backend `register/step3` always creates role USER; guardians need `/api/guardians/register`.
- **I-18 (open)** A new user whose steps 2/3 fail stays half-registered until the session expires; the app shows the backend message in an alert.


## Found while verifying login, session and online SOS (read from code unless marked)
- **I-19 (high, fix on master, not verified)** Commit e9c4772 ("send SOS broadcasts") addresses this. WebSocket delivery has not been tested, and no real client uses the sockets yet (WebSocket auth was added in efd35bd). Original finding: WebSocket broadcast never sends. `broadcast()` in `ws/incidents.py` and `ws/guardians.py` is a plain `def` that calls `connection.send_json(...)` without `await`, inside a bare `try/except: pass`, so nothing is sent and no error appears. Callers: `sos.py` (about lines 39 and 55) and `sms.py` (about lines 47 and 62), so the SMS path has the same bug. Neither manager prunes dead sockets, and `disconnect()` raises `ValueError` if the socket is already gone.
- **I-20 (medium, fix on master, not verified)** Commit e9c4772 ("reject bad incident types") addresses this. Original finding: A bad incident type becomes a 500. `create_incident` raises `ValueError` on an unknown type and `sos.py` does not catch it. It should return 400 or 422. The app and backend type names also disagree (see I-02), so decide between mapping in the app or accepting aliases on the backend.
- **I-21 (fix on master, not tested)** Commit 75f7923 adds a role check so ordinary users only see their own active incidents. Original finding: `GET /api/dispatch/incidents/active` has no role check: any logged-in user sees all active incidents with creator names. `GET /api/dispatch/incidents` is role-aware (dispatchers and admins see all, guardians active ones, regular users their own).
- **I-22 (high, fixed on master; accuracy flags verified, refusal of the default location not tested)** Commits f0c799e and d0fb377 send the last known position with accuracy flags and refuse to send the fake default location. The verified test incident stored accuracy 103 m, confidence approximate and radius 191 m. Original finding: An SOS can carry stale or fake coordinates. `LocationService.getCurrentLocation()` returns the cached location even after a fresh fix succeeded if it is within 5 km of the cache and the cache is under 30 minutes old. It silently falls back to a default Kathmandu location if permission is denied or GPS fails with no cache. Lines 170-302 of `locationService.ts` (`forceUpdateLocation`, `getDefaultLocation`, `getLocationDisplay`) have not been read yet. SOS should use a fresh fix, or refuse or clearly flag cached or default coordinates.
- **I-23 (low)** `profile.tsx` is a static mock (fake name, phone and stats; the "Profile Updated" alert is not wired). Only Log out is real.
- **I-24 (fixed, a7417e7)** Phone numbers were compared as exact strings, so `98XXXXXXXX` and `97798XXXXXXXX` were two different users, "+" or spaces gave 422, and `/login` with the 977 form gave 401. Fixed with one canonical form (the 10-digit national number) in `backend/core/phone.py`, used by `PhoneVerification`, the three user lookups, `/login` and the sign-up field. Verified live and in the browser. Side effect from testing the old backend: one stray `registration_sessions` row for a 13-digit number; it expires on its own within 24 hours and has not been deleted.
- **I-25 (medium, partly fixed)** Login tokens last 30 minutes (`create_user_token`) while the default in `core/auth.py` is 15 minutes, and there is no refresh (`API_ENDPOINTS.AUTH.REFRESH` is a stale stub). `get_current_user` returns 404, not 401, if the token's user no longer exists, so the global 401 handler will not fire for that case. An SOS sent with an expired token needs its own handling so the report is not lost.
  - Update 2026-12-03: `get_current_user` now returns 401 for a deleted or inactive user (cec60a7, not tested). The login token lifetime was hard-coded to 30 minutes in `UserService.create_user_token`, and the `ACCESS_TOKEN_EXPIRE_MINUTES` setting was ignored. On this branch the token now uses that setting, and its default is 1440 minutes (24 hours), chosen by the operator as a stopgap so a token is less likely to expire mid-emergency. The value in `backend/.env` overrides the default and must be set by the operator. Verified on 2026-12-03 with `.env` set to 1440: the effective setting read 1440 and a token made by `create_user_token` lasted 1440.0 minutes. Not yet tested through a real login in the app. A real refresh flow is still wanted before deployment, and a longer lifetime means a stolen token stays useful longer (sign-out cannot revoke it, see I-39).
- **I-26 (medium)** The global 401 handler (`services/session.ts`, `services/api/client.ts`) is implemented but not exercised: no signed-in screen makes an authenticated call yet, and `Session.check()` handles its own 401. It also only exists once `session.ts` is imported (today `index.tsx`, `(online)/_layout.tsx` and `profile.tsx` import it).
- **I-27 (medium, dev-only)** With a fixed OTP, anyone who knows a registered number can log in as that user, and `/users/verify-phone` reveals whether a number is registered. Acceptable for a demo; must be replaced by a real OTP service before any real use.
- **I-28 (low)** Dead or duplicate auth code: `useAuth.ts` and `auth.service.ts` target stale endpoints (see I-01), `UserService.logout` duplicates `Session.logout`, and `(app)/auth/*` looks like leftover template auth (reachability unconfirmed; see I-09).


## Found while merging and hardening (2026-12-03)
- **I-29 (fixed, verified)** The backend dashboard and all `/api/backend-dashboard/*` routes needed no sign-in. Commit d80563b adds a staff sign-in (login dev OTP, 8-hour HttpOnly SameSite=Strict cookie) and requires an active ADMIN or DISPATCHER. Verified: the backend log shows an unauthenticated `GET /api/backend-dashboard` answered 303 to `/api/staff/login`, and after the sign-in the dashboard returned 200.
- **I-30 (high, open)** `guardian_acceptance.tsx` and the Home SOS flow are a fake prototype. Pressing SOS from Home lands on a fake "Dr. Sujal Koirala" screen. The real flow only works at `/sos-preview`.
- **I-31 (high, open, must fix before deployment)** `SECRET_KEY` is still the placeholder value. If the default is known, tokens can be forged. Replace it in `backend/.env` before any deployment.
- **I-32 (high, open, must fix before deployment)** DEBUG=True in `.env` adds dev CORS origins, and while `SMS_INGRESS_SECRET` is unset the SMS ingress endpoint stays open. Set DEBUG off and the secret before deployment.
- **I-33 (low, open)** Ten plain 400 `str(e)` validation messages remain in the user and guardian APIs.
- **I-34 (low, open)** A WebSocket `?token=` can end up in uvicorn logs. The first-message form (`{"type":"auth","token":...}`) avoids this. No real client uses either form yet.
- **I-35 (low, open)** The README curl examples lack the `X-SMS-Secret` header, and `api.json` is probably stale.
- **I-36 (medium, open)** The rate limiter (60/min, 1000/hour per IP) runs before the SMS secret check, so a gateway phone could be throttled in a mass event.
- **I-37 (low, open)** The dashboard shows hard-coded figures (4.2 min response time, 98%, response teams).
- **I-38 (low, reduced)** The incident detail endpoint (`incident/{id}`) exposes the citizen's `nid`. It is now staff-only. Consider leaving the nid out of the response.
- **I-39 (fixed, verified)** There was no staff logout button, so the 8-hour cookie could only be cleared through the API. The three dashboard pages (`backend_dashboard.html`, `incoming_reports.html`, `users_dashboard.html`) now have a fixed top-right "Sign out" form that posts to the existing `POST /api/staff/logout`. Verified by the operator in the browser on 2026-12-03: the button works, lands on the staff sign-in form, and opening `/api/backend-dashboard` afterwards returns to the sign-in form. The logout is cookie-only: a token already issued stays valid until it expires (8 hours), because the backend keeps no server-side session list.
- **I-40 (medium, dev-only)** Staff sign-in uses the dev OTP (see I-27). It needs a real OTP service before deployment.
- **I-41 (low, open)** Location confidence and search radius are stored but not shown on the SOS screen.
- **I-42 (low, open)** The SOS request retries once after 500 ms, which can create a duplicate incident if the first request succeeded but its response was lost.
- **I-43 (low, open)** Seven `tsc` errors in template files under `components/registration/*` and `components/settings/*`.
- **I-44 (low, open)** Dead or stale app code: `SubEmergencyTypeMap` is unused, `getOfflineSubEmergencyTypes` has a table with different ids, and the old `User` fields `phone` and `full_name` are still in the type.
- **I-45 (medium, changed on this branch, not tested in the app)** In `data/emergencyData.ts`, `safety/threat` (Personal Threat) and `safety/robbery` (Robbery) used backendCode G, so they went out as General. On 2026-12-03 the operator chose to send them as Police: both now use P (one place, separate fix: commit). Checked only by reading the file; not yet tested in the app. The threat and robbery entries in other categories already used P.
- **I-46 (medium, open)** `DATABASE_URL` is ignored because `core/database.py` hardcodes the database path. It must be honoured before deployment.
- **I-47 (low, open)** `@rnmapbox/maps` fails in Expo Go.
- **I-48 (low, open)** `GET /api/dispatch/incidents` returns incidents unsorted.
- **I-49 (done, verified)** `registration_sessions` had 5 rows: one completed registration and four unfinished step-1 rows, one of them for a 13-digit number. On 2026-12-03 the operator chose deletion. The four unfinished rows were deleted after a backup (`bak/police-code-and-cleanup/`); the completed row was kept. Verified from the printed result (1 row remaining, is_completed = 1).
