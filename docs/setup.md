# Setup guide

The [README local development guide](../README.md#local-development) is the maintained setup path for Linux and Ubuntu WSL 2. It includes web and Android startup, pairing, recovery and a synthetic smoke test.

## Test an SMS draft with the device location

Run `python3 scripts/dev.py restart --sms-draft --android` from WSL or Linux. The preview keeps the device’s location and opens a draft with an empty recipient field. Back out of Messages after inspecting the draft. Run `python3 scripts/dev.py restart` to return to the default preview.

## Optional staff dashboard

After creating a synthetic account with the managed workflow, run these commands from the repository root. Use the selected synthetic user ID for the second command. Running the script from the dedicated data directory points it at the managed database.

```bash
repo="$PWD"
cd "$repo/.bachao-dev/data"
"$repo/backend/venv/bin/python" "$repo/backend/assign_admin.py" --list
"$repo/backend/venv/bin/python" "$repo/backend/assign_admin.py" --role DISPATCHER --user-id 1
cd "$repo"
```

Sign in again at [the local staff login](http://127.0.0.1:8000/api/staff/login) to pick up the new role. The role helper also accepts `--phone` and `--remove-admin`.

## Docker

`docker-compose.yml` describes a backend-only service with build context `./backend`, port 8000, `./backend/.env`, and a reload command. The app runs separately. Docker remains untested for this workflow. The backend Dockerfile attempts `COPY ../packages ./packages`, which points outside the Compose build context, and uses Python 3.11. See [I-98](ISSUES.md#i-98-repository-hygiene).
