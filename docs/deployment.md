# Deployment

Bachao has **not been deployed**, and nothing in this page was run. It collects what the repository's own notes say must change first, linked to the issue numbers in `ISSUES.md`. The project's constraint is free tiers that need no credit card.

## Must fix before any deployment

| Item | Why | Issue |
|---|---|---|
| Replace `SECRET_KEY` | It is still the placeholder. If the default is known, tokens can be forged. | I-31 |
| Set `DEBUG` off and set `SMS_INGRESS_SECRET` | While the secret is unset and debug is on, the SMS ingress route is open. | I-32 |
| Real OTP provider | Sign-in, including staff sign-in, uses fixed development codes. Anyone who knows a registered number can sign in, and `/users/verify-phone` shows whether a number is registered. | I-27, I-40 |

## Settings to set

From `core/config.py` and `backend/.env.example` (see `setup.md` for the full list):

- `SECRET_KEY`: a long random value (the example file shows a `secrets.token_urlsafe(32)` command).
- `DEBUG`: off. Debug also adds the local development origins to CORS.
- `EXPOSE_ERROR_DETAILS`: keep false. When true, 500 answers contain exception details.
- `ALLOWED_ORIGINS`: only the real browser origins; a wildcard is dropped.
- `SMS_INGRESS_SECRET`: set, and the gateway must send it as `X-SMS-Secret`.
- `BACHAO_DEV_OTP`: read straight from the environment (default `1`, development codes on). What sign-in does when it is off was not checked here, and there is no real provider yet, so do not deploy before one exists.

## Third-party services used for development

| Service | Used for | Before deployment |
|---|---|---|
| Public OSRM demo server | Road routes (the backend sends coordinates to it) | A keyed free-tier provider. OpenRouteService, Geoapify and LocationIQ are candidates that were **not verified** for limits or card requirements. I-96 |
| Public OpenStreetMap tile server | Map tiles in the app and on the staff page | A tile provider; the public server's usage policy discourages heavy use. I-89, I-91 |
| Nominatim | Place name on the web Home screen (sends coordinates) | A provider with a key. I-95 |
| Leaflet from unpkg | Staff and app maps | Host the library yourself or pin it from a CDN you control. I-89, I-91 |

## Data

- The database is SQLite by default. Tables are created on start and there is no migration tool, so a schema change on an existing database is not handled beyond a few column adders (`architecture.md`).
- The plan to move to Supabase (PostgreSQL) is I-53: back up, create tables, copy rows with their ids, reset sequences, verify counts, keep the SQLite file as a fallback. It says to fix I-50 (the health answer hard-codes the database name) and I-51 (`assign_admin.py` works on SQLite only) first.
- Uploads (photos, citizenship and certificate files) are on local disk under `backend/uploads`. They would need storage that survives a redeploy.
- `.env` files and `bachao.db` are git-ignored; back up the database before any change.
- I-54: possible secrets in an old commit; read the entry before making the repository public.

## One process only

The rate limiter, the metrics, the WebSocket connections and the SMS repeat lock live in process memory. Run one server process. Several workers or machines would each keep their own copy, and a WebSocket event published in one would not reach clients connected to another.

## HTTPS and sign-in cookies

The staff dashboard cookie (`bachao_staff_session`) is marked secure only when the request is over HTTPS, so serve it over HTTPS. Access tokens have a lifetime and there is no refresh token (I-25).

## SMS gateway

The ingress route exists, but **no gateway code is in the repository** (I-06). `STATUS.md` records one real text from an Android gateway phone stored as an incident. Whatever forwards texts must send the shared secret and the sender number, and the app needs `EXPO_PUBLIC_SMS_FORWARDING_RECEIVER` set to the gateway phone's number. See `sms-protocol.md`.

## Docker

`docker-compose.yml` runs only the backend. `backend/Dockerfile` has `COPY ../packages ./packages`, which points outside the compose build context, and it uses Python 3.11 while development uses 3.14. It was never built here, and Docker has not validated the compose file (I-55, I-98). Treat it as untested.

## Open items that touch deployment

| Issue | Topic |
|---|---|
| I-99 | Metrics routes need no sign-in |
| I-100 | Dashboard assign and unassign have no status checks |
| I-101 | Registration photo upload checks only the declared type |
| I-102 | Dispatch lists show SMS sender phone numbers to every approved guardian |
| I-52 | How `DEBUG` and error details work |

## A short checklist

1. New `SECRET_KEY`, `SMS_INGRESS_SECRET`, `DEBUG` off, `EXPOSE_ERROR_DETAILS` false, real `ALLOWED_ORIGINS`.
2. A real OTP provider.
3. Keyed providers for routes, tiles and place names; self-hosted Leaflet.
4. A database plan (I-53) and a place for uploads.
5. HTTPS, one process, and a decision on I-99 to I-102.
6. The scripted Android round (`testing.md`).

## Not read

Hosting provider limits, the Supabase project (it does not exist yet), the middleware bodies, and `app.json` build settings for a phone build.
