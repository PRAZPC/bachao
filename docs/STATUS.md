# Feature Status

| Feature | State | Evidence |
|---|---|---|
| Backend starts, creates tables, /api/health | verified | HTTP 200 |
| Expo web bundle compiles | verified | "Web Bundled 13547ms (3109 modules)" after `--clear` |
| App renders in browser | verified | phone, OTP, document, type and profile screens load (operator-confirmed) |
| Register (phone, OTP, photos, citizen profile) | implemented, untested | wired to /users/verify-phone, register/step2, register/step3; browser test pending |
| Login (existing number + OTP 123456 via verify-phone) | implemented, untested | OTP screen sends existing users to home |
| Online SOS | unverified | see I-02 |
| Offline SMS screens | unverified | see I-04, I-07 |
| SMS gateway to /api/sms/ingress | not started | no gateway code found |
| Guardian network | partial | big recent screens, integration unverified |
| Live tracking | partial | |
| Backend dashboard pages | unverified | unauthenticated |
| Stress-signal API | not started | |

Note: the app is a UI prototype. "unverified" mostly means "screen exists, not wired to the backend yet".
