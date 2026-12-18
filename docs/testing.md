# Testing

Use the [README local smoke test](../README.md#local-smoke-test) for a managed session with synthetic accounts, isolated SQLite data and recipient-free SMS drafts.

## Automated checks

From the repository root, run the standard-library tooling suite on Linux or WSL 2:

```bash
python3 -m unittest discover -s scripts/tests -v
```

The suite uses temporary checkouts and fake command and HTTP responses. Its Linux-only process test starts a disposable sleeping process to verify the lock and process ownership. It needs no backend, Metro, browser or phone.

From `frontend/app/apps/expo-app`, run the app type gate and the focused SMS draft check after installing dependencies:

```bash
corepack pnpm@9.12.0 exec tsc --noEmit
corepack pnpm@9.12.0 exec jest --runInBand --watch=false --runTestsByPath components/__tests__/smsDraft.test.js
```

The app also has a lint script and legacy root test commands.

## Continuous integration

The [CI workflow](../.github/workflows/ci.yml) runs on pull requests targeting `master` and on every push to `master`, including merges. GitHub reports two jobs in the pull request checks.

- **Python checks** compile the backend and simulation source, then run the tooling, simulation export, shared contract, and isolated backend replay suites on Python 3.14.
- **Expo checks** install the workspace dependencies using the committed pnpm lockfile, then run the TypeScript gate and Jest suite on Node.js 22.

## Verification labels

| Label | Meaning |
|---|---|
| browser-checked | The project owner ran it on the web and confirmed it. |
| function-tested | The real function ran against disposable synthetic data or fixtures. |
| mock-tested | A check ran with fake service, browser or device behavior. |
| type-checked only | TypeScript checked the code. |
| read from code only | The behavior was inspected in the source. |
| not run | Execution has yet to be verified. |

Tests that start servers or browsers require the owner's agreement. Record the actual command and exit status. Keep secrets, personal phone numbers and identity documents out of verification logs and fixtures.

### Backend function tests

After running local setup, run the automated backend tests from the repository root:

```bash
PYTHONPATH=backend DATABASE_URL=sqlite:// backend/venv/bin/python -m unittest discover -s backend/tests -v
```

The Alerts feed tests use their own in-memory SQLite database with synthetic reports and guardian responses.

Use a fresh temporary SQLite database. Set `DATABASE_URL` before importing the backend, initialize the database with `core.init_db.init_database()`, and use the SQLAlchemy models for synthetic fixtures. Set the test's working directory to the temporary folder before importing routes so uploads stay there. Use the backend virtual environment and put the repository's `backend` and `packages` directories on the Python import path.

FastAPI's test client requires `httpx`, which is kept out of the production backend requirements. Install the pinned test extra with `backend/venv/bin/pip install -r backend/requirements-test.txt` before running endpoint integration tests. WebSocket publishing can log event loop noise outside a running server.

### SMS decoder

`backend/services/sms-ingest/send_test_sms.py` is a manual gateway helper. Use its dry run to build a sample payload for decoding:

```bash
python3 backend/services/sms-ingest/send_test_sms.py --dry-run
```

Without `--dry-run`, it POSTs to the service listening on port 8000 and can create an incident. The README smoke test uses draft inspection.

## Known coverage gaps

Device composer support depends on the installed Android Messages app. Road routing, maps, WebSocket behavior, rate limits and severity scoring have the coverage recorded in [STATUS.md](STATUS.md) and [ISSUES.md](ISSUES.md).
