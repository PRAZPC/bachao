<div align="center">

<img src="./assets/front.png" alt="Bachao mobile app"  />

# 🚨 Bachao

<div align="center">

**Built to reach help when the network can't.**

### Emergency Reporting & Response Coordination — online *and* offline

*Report an emergency, reach the nearest guardian, and get help even when there's no internet — over a single compact SMS.*

<p>
  <img alt="Python" src="https://img.shields.io/badge/Python-3.11-3776AB" />
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-Starlette-009688" />
  <img alt="Expo" src="https://img.shields.io/badge/Expo-SDK%2052-000020" />
  <img alt="React Native" src="https://img.shields.io/badge/React%20Native-0.76-61DAFB" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6" />
  <img alt="License" src="https://img.shields.io/badge/License-MIT-green" />
</p>

</div>

</div>

---
<div align="center">
## Offline SMS Demo

When there's no data connection, Bachao encodes your emergency type and location into a tiny SMS and hands it to your phone's messaging app. Watch it in action:

<img src="./assets/offline-demo.gif" alt="Bachao offline SMS demo" width="300" />

> ▶ **[Play the full-quality video (`offline-demo.mp4`)](./assets/offline-demo.mp4)** for sound and higher resolution.

---
</div>

## Why Bachao?

Emergencies don't wait for good signal. Bachao is built around a simple idea: **a single SMS should be enough to summon help.** It combines three tightly-linked channels so a citizen in distress always has a path to a responder.

| Channel             | What it does |
|:--------------------| :-- |
| **Mobile app**      | Registration, live map-based SOS, and an offline SMS fallback |
| **Backend**       | Users, guardians, incidents, dispatch, dashboards, real-time WebSockets |
| **SMS protocol** | Packs emergency type + geohashed location into one short message |

---

## What the System Does

- Citizen registration with phone verification, profile details, and identity photo uploads
- JWT login using phone number plus OTP
- Guardian registration with certificate upload and admin approval
- Guardian availability, location updates, and incident-response tracking
- App-created SOS incidents with live location
- SMS-created incidents from compact messages such as `SMS-M-dr5ru7b2n0-X9K2Q1-03` (type, location, ID and an optional emergency-kind code)
- Nearest-guardian lookup using Haversine distance
- Dispatcher/admin incident visibility and manual guardian assignment
- HTML backend dashboards for overview, users, incoming reports, and assignments
- WebSocket broadcasts for incident creation and guardian pings
- Full middleware stack: request IDs, timing, logging, rate limiting, validation, compression, error handling, and metrics

---

## Architecture at a Glance

```
                    ┌──────────────────────────┐
    Online SOS ──▶  │                          │
                    │       FastAPI Backend    │──▶ Nearest Guardians
     Offline SMS ─▶ │   users · incidents ·    │──▶  WebSocket broadcasts
      (via gateway) │   guardians · dispatch   │──▶  Admin dashboards
                    │                          │
                    └───────────┬──────────────┘
                                │
                          🗄 SQLite (bachao.db)
```

- **Online path:** app → `POST /api/sos/` → incident created → nearby guardians found → real-time broadcast.
- **Offline path:** app encodes `SMS-{TYPE}-{GEOHASH}-{ID}[-{KIND}]` → SMS gateway → `POST /api/sms/ingress` → incident created → real-time broadcast.

---

## Repository Layout

