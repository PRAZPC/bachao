# Feature Status

| Feature | State | Evidence |
|---|---|---|
| Backend starts, creates tables, /api/health | verified | HTTP 200 |
| Expo web bundle compiles | verified | "Web Bundled 13547ms (3109 modules)" after `--clear` |
| App renders in browser | verified | phone, OTP, document, type and profile screens load (operator-confirmed) |
| Register (phone, OTP, photos, citizen profile) | verified | operator-confirmed in the browser: phone + OTP via /users/verify-phone, photos, citizen step2 and step3, token stored |
| Login (existing number + OTP 123456 via verify-phone) | verified | operator-confirmed: registered number reaches home; unknown number returns to the phone screen; reload on /home stays signed in |
| Logout | verified | operator-confirmed: Profile > Log out lands on sign-up; /home then bounces back to sign-up |
| Phone number normalization | verified | 10 digits, 977+10 and "+977 98-.." resolve to the same user with a token (live check on the restarted backend); 5 digits give 422; /login with letters gives 400; register/step1 gives 409 for both forms; sign-up field cleaning confirmed in the browser (commit a7417e7) |
| Global 401 handler (session.ts, client.ts) | implemented, not exercised | no signed-in screen makes an authenticated call yet; Session.check() handles its own 401; see I-26 |
| Online SOS (at /sos-preview) | verified | operator-confirmed on merged master (2026-12-03): POST /api/sos returned 200 from localhost:8081; the incident stored source APP, type ACCIDENT, accuracy 103 m, confidence approximate, radius 191 m; the test incident was deleted afterwards. The Home SOS flow is a fake prototype (I-30) |
| Offline SMS screens | unverified | see I-04, I-07 |
| SMS gateway to /api/sms/ingress | not started | backend/services/sms-ingest/main.py is a one-line comment (placeholder); the ingress route and decoder exist; see I-06 |
| Guardian network | partial | big recent screens, integration unverified |
| Live tracking | partial | |
| Backend dashboard staff sign-in | verified | operator-confirmed on merged master; the log shows an unauthenticated request answered 303 to /api/staff/login and 200 after sign-in with the dev OTP (d80563b). Figures on the page are hard-coded (I-37) |
| Backend dashboard sign-out | verified | operator-confirmed (2026-12-03): the Sign out button on the dashboard pages clears the cookie and returns to the sign-in form; the dashboard then asks for sign-in again (I-39) |
| CORS allow-list | verified | login and online SOS work from localhost:8081 after the change (OPTIONS 200, POST 200) |
| WebSocket auth, SMS ingress secret, role check on active incidents, fixed 500 messages | implemented, not tested | merged in PR #6; no real client uses the WebSockets yet; see I-31, I-32 |
| Stress-signal API | not started | |

Note: the app is a UI prototype. "unverified" mostly means "screen exists, not wired to the backend yet".

Backups: database and file backups exist in `bak/` in the working copy (git-ignored, never committed), for example `bak/post-merge-sanity-check/`. origin/master is at 10a705e after PRs #4, #5 and #6.
