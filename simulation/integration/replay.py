"""Replay one completed simulation incident through isolated Bachao API routes."""

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path
from urllib.parse import quote

from ..contracts.common import ContractError, Document
from ..contracts.events import read_run
from .bachao import GUARDIAN_RESPONSES, sos_payload
from .replay_fixtures import isolated_routes, seed_actors


class ReplayError(ValueError):
    """A fixture or an actual backend response prevented replay."""


def _response_json(response, context: str) -> Document:
    try:
        payload = response.json()
    except ValueError:
        payload = response.text
    if not response.is_success:
        detail = (
            payload.get("detail", payload) if isinstance(payload, dict) else payload
        )
        raise ReplayError(f"{context}: HTTP {response.status_code}: {detail}")
    if not isinstance(payload, dict):
        raise ReplayError(f"{context}: expected a JSON response object")
    return payload


def _required(response: Document, field: str, expected: type, context: str):
    value = response.get(field)
    if type(value) is not expected:
        raise ReplayError(f"{context}: missing or invalid response field {field}")
    return value


def replay_incident(manifest_path: Path, incident_id: str | None = None) -> Document:
    """Replay in a child process so the caller keeps its own backend settings."""
    command = [
        sys.executable,
        "-B",
        "-m",
        "simulation.integration.replay",
        str(manifest_path.resolve()),
    ]
    if incident_id is not None:
        command.append(f"--incident={incident_id}")
    result = subprocess.run(
        command,
        env=os.environ | {"DATABASE_URL": "sqlite://", "PYTHONIOENCODING": "utf-8"},
        capture_output=True,
        encoding="utf-8",
        check=False,
    )
    if result.returncode:
        raise ReplayError(
            result.stderr.strip() or f"Replay exited with status {result.returncode}"
        )
    try:
        report = json.loads(result.stdout)
    except ValueError as error:
        raise ReplayError("Replay did not return a JSON report") from error
    if not isinstance(report, dict):
        raise ReplayError("Replay did not return a JSON report object")
    return report


def _replay_in_process(manifest_path: Path, incident_id: str | None = None) -> Document:
    """Run the harness inside the standalone CLI process."""
    scenario, manifest, events = read_run(manifest_path)
    resolved_ids = [
        row["incident_id"] for row in events if row["type"] == "incident_resolved"
    ]
    if incident_id is None:
        if not resolved_ids:
            raise ReplayError("The simulation run has no resolved incident to replay")
        incident_id = resolved_ids[0]
    if incident_id not in resolved_ids:
        raise ReplayError(
            f"Incident {incident_id!r} is not resolved in this simulation run"
        )

    trace = [row for row in events if row["incident_id"] == incident_id]
    report = next(row for row in trace if row["type"] == "report_created")
    responses = [row for row in trace if row["type"] in GUARDIAN_RESPONSES]

    with isolated_routes() as fixture:
        with fixture.sessions.begin() as session:
            actors = seed_actors(
                session, scenario, {row["guardian_id"] for row in responses}
            )
        reporter = fixture.headers(actors.reporter_id)
        sos_path = f"{fixture.prefix}/sos"
        context = f"Event {report['event_id']} POST {sos_path}"
        created = _response_json(
            fixture.client.post(sos_path, json=sos_payload(report), headers=reporter),
            context,
        )
        database_id = _required(created, "database_id", int, context)
        reference = _required(created, "incident_id", str, context)

        applied = []
        for row in responses:
            user_id, guardian_id = actors.guardians[row["guardian_id"]]
            response_type = GUARDIAN_RESPONSES[row["type"]]
            path = f"{fixture.prefix}/guardians/respond/{database_id}"
            context = f"Event {row['event_id']} POST {path} ({response_type})"
            reply = _response_json(
                fixture.client.post(
                    path,
                    data={"response_type": response_type},
                    headers=fixture.headers(user_id),
                ),
                context,
            )
            if _required(reply, "incident_id", int, context) != database_id:
                raise ReplayError(
                    f"{context}: backend returned a different incident ID"
                )
            applied.append(
                {
                    "event_id": row["event_id"],
                    "simulation_time_s": row["time_s"],
                    "guardian_id": row["guardian_id"],
                    "backend_guardian_id": guardian_id,
                    "backend_response_id": _required(
                        reply, "response_id", int, context
                    ),
                    "response_type": response_type,
                }
            )

        path = f"{sos_path}/{quote(reference, safe='')}/status"
        status = _response_json(
            fixture.client.get(path, headers=reporter), f"GET {path}"
        )
        if status.get("reference") != reference or status.get("status") != "resolved":
            raise ReplayError(
                f"GET {path}: reporter did not receive the resolved incident"
            )
        return {
            "run_id": manifest["run_id"],
            "incident_id": incident_id,
            "backend_incident_id": database_id,
            "backend_reference": reference,
            "backend_status": status["status"],
            "category": status["type"],
            "responses": applied,
        }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "manifest", type=Path, help="Manifest of a completed shared simulation run"
    )
    parser.add_argument(
        "--incident", help="Synthetic incident ID; defaults to the first resolution"
    )
    args = parser.parse_args()
    try:
        result = _replay_in_process(args.manifest, args.incident)
    except (ContractError, OSError, ReplayError) as error:
        parser.error(str(error))
    print(json.dumps(result, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
