# Setup guide

How to run Bachao on one computer for development. It is written from the files named in each section. **No command in this guide was run while writing it** (marked "not run"); the commands are the ones the project already uses, plus the quickstart in the README.

## What you need

| Tool | Notes |
|---|---|
| Python | Development here uses 3.14.4. The Dockerfile uses 3.11 (see Docker). |
| Node.js | The app workspace says `>=18`; development here uses Node 24. |
| pnpm | Pinned to 9.12.0 by the app workspace (`packageManager`). Run it as `corepack pnpm@9.12.0 ...`. |
| Git | Commits in this repository are SSH-signed (see CONTRIBUTING when it exists). |

There is no database server to install: the backend uses SQLite by default.

## Backend

From the repository root (not run):

```bash
cd backend
python3 -m venv venv
source venv/bin/activate            # Windows: venv\Scripts\activate
python -m pip install -r requirements.txt
cp .env.example .env                # then edit .env, see below
python run_server.py
```

- `run_server.py` starts `app.main:app` with uvicorn on `0.0.0.0:8000` with reload, and adds `packages/` to the import path. Start it from `backend/`: the `.env` file and the SQLite file are found relative to the folder you run it from.
- `requirements.txt` lists exact versions. It also lists packages the guide did not check for use (`alembic`, `psycopg2-binary`, `ngrok`); the architecture overview says there is no migration step.
- On start the backend creates the tables and the upload folders (`architecture.md`). Open `/docs` for the interactive API page and `/api/health` for a health check.

### Backend settings

`core/config.py` reads `backend/.env` (names are not case sensitive; unknown names are ignored). The names it knows:

| Name | Purpose |
|---|---|
| `DEBUG` | Development mode. Also adds the local Expo and backend origins (ports 8081 and 8000) to CORS. |
| `EXPOSE_ERROR_DETAILS` | Put exception details into 500 answers. Default false. |
| `SECRET_KEY`, `ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES` | Token signing and lifetime. Algorithm default `HS256`. |
| `ALLOWED_ORIGINS` | Comma-separated browser origins; a wildcard is dropped. |
| `DATABASE_URL` | Database address. `core/database.py` reads it and applies the SQLite-only option when it starts with `sqlite`. The README says the default is `sqlite:///./bachao.db`; that line was masked when read, so it is not confirmed here. |
| `SMS_INGRESS_SECRET` | Shared secret the SMS gateway sends as `X-SMS-Secret`. |
| `API_PREFIX` | Settings field with default `/api`; it is not in `.env.example`. |

One more name is read straight from the environment, not from `.env`: `BACHAO_DEV_OTP` in `core/dev_otp.py` (default `"1"`, meaning the development OTP codes are on).

The operator's own `backend/.env` also holds names the settings class does not read (Supabase, Mapbox, Google Maps, `SMS_FORWARDING_RECEIVER`); they are ignored. Never print or commit values.

Generate a secret with `python3 -c "import secrets; print(secrets.token_urlsafe(32))"` (the command in `.env.example`; not run).

### Sign-in and a staff account

Sign-in uses fixed development codes from `backend/core/dev_otp.py`; there is no real SMS provider yet (see `ISSUES.md`, I-27 and I-40). To use the staff dashboard, give a user the `ADMIN` or `DISPATCHER` role, then sign in again so the token carries the role (not run):

```bash
python assign_admin.py --list
python assign_admin.py --role DISPATCHER --user-id 1
```

`assign_admin.py` also takes `--phone`, `--remove-admin <id>` and, without `--role`, makes the user an admin. The staff sign-in form is at `/api/staff/login`.

## App

The app is in `frontend/app/apps/expo-app`, inside a pnpm workspace in `frontend/app` (not run):

```bash
cd frontend/app
corepack pnpm@9.12.0 install
cd apps/expo-app
cp .env.template .env                # then edit .env
corepack pnpm@9.12.0 web             # also: start, android, ios
```

- The app folder has `.env.template`, not `.env.example`. The README quickstart used the second name until this guide's change.
- Other scripts in `package.json`: `typecheck` (`tsc --noEmit`), `lint`, `test` (`jest --watchAll`), `format`, plus `supabase:*` scripts left from the starter kit. The web server in development here is started with `EXPO_NO_TELEMETRY=1 node ../../node_modules/expo/bin/cli start --web --port 8081`; port 8081 is one of the origins `DEBUG` allows.
- The root of `frontend/app` is a starter kit (its `package.json` is named `react-native-expo-supabase-starter-kit`, with `turbo` and a `LICENSE`). The app README in `apps/expo-app` is the stock Expo text and says `npm install`; use the pnpm commands above instead.

### App settings (`.env`)

The app code uses four names (found by search): `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_API_PREFIX`, `EXPO_PUBLIC_WS_URL` and `EXPO_PUBLIC_SMS_FORWARDING_RECEIVER` (the gateway phone number for offline texts; the app ignores it unless it is 7 to 15 digits). The template also has `EXPO_PUBLIC_SUPABASE_API_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`, which the search did not find in the app code, and the operator's `.env` has `EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN`, also not found.

The template lists the API, prefix and WebSocket names twice, once under "FOR Android Emulator" and once under "For Physical Device". Keep one set. The values (not read here): the emulator reaches the computer at `http://10.0.2.2:8000` (README); a real phone needs the computer's LAN address. Expo only picks up `.env` changes when the app is restarted.

## Docker

`docker-compose.yml` has one service, the backend (build context `./backend`, port 8000, `./backend/.env`, source mounted, command `uvicorn ... --reload`). The app is run on the host. Not run, and two known problems: `backend/Dockerfile` has `COPY ../packages ./packages`, which points outside the build context, and it uses Python 3.11 (I-98). Treat Docker as untested.

## Root scripts

The root `package.json` (`bachau-integrated`) has `dev`, `backend:dev`, `frontend:dev`, `docker:up` and others. `frontend:dev` runs `cd frontend && npx expo start`, but the app is under `frontend/app/apps/expo-app`; `backend:test` runs `pytest` but no test files are committed. Use the commands in this guide instead (I-98).

## Things that trip people up

- `.env` files and `bachao.db` are git-ignored; a fresh clone starts with an empty database.
- The backend comment in `.env.example` says `DATABASE_URL` is "currently ignored by the code". `core/database.py` shows that is no longer true (logged as an issue).
- Reload only restarts the backend on code changes; the app needs a restart to read a new `.env`.

## Not read

`backend/.env.example` values, the default of `DATABASE_URL`, the rest of the app's `package.json` dependencies, `app.json`, `metro.config.js`, `turbo.json`, `tooling/` and `packages/` under `frontend/app`, and everything in `supabase/`.
