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

[What it is](#what-it-is) · [How it works](#how-it-works) · [Local development](#local-development) · [Configuration](#configuration) · [SMS protocol](#sms-protocol) · [API](#api-overview) · [Status](#status-and-verification) · [Limits](#known-limits) · [Docs](#documentation)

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
| App | Expo ~52, React Native ^0.76, Expo Router ~4, React 18.3, TypeScript ^5.7, NativeWind, pnpm 9.12.0 workspace with Turborepo, Node 22 or newer |
| Maps | Leaflet inside a WebView (a frame on the web) with OpenStreetMap tiles; road routes from the public OSRM demo server (development only) |
| SMS | `packages/sms-core`: a TypeScript encoder and a Python decoder, plus the written spec |

## Local development

Run the commands below in **Ubuntu WSL 2** or native Linux. A checkout in the Linux filesystem (for example `~/src/bachao`) works, including paths with spaces. Web development needs Git, Python 3.11+ with `venv` (on Ubuntu, install the matching `python3-venv` package), and Node.js 22+ with Corepack or pnpm 9.12.0 on the Linux PATH. Use a supported Node.js release. Load your Node version manager before running these commands. Physical Android also needs Windows WSL interoperability, Windows Platform-Tools, and Expo Go for the repository's Expo SDK.

### Set up and start

First enter the checkout in your WSL or Linux terminal. A Windows checkout on the D: drive is normally under `/mnt/d` in WSL. For example, use `cd /mnt/d/src/bachao` if the checkout is at `D:\src\bachao`. For a checkout in the Linux filesystem, use its Linux path, such as `cd ~/src/bachao`.

Confirm that `ls scripts/dev.py` finds the development command. Then set up the checkout and start the web app:

```bash
python3 scripts/dev.py setup
python3 scripts/dev.py start
```

The default target is web. Open [http://127.0.0.1:8081](http://127.0.0.1:8081) in a browser. In WSL, use that URL in your Windows browser once the Windows checks pass. On native Linux, open it in your Linux browser. The backend health route is [http://127.0.0.1:8000/api/health](http://127.0.0.1:8000/api/health). `npm run dev` from the root is an alias for `start`. The old root `backend:dev` and `frontend:dev` commands are retired.

Setup creates `backend/venv`, installs the pinned Python requirements and runs the frozen pnpm installation in `frontend/app`. It creates the Expo app's `.env` if missing and generates separate signing and SMS ingress secrets in ignored `.bachao-dev/data/secrets.json`. It preserves existing environment files. Install frontend dependencies in the same environment that runs Expo. If this checkout already has Windows-generated `node_modules` directories, move those aside before installing from WSL. Run setup again after dependency changes. If an earlier attempt left a virtual environment without pip, setup restores pip in that environment once the matching Ubuntu venv package is installed.

The managed backend uses `.bachao-dev/data/bachao.db` and writes sample uploads under `.bachao-dev/data/uploads/`. The workflow supplies local CORS settings, the existing development OTPs, and its own SQLite and signing configuration. The managed app disables Expo dotenv loading and supplies the loopback API and WebSocket addresses, `/api`, an empty SMS receiver, and synthetic SOS coordinates. Doctor shows when configured values differ from those effective settings. Correct conflicting app URLs in the development dotenv files or unset inherited values before starting. Reserve LAN or emulator addresses such as `10.0.2.2` for a separately configured manual workflow.

### Physical Android with Windows ADB

1. In **Windows**, download [SDK Platform-Tools for Windows](https://developer.android.com/tools/releases/platform-tools#downloads). Extract the `platform-tools` folder to `%LOCALAPPDATA%\Android\Sdk`, or use the full path to your existing extraction. Android Studio is optional. Install [Expo Go for Android SDK 52](https://expo.dev/go?device=true&platform=android&sdkVersion=52) on the phone. Expo Go 2.32.20 is the documented tested build for SDK 52.
2. Put the unlocked phone and PC on the same reachable network. In **Android Settings → Developer options → Wireless debugging**, turn it on. For first-time pairing, select **Pair device with pairing code**. In **Windows PowerShell**, use the temporary address and enter the six-digit code when prompted. The terminal variable below is only for this PowerShell session.

   ```powershell
   $adb = Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools\adb.exe'
   & $adb version
   $pairAddress = Read-Host 'Pairing IP address and temporary port'
   & $adb pair $pairAddress
   if ($LASTEXITCODE -ne 0) { throw 'Pairing failed. Reopen the pairing dialog and retry.' }
   ```

3. On the **main Wireless debugging screen**, read the current connection address. In **WSL**, run the following and enter that address when prompted. The workflow verifies the Expo Go manifest before using Windows ADB to forward phone traffic on ports 8000 and 8081 through Windows localhost to WSL.

   ```bash
   read -r -p 'Connection address from the main Wireless debugging screen (IP:PORT): ' device
   python3 scripts/dev.py start --android --connect "$device"
   python3 scripts/dev.py doctor --android --serial "$device"
   ```

   If already connected, run `python3 scripts/dev.py start --android`. With multiple devices, run `& $adb devices -l` in Windows PowerShell and pass `--serial SERIAL` in WSL, or set `BACHAO_ANDROID_SERIAL`. If your ADB extraction lives elsewhere, set `BACHAO_ADB` in WSL to its full `adb.exe` path, for example `export BACHAO_ADB='/mnt/c/Tools/Android SDK/platform-tools/adb.exe'`.
4. After wireless debugging disconnects, reread the address on the main screen. In **WSL**, run:

   ```bash
   read -r -p 'Current connection address (IP:PORT): ' device
   python3 scripts/dev.py reconnect --connect "$device"
   ```

   If ADB still lists the device, `python3 scripts/dev.py reconnect` restores its missing forwards and reopens `exp://127.0.0.1:8081/--/launch`. Choose `--serial SERIAL` when multiple devices are listed. A changed connection port normally needs a new connection, while the existing pairing can be reused.

### Three-terminal workflow on Windows

Run setup once using the steps above. For day-to-day work, use two Ubuntu WSL terminals for logs and a Windows PowerShell terminal for the phone. Run these commands from your Bachao checkout where indicated.

**Terminal 1 — Ubuntu WSL, start Bachao and follow backend logs**

```bash
# From the repository root, after loading your Node version manager
python3 scripts/dev.py start && tail -n 40 -F .bachao-dev/logs/backend.log
```

**Terminal 2 — Ubuntu WSL, follow Expo logs**

```bash
# From the repository root
tail -n 40 -F .bachao-dev/logs/metro.log
```

**Terminal 3 — Windows PowerShell, reconnect the phone and launch Expo Go**

In the first two lines, use the distro name shown by `wsl.exe --list --quiet` and the Linux checkout path shown by `pwd` in your WSL terminal. Use the address on the phone's main **Wireless debugging** screen.

```powershell
$distro = 'Ubuntu-24.04'
$checkout = '/home/your-user/bachao'
$device = Read-Host 'Enter the current Wireless debugging IP and port'
wsl.exe -d $distro --cd $checkout -- python3 scripts/dev.py reconnect --connect $device
```

Closing the log terminals or pressing Ctrl+C in either one stops the log view. The backend and Expo keep running. From the repository root, use `python3 scripts/dev.py stop` to stop both services or `python3 scripts/dev.py restart` to restart them.

### Operate and diagnose

| Command in WSL or Linux | What it does |
|---|---|
| `python3 scripts/dev.py doctor` | Checks tools, configuration, backend and Metro for web. Add `--android` for Windows ADB, Expo Go and forwarding checks. |
| `python3 scripts/dev.py status` | Checks the two managed services. Returns nonzero if a service is stopped, unhealthy or unverified. |
| `python3 scripts/dev.py stop` | Stops this checkout's managed processes. Safe to repeat. |
| `python3 scripts/dev.py restart` | Restarts both services and preserves sample data. Add `--clear` to clear the Metro cache, or `--android` to reopen Expo Go. |
| `python3 scripts/dev.py logs` | Shows recent output. Full logs live in `.bachao-dev/logs/backend.log` and `.bachao-dev/logs/metro.log`. |
| `python3 scripts/dev.py --help` | Lists commands. Each command also accepts `--help`. |

### Local smoke test

The default preview uses the device’s location. For this smoke test, use synthetic account details and images and run `python3 scripts/dev.py restart --smoke`. Add `--android` if you want to reopen Expo Go. Smoke mode uses a synthetic SOS position and permits recipient-free drafts. Run `python3 scripts/dev.py restart` afterward to use the device’s location again.

1. Run setup and start, then run doctor for the chosen target. From WSL, check that `curl -fsS http://127.0.0.1:8000/api/health` returns `{"status":"ok"}` and `curl -fsS http://127.0.0.1:8081/status` returns `packager-status:running`. Open the printed web or Android URL.
2. Start phone sign-in with `9800000000`, used here only as a fixture against the isolated backend. Enter `VERIFY_PHONE_OTP` from [the backend development OTP module](backend/core/dev_otp.py). Reaching **Add your identity photos** verifies the new-account branch. Complete the identity-photo and profile steps with a synthetic name, age `30`, `bachao-smoke@example.com`, and copies of a non-personal PNG such as `frontend/app/apps/expo-app/assets/images/icon.png`. For device camera capture, photograph a blank card. Confirm you reach Home, then sign out and sign in again with the same fixture to exercise the registered-account branch. No OTP SMS is delivered.
3. While online and signed in, open [the SOS preview](http://127.0.0.1:8081/sos-preview?type=medical) on web or open and review a Medical report from Home on Android. The location should say **Synthetic test position** or show coordinates near `27.7, 85.3`. Hold to submit the SOS and let the undo window expire if shown. Verify the reference on the live report screen and a successful `POST /api/sos` in the backend log. Check the local SQLite row from the repository root:

   ```bash
   python3 - <<'PY'
   import sqlite3
   with sqlite3.connect('file:.bachao-dev/data/bachao.db?mode=ro', uri=True) as db:
       for row in db.execute('SELECT external_id, source, latitude, longitude FROM incidents ORDER BY id DESC LIMIT 3'):
           print(row)
   PY
   ```

   Expect the displayed reference, source `APP`, and the synthetic coordinates. The new database has no live responders.
4. Open [a forced SMS preview](http://127.0.0.1:8081/sos-preview?type=medical&delivery=sms). On Android, open the matching Expo Go route using **Windows PowerShell** with the same `$adb` from pairing.

   ```powershell
   $serial = Read-Host 'Device serial shown by adb devices -l'
   & $adb -s $serial shell am start -a android.intent.action.VIEW -d "'exp://127.0.0.1:8081/--/sos-preview?type=medical&delivery=sms'" -p host.exp.exponent
   ```

   Loading first with Wi-Fi connected keeps Metro reachable while the route forces SMS. Select **Cardiac Arrest**, then **Continue to SMS**. The packet should be `SMS-M-tuutt49s4n-<6-character ID>-03`. The geohash decodes near `27.7, 85.3`. For a connectivity-loss check, keep the loaded preview open, turn off Wi-Fi and mobile data, and repeat draft preparation.
5. On supported Android devices select **Open Messages**, confirm the body matches and the recipient field is empty, then cancel or discard the draft. If the Messages app cannot open an empty-recipient draft, inspect the in-app preview. The browser supports draft inspection without a system composer. Leave the isolated incident list unchanged by these offline steps.

### Troubleshooting

| Symptom | Likely cause | Diagnostic | Recovery |
|---|---|---|---|
| API unavailable or sign-in cannot connect | Stopped backend or incorrect API/WS environment | `doctor`, backend health and `backend.log` | Correct the local settings, then run `start`. |
| Metro unavailable | Expo stopped or exited during startup | `doctor`, Metro `/status` and `metro.log` | Correct the error in the log, then run `start`. |
| Metro on a different port | One of the fixed ports is occupied or Expo was started manually | `doctor` and the Expo terminal | Close the conflicting session from its own terminal or checkout, then run `start`. |
| Expo Go missing or incompatible | Installed build cannot run the app's SDK | `doctor --android` reports the package version or unknown compatibility | Install the SDK-specific Expo Go build linked in doctor. |
| No phone, or phone offline or unauthorized | Wireless debugging is off, the connection port changed, or authorization is pending | `& $adb devices -l` in Windows PowerShell | Unlock the phone, enable Wireless debugging and reconnect to the current main-screen address. Accept the prompt or pair if needed. |
| Phone connected but the API or bundle fails | Missing or conflicting reverse mapping | `doctor --android` or `& $adb -s SERIAL reverse --list` in Windows PowerShell | Run `reconnect`. Resolve a reported mapping conflict with the owner of that forwarding session first. |
| WSL services healthy but Windows browser or phone fails | Windows localhost cannot reach the WSL listener, or reaches a different instance | In Windows PowerShell run `curl.exe -fsS http://127.0.0.1:8000/api/health` and `curl.exe -fsS http://127.0.0.1:8081/status` | Check that Ubuntu uses WSL 2, Windows interoperability works, localhost forwarding is enabled for WSL NAT, and no Windows process occupies the ports. See [Microsoft's WSL networking guide](https://learn.microsoft.com/windows/wsl/networking). Retry doctor before reconnecting. |
| Expo Go shows **Something went wrong**, but both service and device checks pass | JavaScript bundling or app runtime error | Reload the app while checking `metro.log`. If Metro bundles successfully, inspect the error overlay, browser console or `& $adb -s SERIAL logcat -d -s ReactNativeJS AndroidRuntime` in Windows PowerShell. | Fix the first bundle or runtime error. After moving the checkout or changing dependencies, try `restart --clear` and `reconnect`. |

## Configuration

Use these settings for manual runs and deployments. The [managed local workflow](#local-development) supplies its own isolated settings.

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
- GitHub Actions runs Python and Expo checks on pull requests to `master` and on pushes to `master`. See the [testing guide](docs/testing.md#continuous-integration). The legacy root `backend:test` command still expects pytest.
- The legacy root `frontend:build` and `frontend:test` scripts still use the old frontend path.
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
| [`docs/setup.md`](docs/setup.md) | Link to local development, plus staff account and Docker notes |
| [`docs/testing.md`](docs/testing.md) | How changes are checked, what is committed and what is not tested |
| [`docs/response-simulation.md`](docs/response-simulation.md) | Synthetic response lifecycle, dispatch rules, and engine tests |
| [`docs/incident-replay.md`](docs/incident-replay.md) | Staff-only synthetic incident replay, isolation and test command |
| [`docs/simulation-exports.md`](docs/simulation-exports.md) | Offline synthetic event-log reports, paired comparison, metrics and reproducible fixture |
| [`docs/deployment.md`](docs/deployment.md) | What must change before a real deployment, linked to the open issues |
| [`docs/use-cases.md`](docs/use-cases.md) | Actors, use cases and diagrams of how a report moves through the system |
| [`docs/simulation-contract.md`](docs/simulation-contract.md) | Shared simulation formats, example run, and Bachao contract mapping |
| [`docs/simulation-backend-replay.md`](docs/simulation-backend-replay.md) | Replay a shared simulation incident through isolated Bachao API routes |
| [`docs/simulation-scenarios.md`](docs/simulation-scenarios.md) | Generate seeded normal-load, surge, and responder-shortage scenarios |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | The issue, branch, signed commit and pull request flow |
| [`packages/sms-core/spec.md`](packages/sms-core/spec.md) | Older SMS format specification, out of date in places (see `docs/sms-protocol.md`) |
| [`backend/middleware/README.md`](backend/middleware/README.md) | The middleware stack |

How to contribute is described in [`CONTRIBUTING.md`](CONTRIBUTING.md).

---

<div align="center">

**Bachao** · Built to reach help when the network can't.

</div>