```text
D:\bachao
├── backend/
│   ├── app/main.py            # FastAPI app, middleware, routers, startup DB init
│   ├── api/                   # REST and HTML dashboard routes
│   ├── core/                  # config, auth, database session, geohash, DB init
│   ├── middleware/            # request/response middleware stack
│   ├── model/                 # Pydantic schemas and SQLAlchemy models
│   ├── services/              # user, guardian, incident, dispatcher, SMS decoder logic
│   ├── template/              # Jinja2 dashboard templates
│   ├── ws/                    # WebSocket endpoints
│   ├── run_server.py          # local backend runner
│   ├── assign_admin.py        # role/admin management helper for SQLite users
│   ├── requirements.txt       # Python dependencies
│   └── Dockerfile             # backend container image
├── frontend/
│   └── app/
│       ├── apps/expo-app/     # Expo Router mobile application
│       ├── packages/          # workspace packages: UI, Supabase, auth/account
│       ├── tooling/           # shared ESLint, Prettier, Tailwind, TS configs
│       ├── package.json       # frontend monorepo scripts
│       ├── pnpm-workspace.yaml
│       └── turbo.json         # Turborepo task config
├── packages/
│   └── sms-core/              # shared SMS protocol docs and encode/decode utilities
├── docker-compose.yml         # backend + (stale) frontend-dev service reference
├── package.json               # root convenience scripts (partially stale)
└── README.md
```

> Generated/runtime directories present in this checkout (`node_modules`, `backend/venv`, `backend/uploads`, `.expo`, `.turbo`, caches, `bachao.db`) should normally be git-ignored.

---

## Technology Stack

<table>
<tr>
<td valign="top" width="33%">

**Backend**
- Python 3.11
- FastAPI + Starlette
- Uvicorn
- SQLAlchemy
- SQLite (default)
- Pydantic v2
- Jinja2 templates
- JWT via `python-jose`
- Uploads via `python-multipart`

</td>
<td valign="top" width="33%">

**Frontend**
- Expo SDK 52
- React Native 0.76
- Expo Router
- TypeScript
- Turborepo + pnpm workspaces
- NativeWind / Tailwind
- React Query
- AsyncStorage
- Expo Location
- Mapbox / OpenStreetMap
- Supabase scaffolding

</td>
<td valign="top" width="33%">

**Shared SMS package**
- TypeScript encoder
- Python decoder
- Geohash-based location
  encoding / decoding

</td>
</tr>
</table>

---

## Quick Start

### Backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate          # Windows
python -m pip install -r requirements.txt
python run_server.py
```

Backend runs at **http://localhost:8000**

| URL | Purpose |
| :-- | :-- |
| `http://localhost:8000/` | Root |
| `http://localhost:8000/docs` | Interactive API docs |
| `http://localhost:8000/api/health` | Health check |
| `http://localhost:8000/api/backend-dashboard` | Admin dashboard |
| `http://localhost:8000/api/backend-dashboard/incoming-reports` | Incoming reports |

### Frontend

The active Expo workspace lives under `frontend/app` (not directly under `frontend`).

```bash
cd frontend/app
pnpm install

cd apps/expo-app
pnpm start
```

Or run through the monorepo:

```bash
cd frontend/app
pnpm dev
```

Useful Expo commands: `pnpm android`, `pnpm ios`, `pnpm web`, `pnpm typecheck`, `pnpm lint`.

> The root `frontend:dev` script runs `cd frontend && npx expo start`, but the active app is under `frontend/app/apps/expo-app`. Prefer the commands above until the root scripts are updated.

---

## Environment Configuration

### Backend — `backend/.env`

```env
API_PREFIX=/api
DEBUG=true
SECRET_KEY=replace-this-in-development-too
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30
DATABASE_URL=sqlite:///./bachao.db
```

> `DATABASE_URL` is defined in settings, but the active SQLAlchemy engine currently uses the hardcoded value in `backend/core/database.py`. Changing `DATABASE_URL` alone won't move the database.

### Frontend — `frontend/app/apps/expo-app/.env`

```env
EXPO_PUBLIC_API_URL=http://localhost:8000
EXPO_PUBLIC_API_PREFIX=/api
EXPO_PUBLIC_WS_URL=ws://localhost:8000
EXPO_PUBLIC_SMS_FORWARDING_RECEIVER="+977XXXXXXXXXX"
EXPO_PUBLIC_SUPABASE_API_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
```

