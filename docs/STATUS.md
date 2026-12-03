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
| Online SOS | unverified | see I-02 |
| Offline SMS screens | unverified | see I-04, I-07 |
| SMS gateway to /api/sms/ingress | not started | backend/services/sms-ingest/main.py is a one-line comment (placeholder); the ingress route and decoder exist; see I-06 |
| Guardian network | partial | big recent screens, integration unverified |
| Live tracking | partial | |
| Backend dashboard pages | unverified | unauthenticated |
| Stress-signal API | not started | |

Note: the app is a UI prototype. "unverified" mostly means "screen exists, not wired to the backend yet".
