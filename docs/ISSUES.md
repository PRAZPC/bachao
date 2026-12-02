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
- **I-07 (medium, verified in code)** `(auth)/sign-up.tsx` opens offline mode with `onTouchEnd` on a View. Mouse clicks do not fire it in a browser. Replace with `Pressable`/`TouchableOpacity` `onPress`.
- **I-08 (low)** Stale Metro cache after moving the project made the bundler look in the D: archive. Fix: start Expo with `--clear` once after moving or copying the project (verified, bundle compiled in 13.5s).

## Template leftovers and cleanup
- **I-09 (medium)** `app/(app)/*` is the unused starter template (`@kit/auth`, `@kit/supabase`, `@kit/ui`, `@kit/account`, Supabase env keys). It also has `(main)/index.tsx`, which may clash with `app/index.tsx` for route `/`. Decide: remove or isolate.
- **I-10 (low)** Duplicate registration components: `components/registration/*` and `app/(app)/auth/registration/*`.
- **I-11 (low)** Both "Bachao" and "Bachau" spellings (README, run_server.py, dashboards, app.json, sign-up.tsx, offline screens, smsEncoder, sms-core).
- **I-12 (low)** `client.ts` logs full request bodies and headers to the console (phone numbers, OTPs, tokens). Remove before any real use.
- **I-13 (low)** Hardcoded dev OTPs (123456 / 1234); backend dashboard pages are unauthenticated; docker-compose references missing `frontend/Dockerfile.dev`; no real tests.