| Target | API / WS URL |
| :-- | :-- |
| Android emulator | `http://10.0.2.2:8000` / `ws://10.0.2.2:8000` |
| Physical device | `http://192.168.x.x:8000` / `ws://192.168.x.x:8000` (LAN IP) |

> Do not commit real secrets or production tokens.

---

## 📡 SMS Protocol

The emergency SMS format packs everything into one short string:

```text
SMS-{TYPE}-{GEOHASH}-{ID}[-{KIND}]
```

The shared package spec also documents a legacy `SOS-{TYPE}-{GEOHASH}-{ID}` form. The backend local decoder accepts **both** `SMS` and `SOS`; the current mobile app uses `SMS`.

| Code | Emergency Type |
| :--: | :-- |
| `M` | 🚑 Medical |
| `P` | 🚓 Police |
| `F` | 🔥 Fire |
| `G` | 🆘 General |
| `N` | 🌪️ Natural Disaster |
| `A` | 💥 Accident |

**Example**

```text
SMS-M-tudr4et3f9-X9K2Q1-03
```

`app/utils/smsEncoder.ts` encodes the emergency type and current/cached coordinates into a 10-character geohash. The backend decoder turns that geohash back into coordinates before creating the incident.

The last field is an optional **kind code**: two characters (`0-9`, `A-Z`) that name the specific emergency kind inside the type. In the example, `03` is `medical.cardiac_arrest`. The app adds it only when it knows the kind. Older messages without it, and codes the backend does not know, are still accepted; the incident then has no kind and is scored by emergency type only (for example `SMS-M-tudr4et3f9-X9K2Q1` is still valid). The code table is `backend/services/sub_types.py`, mirrored in `app/data/subTypeCodes.ts`; the two must stay equal, a code is never changed or reused, and new kinds get the next free code. The kind comes after the ID, so a message with a kind code always has an ID.

---

## Backend API

All REST routes are mounted under `/api`.

<details>
<summary><strong> Health</strong></summary>

```text
GET /api/health          →  {"status": "ok"}
```
</details>

<details>
<summary><strong>Users & Authentication</strong></summary>

```text
POST /api/users/register/step1     # JSON phone verification  (dev OTP: 123456)
POST /api/users/register/step2     # form: session_id, name, age, email, nid?
POST /api/users/register/step3     # multipart photos → creates user, returns token
POST /api/users/login              # form: phone_number, otp  (dev OTP: 1234)
GET  /api/users/profile            # Authorization: Bearer <token>
```

Registration is a three-step flow; authenticated routes use `Authorization: Bearer <token>`.
</details>

<details>
<summary><strong>Guardians</strong></summary>

```text
POST /api/guardians/register              # multipart certificate_photo (starts pending)
GET  /api/guardians/profile
POST /api/guardians/respond/{incident_id} # ACCEPTED | DECLINED | ARRIVED | COMPLETED
POST /api/guardians/location
POST /api/guardians/availability
GET  /api/guardians/pending               # admin only
POST /api/guardians/approve/{guardian_id} # admin only
```

When a guardian accepts an incident, it is assigned to that guardian and moved to `IN_PROGRESS`.
</details>

<details>
<summary><strong>SOS</strong></summary>

```text
POST /api/sos/
```

```json
{ "type": "Medical", "lat": 27.7172, "lng": 85.3240, "device_id": "device-id" }
```

Creates an `APP` incident → finds nearby available guardians → broadcasts `INCIDENT_CREATED` and `GUARDIANS_PINGED`.
</details>

<details>
<summary><strong>SMS Ingress</strong></summary>

```text
POST /api/sms/ingress
```

```json
{ "sender": "+9779812345678", "body": "SMS-M-tudr4et3f9-X9K2Q1" }
```

Decodes the body → maps code to incident type → decodes geohash to lat/lng → reads the optional kind code → links to a registered user if the sender exists → creates an `SMS` incident → broadcasts events.
</details>

