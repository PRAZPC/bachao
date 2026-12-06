# Testing

This page says how changes are checked in Bachao today, what exists in the repository and what does not. It is written from files that were listed and read; **no command here was run while writing it**.

## What exists in the repository

- **No automated test suite is committed and there is no CI.** A search of the tracked files found no `.github` folder, no `conftest.py`, no `pytest.ini`, no jest config file and no `*.test.*` or `*.spec.*` files.
- `backend/services/sms-ingest/send_test_sms.py` is a manual helper, not a test: it builds an SMS text and posts it to the ingress route like the gateway phone would (see below).
- `bachao/test/widget_test.dart` is tracked. It was not read; it looks like a leftover from another project.
- The root script `backend:test` runs `pytest`, but `pytest` is not in `backend/requirements.txt` and no test files exist. `frontend:test` points at a folder that does not exist (I-98).
- The app's `package.json` has `"test": "jest --watchAll"` with the `jest-expo` preset in a `jest` key. No jest test files were found.
- `typecheck` (`tsc --noEmit`) and `lint` exist as app scripts.

## How checks are done instead

The words used in `STATUS.md` and the README:

| Label | Meaning |
|---|---|
| browser-checked | The project owner ran it on the web and confirmed it. |
| function-tested | Backend code called directly on a throwaway copy of the database. |
| mock-tested | App or page scripts run against fakes. |
| type-checked only | `tsc` passes, nothing was run. |
| read from code only | Nothing was run; a statement is from reading the files. |

Nothing has been run on an Android phone yet; one scripted Android round is planned.

### Backend function tests

The method used so far (a script is written for a change, run, and not committed):

1. Copy the database to a temporary folder, never the real file.
2. Point the backend at the copy with `DATABASE_URL`. `core/database.py` reads this setting, and an environment variable is used over `.env`.
3. Run from `backend/` with the import path set, and call route or service functions directly.

```bash
cd backend
T=$(mktemp -d); cp bachao.db "$T/test.db"
DATABASE_URL="sqlite:///$T/test.db" PYTHONPATH="$PWD:$PWD/../packages" ./venv/bin/python my_check.py
```

Notes:

- The virtual environment has no HTTP client (`httpx` is not in `requirements.txt`), so FastAPI's test client is not available. Call the route functions directly.
- WebSocket publishing prints event loop noise when called outside the server. That is expected.
- The project owner's local database holds seed incidents (for example one assigned to guardian 1 and still in progress). A test of "the guardian's current alert" must first clear other incidents assigned to that guardian on the copy, because the newest one wins. This describes the owner's local database, which is git-ignored, not a fresh clone.
- Use the SQLAlchemy models and enums for setup; do not hand-write SQL for state changes.
- Never print secrets or real phone numbers.

### SMS decoder checks

The decoder can be called directly with the backend on the import path (`from sms_decoder_local import decode_sms`). The cases used for `sms-protocol.md` are listed there. A live check is possible with the manual helper, which creates a real incident in the database of the server it posts to:

```bash
python backend/services/sms-ingest/send_test_sms.py --dry-run
```

`--dry-run` only prints the text. Without it the helper posts to `http://127.0.0.1:8000/api/sms/ingress` and reads `SMS_INGRESS_SECRET` from the environment. `--ref` reuses an ID to simulate a repeated delivery.

### App checks

- **Type check (a gate):** from `frontend/app/apps/expo-app`, `corepack pnpm@9.12.0 exec tsc --noEmit`. The baseline is 0 errors. If it touches `frontend/app/pnpm-lock.yaml`, restore it with `git restore`.
- **Mock tests:** a small script is compiled with `tsc` into a temporary folder (`--module commonjs --target es2019 --esModuleInterop --skipLibCheck --moduleResolution node`), with stubs for modules that need a device, then run with node.
- **Browser checks:** the Expo web build on port 8081 against the backend on port 8000, done by the project owner.

### Rules for a check

- A check that matters is a gate: it prints `STOP:` and stops. Read the real exit status of the script, not of a pipe.
- Say what was run. Do not state a result that was not seen, and do not predict how many checks a script prints.
- Tests that start servers or browsers need the owner's agreement.

## What is not tested

- No committed test of any kind, so nothing stops a regression except a person re-running a check.
- Road route lines (reporter, guardian, staff), the Home map and the emergency type screen map are not browser-checked.
- The WebSocket socket filter is function-tested only.
- Nothing has run on an Android phone or iPhone.
- Rate limiting, metrics and the WebSocket managers are in process memory and were not load-tested.
- Severity scoring is not validated against real data (I-77).

## Not read

`bachao/test/widget_test.dart`, the jest setup files in the app (none were found), and the contents of the throwaway scripts used earlier (they were not committed).
