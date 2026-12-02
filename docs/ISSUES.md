# Known Issues

Found by reading code only unless marked verified. Severity: high / medium / low.

## API integration (app vs backend)
- **I-01 (high, unverified)** `api.config.ts` lists endpoints the backend does not have: `/users/register`, `/users/verify-otp`, `/users/me`, `/users/refresh`, `/sos/{id}` (get, location, cancel, list), `/guardians` (list, get), `/guardians/{id}/approve` (backend uses `/guardians/approve/{id}`), `/sms/emergency`, `/sms/{id}/status`, `/sms/decode`, `/dashboard/*`. `AuthService`, `useAuth`, `SOSService`, `SMSService` are built on these. Need to check which are actually used by screens.
- **I-02 (high, unverified)** SOS create calls `/api/sos`, but the backend route is `POST /api/sos/` (trailing slash). The server answers with a redirect. A browser blocks redirects on CORS preflight, so online SOS may fail on web.
- **I-03 (medium, unverified)** CORS settings for http://localhost:8081 not checked.

## SMS protocol
- **I-04 (high)** Offline fallback in `(offline)/sos-preview.tsx` builds `SMS-X-kathmandu-EMG...`. "kathmandu" is not a valid geohash (letters a, i, l, o are not in the geohash alphabet), so the gateway or backend would reject it.
- **I-05 (medium)** `packages/sms-core/spec.md` says prefix `SOS` with a placeholder geohash. The app sends prefix `SMS` with a 10-char real geohash. Spec and app disagree; check what `/api/sms/ingress` really accepts.
- **I-06 (medium, unverified)** No SMS gateway code exists in the repo that posts to `/api/sms/ingress`.

## Web-specific
- **I-07 (low, intentional)** The "Offline Ready" button in `(auth)/sign-up.tsx` is a deliberate fake for the demo (no wifi detection yet) and uses `onTouchEnd`, which a mouse click does not fire in a browser. To build: real connectivity check, and `onPress` instead of `onTouchEnd`.
- **I-08 (low)** Stale Metro cache after moving the project made the bundler look in the D: archive. Fix: start Expo with `--clear` once after moving or copying the project (verified, bundle compiled in 13.5s).

## Template leftovers and cleanup
- **I-09 (medium)** `app/(app)/*` is the unused starter template (`@kit/auth`, `@kit/supabase`, `@kit/ui`, `@kit/account`, Supabase env keys). It also has `(main)/index.tsx`, which may clash with `app/index.tsx` for route `/`. Decide: remove or isolate.
- **I-10 (low)** Duplicate registration components: `components/registration/*` and `app/(app)/auth/registration/*`.
- **I-11 (low)** Both "Bachao" and "Bachau" spellings (README, run_server.py, dashboards, app.json, sign-up.tsx, offline screens, smsEncoder, sms-core).
- **I-12 (low)** `client.ts` logs full request bodies and headers to the console (phone numbers, OTPs, tokens). Remove before any real use.
- **I-13 (low)** Hardcoded dev OTPs (123456 / 1234); backend dashboard pages are unauthenticated; docker-compose references missing `frontend/Dockerfile.dev`; no real tests.

## Prototype stubs (intentional, to be built for real)
The app started as a UI prototype. These are known stubs, not bugs:
- `(auth)/otp-verify.tsx`: the OTP check is commented out; the button goes straight to `document-upload`.
- `(auth)/(profile-forms)/*`: registration calls are commented out.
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