<details>
<summary><strong>Dispatcher</strong></summary>

```text
GET /api/dispatch/incidents
GET /api/dispatch/incidents/active
```

Visibility by role — **ADMIN/DISPATCHER:** all · **GUARDIAN:** active · **USER:** own incidents only.
</details>

<details>
<summary><strong>Backend Dashboard</strong></summary>

```text
GET  /api/backend-dashboard
GET  /api/backend-dashboard/stats
GET  /api/backend-dashboard/incidents
GET  /api/backend-dashboard/users
GET  /api/backend-dashboard/guardians
GET  /api/backend-dashboard/incoming-reports
POST /api/backend-dashboard/assign-guardian
POST /api/backend-dashboard/unassign-guardian
GET  /api/backend-dashboard/incident/{incident_id}
```

**Staff sign-in.** Every route above needs a signed-in staff user (an active `ADMIN` or `DISPATCHER`). Opening `/api/backend-dashboard` in a browser redirects to the sign-in form:

```text
GET  /api/staff/login      # sign-in form
POST /api/staff/login      # form: phone_number, otp (the same login OTP as the app, dev OTP: 1234)
POST /api/staff/logout     # clears the session cookie
```

A successful sign-in sets an HttpOnly, SameSite=Strict cookie that lasts 8 hours (`Secure` over HTTPS). API calls may instead send `Authorization: Bearer <token>` of a staff user. Without a session a browser is redirected to the form and API or fetch calls get `401`; a signed-in user who is not staff gets `403`. Approvals, uploaded documents and photos, and the abilities page additionally need an `ADMIN`. The sign-in still uses the hardcoded dev OTP, so it is not production-ready (see the checklist below).
</details>

<details>
<summary><strong>Metrics</strong></summary>

```text
GET /api/metrics
GET /api/metrics/summary
GET /api/metrics/endpoint/{endpoint}
```

Generated by `APIMetricsMiddleware` and stored in memory for the current process.
</details>

### WebSocket API

Mounted outside `/api`:

```text
ws://localhost:8000/ws/incidents
ws://localhost:8000/ws/guardians
```

```json
{
  "event": "INCIDENT_CREATED",
  "incident": {
    "id": 1, "external_id": "uuid", "type": "Medical",
    "latitude": 27.7172, "longitude": 85.3240,
    "source": "APP", "status": "active", "created_at": "..."
  },
  "guardians_notified": 3
}
```

Guardian broadcasts include `GUARDIANS_PINGED` with the incident and guardian IDs.

---

## Data Model

SQLAlchemy models live in `backend/model/database_models.py`.

- **User** — phone, email, name, age, optional NID, role, identity file paths, verification/active state, timestamps. Roles: `USER`, `GUARDIAN`, `DISPATCHER`, `ADMIN`.
- **RegistrationSession** — multi-step registration state before a real `User` is created (profile fields, uploads, guardian cert fields, completion, expiry).
- **Guardian** — links to a user; certificate data, approval state, availability, current location, last update, response metrics.
- **Incident** — emergency type, coordinates, source (`APP`/`SMS`), reporter relationship, status, description, assignment, response times. Statuses: `ACTIVE`, `IN_PROGRESS`, `RESOLVED`, `CANCELLED`. Types: `Medical`, `Police`, `Fire`, `General`, `Natural Disaster`, `Accident`.
- **GuardianResponse** — a guardian's response (`ACCEPTED`, `DECLINED`, `ARRIVED`, `COMPLETED`) with estimated arrival, response location, notes.

---

## Middleware Stack

Configured in `backend/app/main.py`, in order:

