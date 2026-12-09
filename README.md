<div align="center">

<img src="./assets/front.png" alt="Bachao mobile app" />

# Bachao

**Built to reach help when the network can't.**

Emergency reporting and response coordination, online and offline: report an emergency, reach the nearest guardian, and get help even without internet through one compact SMS.

![Python](https://img.shields.io/badge/python-3.14-3776AB)
![FastAPI](https://img.shields.io/badge/backend-FastAPI-009688)
![Expo](https://img.shields.io/badge/Expo-SDK%2052-000020)
![React Native](https://img.shields.io/badge/React%20Native-0.76-61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6)
![Status](https://img.shields.io/badge/status-in%20development-orange)

[What it is](#what-it-is) · [How it works](#how-it-works) · [Quickstart](#quickstart) · [Configuration](#configuration) · [SMS protocol](#sms-protocol) · [API](#api-overview) · [Status](#status-and-verification) · [Limits](#known-limits) · [Docs](#documentation)

</div>

---

## What it is

Emergencies do not wait for good signal. Bachao gives a person in trouble two ways to reach a responder:

- **Online:** the app sends an SOS with the live position. The backend finds nearby available guardians and pushes the alert to them in real time. The reporter sees a live screen while help is on the way.
- **Offline:** with no data connection, the app packs the emergency type, a geohashed position and a short ID into one SMS and hands it to the phone's messaging app. A gateway phone forwards the text to the backend, which creates the same kind of incident.

Staff (admins and dispatchers) watch incoming reports on a server-rendered dashboard, assign guardians, and approve guardian, volunteer and organization applications.

### Offline SMS demo

<img src="./assets/offline-demo.gif" alt="Bachao offline SMS demo" width="300" />

Full-quality video: [`assets/offline-demo.mp4`](./assets/offline-demo.mp4)

## How it works

```mermaid
flowchart LR
    App[Expo app] -->|"POST /api/sos"| API[FastAPI backend]
    SMS[Offline SMS] --> GW[Gateway phone]
    GW -->|"POST /api/sms/ingress<br/>X-SMS-Secret"| API
    API --> DB[(SQLite)]
    API --> Find[Nearest available guardians]
    Find -->|"/ws/guardians"| Guardians[Guardian app]
    API -->|"/ws/incidents"| Staff[Staff dashboard]
    API -->|"/ws/organizations"| Orgs[Organization alerts]
    API -->|"status poll, every 10 s"| App
```

1. An incident arrives from the app (`APP`) or from the SMS gateway (`SMS`).
2. The backend stores it, links the reporter when the sender is a registered user, scores its severity (`services/severity.py`) and looks for nearby approved, available guardians.
3. Events go out over the WebSockets. Guardian pings go only to staff and to the guardians the search found.
4. A guardian accepts, and the incident is assigned and moves to `IN_PROGRESS`. Staff can also assign or unassign from the dashboard.
5. The guardian sends their position while on the way. The reporter's live screen and the staff map show it, with a road route when one can be found.

## Features

| Area | What exists |
|---|---|
| Accounts | Three-step phone registration, login with phone and OTP, profile and identity photos, roles `USER`, `GUARDIAN`, `DISPATCHER`, `ADMIN` |
| SOS | App SOS with position, six emergency types, a default emergency kind, live status screen for the reporter |
| Offline | SMS fallback built from the type, a geohash, an ID and an optional kind code |
| Guardians | Application with certificate and staff approval, availability, position updates, accept / decline / arrived / completed, an alerts screen with a map and road route |
| Volunteers | Application with photos, staged staff approval (submitted, verified, approved, rejected) |
| Organizations | Application with staged approval, member and role management, organization alerts and status updates |
| Staff dashboard | Overview figures, incoming reports with a live map, guardian assignment, user and application review, an abilities page |
| Real time | Three WebSocket channels (see [API overview](#api-overview)) |
| Backend | Request IDs, timing, logging, rate limiting, request validation, compression, error handling, metrics |

## Technology

| Part | Stack (versions read from the repository) |
|---|---|
| Backend | FastAPI, Starlette, Uvicorn, SQLAlchemy, SQLite by default, Pydantic settings, Jinja2 templates, JWT (`python-jose`). Developed on Python 3.14 |
| App | Expo ~52, React Native ^0.76, Expo Router ~4, React 18.3, TypeScript ^5.7, NativeWind, pnpm 9.12.0 workspace with Turborepo, Node 18 or newer |
| Maps | Leaflet inside a WebView (a frame on the web) with OpenStreetMap tiles; road routes from the public OSRM demo server (development only) |
| SMS | `packages/sms-core`: a TypeScript encoder and a Python decoder, plus the written spec |

## Quickstart

### Backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate            # Windows: venv\Scripts\activate
python -m pip install -r requirements.txt
cp .env.example .env                # then set SECRET_KEY and SMS_INGRESS_SECRET
python run_server.py
```

The server listens on `http://localhost:8000` and reloads on code changes. Tables are created on startup. Useful pages:

| URL | Purpose |
|---|---|
| `/docs` | Interactive API documentation |
| `/api/health` | Health check |
| `/api/staff/login` | Staff sign-in form; it leads to `/api/backend-dashboard` |

To sign in as staff, give a user the `ADMIN` or `DISPATCHER` role with the helper script (run `--list` first to see users), then log in again so the token carries the new role:

```bash
python assign_admin.py --list
python assign_admin.py --role DISPATCHER --user-id 1
```

The sign-in uses the development OTP codes in [`backend/core/dev_otp.py`](backend/core/dev_otp.py). There is no real OTP provider yet.

### App

```bash
cd frontend/app
corepack pnpm@9.12.0 install
cd apps/expo-app
cp .env.template .env   # then set the EXPO_PUBLIC_* values below
corepack pnpm@9.12.0 web                    # also: start, android, ios
```

Other scripts in the app: `typecheck`, `lint`, `test`. On an Android emulator the backend is reachable at `http://10.0.2.2:8000`; on a real phone use the computer's LAN address.

> The repository root has convenience scripts, but several still point at an old folder layout (see [Known limits](#known-limits)). Use the commands above.

### Choose a development target

- **Web** is the lightest local path. Start the backend and use `corepack pnpm@9.12.0 web` from `frontend/app/apps/expo-app`. The browser and backend can use `localhost`. This path skips Android tooling and is useful for reviewing layout and navigation.
- **Physical Android with Expo Go** is the path for device layout, gestures and the Messages handoff. Use standalone Windows Platform-Tools for wireless ADB. This setup works without installing Android Studio.
- **Android emulator or native builds** require additional Android SDK tools. An emulator uses `10.0.2.2` to reach a backend exposed on the development PC.

#### Prerequisites and disk space

Use Git, Python with `venv`, and Node.js with Corepack. This workspace uses pnpm 9.12.0. Measurements below are from one Windows and WSL development machine. Downloads, package stores and additional caches can vary.

| Item | Download size | Installed size on the test machine | Needed for |
|---|---:|---:|---|
| Frontend dependencies | Varies by package cache | 864 MiB for `frontend/app/node_modules` | Web and Android |
| Python backend dependencies | Varies by wheel and cache | 94 MiB for `backend/venv` | Local backend |
| Windows Platform-Tools 37.0.3 | 7.8 MiB | 17.0 MiB extracted | Android wireless ADB |
| Expo Go 2.32.20 | Varies by distribution | Varies by device and cached bundles | Physical Android using Expo Go |

These measurements exclude the base Python and Node.js installations, WSL, pnpm store, Metro cache, and test data.

#### Run on a physical Android phone from Windows and WSL

Keep three terminals available for checks, Expo and the backend. Complete the Quickstart above. Use a local test database and test accounts for device testing. From `backend/`, start a fresh test database with `test_dir=$(mktemp -d)` followed by `DATABASE_URL="sqlite:///$test_dir/bachao.db" ./venv/bin/python run_server.py`.

1. Bachao uses **Expo SDK 52**. Install [Expo Go 2.32.20 for Android](https://expo.dev/go?device=true&platform=android&sdkVersion=52). Expo Go for SDK 57 reports a version mismatch with this project.
2. Download [Windows SDK Platform-Tools](https://developer.android.com/tools/releases/platform-tools#downloads). Extract `platform-tools` under `%LOCALAPPDATA%\Android\Sdk`. On your phone, open **Developer options → Wireless debugging → Pair device with QR code**.
3. In Windows PowerShell, pair and check the connection. QR pairing succeeded with the test PC on Ethernet and the phone on Wi-Fi.

   ```powershell
   $adb = Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools\adb.exe'
   & $adb pair --qr
   & $adb devices
   ```

   A row ending in `device` confirms the connection. If pairing succeeds but the list is empty, run `& $adb connect 'PHONE_IP:DEBUGGING_PORT'` using the address on the main Wireless debugging screen. For [pairing by code](https://developer.android.com/tools/adb#connect-to-a-device-over-wi-fi), enter the pairing dialog's IP and port in `adb pair` and enter the six-digit code at the prompt.

4. From Windows PowerShell, verify the backend and forward both ports over wireless ADB.

   ```powershell
   curl.exe -fsS http://127.0.0.1:8000/api/health
   & $adb reverse tcp:8000 tcp:8000
   & $adb reverse tcp:8081 tcp:8081
   ```

5. In WSL, start Expo from `frontend/app/apps/expo-app`. Load nvm first if you use it. If you just changed Expo dependencies, add `--clear` on the first restart.

   ```bash
   EXPO_NO_DOTENV=1 \
   EXPO_PUBLIC_API_URL=http://127.0.0.1:8000 \
   EXPO_PUBLIC_API_PREFIX=/api \
   EXPO_PUBLIC_WS_URL=ws://127.0.0.1:8000 \
   EXPO_PUBLIC_SMS_FORWARDING_RECEIVER='' \
   corepack pnpm@9.12.0 exec expo start --go --localhost --port 8081
   ```

6. Open `exp://127.0.0.1:8081` in Expo Go. From PowerShell you can also run `& $adb shell am start -a android.intent.action.VIEW -d 'exp://127.0.0.1:8081' -p host.exp.exponent`. If Expo Go stops connecting after a break, check `adb devices` and `adb reverse --list`. The phone can still show as `device` after the port forwards disappear. Reapply the forwards for ports `8000` and `8081`, then reopen the local Expo Go URL. If Windows can still reach both servers, Metro and the backend can keep running.

The Android launch was verified after aligning the filesystem dependency with SDK 52. Screen rendering and end-to-end device flows are still under review in the [UX rebuild backlog](docs/ux-issues.md). Use a dedicated test SMS receiver and gateway when testing offline sending.

## Configuration

**Backend** (`backend/.env`; names from [`backend/.env.example`](backend/.env.example)):

| Variable | Purpose |
|---|---|
| `DEBUG` | Development mode; also allows the local Expo origins for CORS |
| `EXPOSE_ERROR_DETAILS` | Include exception details in 500 responses. Keep `False` except for short local debugging |
| `SECRET_KEY`, `ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES` | JWT signing and lifetime |
| `ALLOWED_ORIGINS` | Comma-separated browser origins allowed by CORS (a wildcard is ignored) |
| `DATABASE_URL` | Database URL; default `sqlite:///./bachao.db` |
| `SMS_INGRESS_SECRET` | Shared secret the SMS gateway sends in the `X-SMS-Secret` header |

Never commit `.env` files or real secrets.

**App** (`frontend/app/apps/expo-app/.env`):

| Variable | Purpose |
|---|---|
| `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_API_PREFIX` | Backend address and prefix (for example `http://localhost:8000` and `/api`) |
| `EXPO_PUBLIC_WS_URL` | WebSocket base address (for example `ws://localhost:8000`) |
| `EXPO_PUBLIC_SMS_FORWARDING_RECEIVER` | Phone number of the SMS gateway that receives the offline text |
| `EXPO_PUBLIC_SUPABASE_API_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN` | Optional; present in the app configuration, not needed for the flows above |

## SMS protocol

```text
SMS-{TYPE}-{GEOHASH}-{ID}[-{KIND}]
```

| Code | Type |
|:--:|---|
| `M` | Medical |
| `P` | Police |
| `F` | Fire |
| `G` | General |
| `N` | Natural Disaster |
| `A` | Accident |

Example: `SMS-M-tudr4et3f9-X9K2Q1-03` is a medical emergency at a position given by the geohash, with ID `X9K2Q1` and kind code `03` (cardiac arrest).

- The optional **kind code** is two characters (`0-9`, `A-Z`) naming the specific emergency kind. A message without it, or with a code the backend does not know, is still accepted and is scored by type only.
- The kind table lives in `backend/services/sub_types.py` and is mirrored in the app (`app/data/subTypeCodes.ts`). The two must stay equal, and a code is never changed or reused.
- The running backend decodes with its own decoder, which accepts both the `SMS` and the older `SOS` prefix. The app uses `SMS`.
- The gateway posts the text to `POST /api/sms/ingress` with the `X-SMS-Secret` header: a missing header gives 401, a wrong secret 403, and a body that is not a valid emergency SMS 422.

The current description, written from the code, is in [`docs/sms-protocol.md`](docs/sms-protocol.md). The older specification [`packages/sms-core/spec.md`](packages/sms-core/spec.md) still uses the `SOS` prefix and describes a placeholder geohash, so treat the code as the final word where they differ.

## API overview

All REST routes are under `/api`. Interactive documentation is at `/docs`.

| Area | Path | Routes |
|---|---|---|
| Health | `/api/health` | health check |
| Users | `/api/users` | `register/step1`, `step2`, `step3`, `login`, `profile`, `profile/photo/{kind}`, `verify-phone` |
| Guardians | `/api/guardians` | `register`, `profile`, `my-alert`, `respond/{incident_id}`, `location`, `availability`, `pending`, `approve/{guardian_id}` |
| Organizations | `/api/organizations` | `register`, `mine`, `{id}/members` (add, remove), member role, `mine/abilities`, `mine/incidents`, `incidents/{id}/status` |
| Volunteers | `/api/volunteers` | `register`, `mine` |
| SOS | `/api/sos` | `POST` to create an incident, `GET {external_id}/status` for the reporter's live status |
| SMS | `/api/sms/ingress` | `POST`, gateway secret required |
| Dispatch | `/api/dispatch` | `incidents`, `incidents/active` |
| Staff sign-in | `/api/staff` | `login` (form and `POST`), `logout` |
| Staff dashboard | `/api/backend-dashboard` | overview, stats, incidents, users, guardians, incoming reports, assign and unassign guardian, incident details, stage and approval actions, document and photo viewers, abilities page. A signed-in staff user is required; approvals and documents need an `ADMIN` |
| Metrics | `/api/metrics` | totals, summary, per endpoint (in process memory) |

**WebSockets** (outside `/api`; each connection is authenticated by role):

| Path | Who may connect | Carries |
|---|---|---|
| `/ws/incidents` | admin, dispatcher | new incidents |
| `/ws/guardians` | admin, dispatcher, guardian | guardian pings, escalations, position and status events |
| `/ws/organizations` | any role | organization alerts |

Visibility on `/api/dispatch/incidents`: admins and dispatchers see all incidents, guardians see active ones, users see their own.

## Repository layout

```text
bachao/
├── backend/
│   ├── app/main.py          FastAPI app, middleware, routers, startup
│   ├── api/                 REST routes and the HTML dashboard routes
│   ├── core/                settings, auth, database session, geohash, dev OTP, WebSocket auth
│   ├── middleware/          request ID, timing, logging, rate limit, validation, compression, errors, metrics
│   ├── model/               SQLAlchemy models and Pydantic schemas
│   ├── services/            incidents, guardians, tracking, severity, routing, organizations, volunteers
│   ├── template/            Jinja2 staff dashboard pages (Leaflet maps)
│   ├── ws/                  WebSocket channels
│   ├── run_server.py        local runner
│   └── assign_admin.py      role helper for local users
├── frontend/app/            pnpm and Turborepo workspace
│   └── apps/expo-app/       the mobile and web app (Expo Router: (auth), (offline), (online))
├── packages/sms-core/       SMS spec, TypeScript encoder, Python decoder
├── assets/                  README images and the offline demo
├── docs/                    STATUS.md, ISSUES.md, architecture.md, api.md, sms-protocol.md, setup.md, testing.md, deployment.md and use-cases.md
└── docker-compose.yml       backend service
```

## Status and verification

Bachao is in development. [`docs/STATUS.md`](docs/STATUS.md) lists every feature with how it was checked, using these words:

- **browser-checked**: the operator ran it on the web and confirmed it.
- **function-tested**: backend code called directly on a throwaway copy of the database.
- **mock-tested**: app or page scripts run against fakes.
- **type-checked only**: `tsc` passes, nothing was run.

In short: the backend paths are function-tested, parts of the app and the staff pages are browser-checked on the web, and the road route lines, the Home map and the emergency type screen map are not yet browser-checked. Nothing has been run on an Android phone; one scripted Android round is planned. The committed code has no automated test suite yet.

## Known limits

Details and severities are in [`docs/ISSUES.md`](docs/ISSUES.md). The ones to know first:

- Sign-in uses fixed development OTP codes. There is no real OTP provider, so this is not ready for production. Items marked "must fix before deployment" in `ISSUES.md` (I-31, I-32) come first.
- Road routes use the public OSRM demo server, map tiles use the public OpenStreetMap server and the web place name uses Nominatim. All three are development only, and positions go to those third parties. A keyed free-tier provider is needed before deployment.
- SQLite is the default database, tables are created on startup, and there is no migrations folder. The rate limiter and the metrics are kept in process memory, so they do not work across several processes.
- The project is released under the MIT license (see [`LICENSE`](LICENSE)). `frontend/app/LICENSE` is the separate MIT license of the starter kit the app workspace was built from.
- No tests or CI are committed. The root `backend:test` script runs `pytest`, but no test files exist.
- The root `package.json` scripts `frontend:dev`, `frontend:build` and `frontend:test` use `cd frontend`, but the app is in `frontend/app/apps/expo-app`.
- `backend/Dockerfile` has not been built here and its `COPY ../packages` line points outside the compose build context. Run the backend with `python run_server.py` for now.
- The names Bachao and Bachau are both used (for example the package `@bachau/sms-core`).

## Documentation

| Document | What it covers |
|---|---|
| [`docs/STATUS.md`](docs/STATUS.md) | Feature status and how each change was checked |
| [`docs/ISSUES.md`](docs/ISSUES.md) | Known issues with severity |
| [`docs/architecture.md`](docs/architecture.md) | How the backend is put together: layers, middleware, incident life cycle, WebSocket channels, data model |
| [`docs/api.md`](docs/api.md) | Every REST route: who may call it, what it takes and what it answers |
| [`docs/sms-protocol.md`](docs/sms-protocol.md) | The SMS text, the kind-code table, how the app writes it and how the backend reads it |
| [`docs/setup.md`](docs/setup.md) | Running the backend and the app locally: tools, settings, staff accounts, Docker |
| [`docs/testing.md`](docs/testing.md) | How changes are checked, what is committed and what is not tested |
| [`docs/deployment.md`](docs/deployment.md) | What must change before a real deployment, linked to the open issues |
| [`docs/use-cases.md`](docs/use-cases.md) | Actors, use cases and diagrams of how a report moves through the system |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | The issue, branch, signed commit and pull request flow |
| [`packages/sms-core/spec.md`](packages/sms-core/spec.md) | Older SMS format specification, out of date in places (see `docs/sms-protocol.md`) |
| [`backend/middleware/README.md`](backend/middleware/README.md) | The middleware stack |

How to contribute is described in [`CONTRIBUTING.md`](CONTRIBUTING.md).

---

<div align="center">

**Bachao** · Built to reach help when the network can't.

</div>