| Middleware | Responsibility |
| :-- | :-- |
| `RequestIDMiddleware` | Adds/preserves `X-Request-ID` |
| `TimingMiddleware` | Request timing; logs slow requests |
| `LoggingMiddleware` | Logs method, path, status, IP, request ID, duration |
| `RateLimiterMiddleware` | In-memory per-IP limits (60/min, 1000/hr; the SMS gateway route has its own, 600/min and 10000/hr) |
| `APIMetricsMiddleware` | Request totals, status counts, response times, error rates |
| `APIVersioningMiddleware` | Defaults to API version `1` |
| `RequestValidationMiddleware` | Content type, size, JSON syntax, SQLi/XSS patterns |
| `CompressionMiddleware` | gzip for larger responses |
| `ErrorHandlerMiddleware` | Consistent JSON errors for unhandled exceptions |
| `CORSMiddleware` | Permits any `http`/`https` origin in development |

> Rate-limiter and metrics storage are in-memory. For multi-process/multi-server deployments, back them with Redis or another shared store.

---

## Mobile App Flows

The Expo app lives in `frontend/app/apps/expo-app`. Entry route redirects to `/(auth)/sign-up`.

**Authentication / onboarding:** phone entry → OTP → user-type selection (citizen, guardian, volunteer, organization) → profile form & document upload → submitted/contact screens for non-citizen roles.

**Online flow:** map centered on the user (Kathmandu fallback) via `LocationService` → emergency categories in a draggable bottom sheet → selecting one routes into the emergency-selection flow.

**Offline / SMS flow:** select emergency type → sub-type → SOS preview loads fresh/cached location → encode `SMS-{TYPE}-{GEOHASH}-{ID}[-{KIND}]` → open SMS composer to the configured receiver → copy manually if the composer can't open.

**Location behavior:** Expo Location (foreground permission) · caches last location in AsyncStorage (max age 30 min) · prefers fresh, falls back to cached, then to Kathmandu coordinates.

**Network behavior:** `useNetworkStatus` uses `@react-native-community/netinfo`; offline UI stays available; location refresh is disabled while offline.

**Shared workspace packages:** `@kit/ui`, `@kit/supabase`, `@kit/auth`, `@kit/account`, and `tooling/*` shared configs. Bachao-specific screens currently live directly inside `apps/expo-app/app`.

---

## End-to-End Flows

<details>
<summary><strong>Mobile app SOS flow</strong></summary>

1. User logs in and receives a JWT.
2. App sends `POST /api/sos/` with type, lat, lng, device ID.
3. Backend creates an `Incident` with source `APP`.
4. Backend finds approved, available guardians within the configured distance.
5. Backend broadcasts to `/ws/incidents` and `/ws/guardians`.
6. Dispatchers/admins view it in `/api/dispatch/incidents` or the HTML dashboard.
7. Guardians respond via `/api/guardians/respond/{incident_id}`; an accepted guardian becomes assigned.
</details>

<details>
<summary><strong>Offline SMS flow</strong></summary>

1. User selects emergency type and sub-type in the offline UI.
2. App loads fresh, cached, or fallback location.
3. App encodes `SMS-{TYPE}-{GEOHASH}-{ID}[-{KIND}]`.
4. App opens the SMS composer to the configured forwarding receiver.
5. SMS gateway posts the received message to `/api/sms/ingress`.
6. Backend decodes the message and creates an `SMS` incident.
7. Backend broadcasts incident and guardian ping events.
</details>

<details>
<summary><strong>Dashboard assignment flow</strong></summary>

1. Admin opens `/api/backend-dashboard/incoming-reports`.
2. Dashboard loads incidents and available approved guardians.
3. Admin posts `incident_id` + `guardian_id` to `/api/backend-dashboard/assign-guardian`.
4. Backend sets the incident to `IN_PROGRESS` and marks the guardian unavailable.
5. Admin can unassign later — incident returns to `ACTIVE`, guardian becomes available again.
</details>

---

## Docker

Backend-only build (recommended for now):

```bash
docker build -t bachao-backend ./backend
docker run --rm -p 8000:8000 bachao-backend
```

> The root `docker-compose.yml` defines `backend` and `frontend-dev`, but `frontend-dev` references a missing `./frontend/Dockerfile.dev`. The full compose file won't build until that Dockerfile is added or the frontend service is removed.

---

## Admin Role Management

Use `backend/assign_admin.py` to inspect users and update roles in SQLite (run from `backend`):

```bash
python assign_admin.py --list
python assign_admin.py --user-id 1
python assign_admin.py --phone 9812345678
python assign_admin.py --role DISPATCHER --user-id 1
python assign_admin.py --remove-admin 1
```

> After changing a role, the user must log in again so their JWT carries the new role.

---

## Testing & Verification

```bash
# Backend
cd backend && python -m pytest

# Frontend
cd frontend/app/apps/expo-app
pnpm test && pnpm typecheck && pnpm lint
```

Manual backend checks:

```bash
curl http://localhost:8000/
curl http://localhost:8000/api/health
curl http://localhost:8000/api/metrics/summary
```

Manual SMS ingress check:

```bash
curl -X POST http://localhost:8000/api/sms/ingress ^
  -H "Content-Type: application/json" ^
  -H "X-SMS-Secret: <your SMS_INGRESS_SECRET>" ^
  -d "{\"sender\":\"+9779812345678\",\"body\":\"SMS-M-tudr4et3f9-X9K2Q1\"}"
```

PowerShell:

```powershell
Invoke-RestMethod `
  -Method Post `
  -Uri http://localhost:8000/api/sms/ingress `
  -ContentType "application/json" `
  -Headers @{ "X-SMS-Secret" = "<your SMS_INGRESS_SECRET>" } `
  -Body '{"sender":"+9779812345678","body":"SMS-M-tudr4et3f9-X9K2Q1"}'
```

> There is no complete backend test suite yet; `test_main.http` holds only scratch requests (including a stale `/hello/User` request the app doesn't implement).

---

## Current Caveats & Cleanup Items

- Both `Bachao` and `Bachau` spellings appear across names, scripts, and package metadata.
- Root npm frontend scripts don't match the current frontend folder layout.
- `docker-compose.yml` references a missing `frontend/Dockerfile.dev`.
- The backend database URL is hardcoded in `backend/core/database.py`.
- Dashboard routes need a staff sign-in (active `ADMIN` or `DISPATCHER`; see the Backend Dashboard section), but that sign-in still uses the hardcoded dev OTP.
- Dev OTPs are hardcoded: `123456` (registration step 1) and `1234` (login).
- Some frontend API constants reference endpoints not yet implemented (`/sms/decode`, `/sms/emergency`, `/sos/{id}`, `/guardians/{id}`).
- `packages/sms-core/spec.md` says only `SOS` is required, while the app uses `SMS` and the decoder accepts both.
- Runtime artifacts are present in the checkout even though `.gitignore` excludes them.
- No migration system yet — tables are created on startup via SQLAlchemy `create_all`.

---

## Production Readiness Checklist

- [ ] Replace hardcoded OTP checks with a real OTP provider
- [ ] Use a strong `SECRET_KEY` and rotate it safely
- [ ] Move database configuration fully into environment-driven settings
- [ ] Add migrations (Alembic or similar)
- [ ] Re-check the dashboard sign-in once a real OTP provider replaces the dev code (staff sign-in is already required)
- [ ] Replace in-memory rate limiting and metrics with shared infrastructure
- [ ] Restrict CORS origins
- [ ] Store uploads in durable object storage or a managed volume
- [ ] Add request auditing for admin actions
- [ ] Add automated backend tests (registration, login, incident creation, guardian approval/response, SMS decoding)
- [ ] Align frontend API constants with the backend API surface
- [ ] Remove generated/runtime files from source control

---

<div align="center">

**Bachao** · Built to reach help when the network can't. 🆘

</div>