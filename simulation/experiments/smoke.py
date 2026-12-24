"""Exercise the contributor quickstart with temporary synthetic run bundles."""

import csv
import json
import os
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from xml.etree import ElementTree

from ..contracts.events import read_run
from ..scenarios.generate import PRESETS
from .compare import BASELINE, COORDINATED

SEED = 141
ROOT = Path(__file__).resolve().parents[2]
RUN_FILES = ("generation.json", "scenario.json", "manifest.json", "events.jsonl")


def require(condition: bool, message: str) -> None:
    if not condition:
        raise RuntimeError(message)


def command(*args: str | Path, report_json: bool = False) -> str:
    env = os.environ | {
        "PYTHONPATH": os.pathsep.join(str(ROOT / directory) for directory in ("backend", "packages")),
        "PYTHONIOENCODING": "utf-8",
        "DATABASE_URL": "sqlite://",
    }
    argv = [sys.executable, "-B", *map(str, args)]
    result = subprocess.run(
        argv, cwd=ROOT, env=env, capture_output=True, encoding="utf-8", timeout=90
    )
    if result.returncode:
        raise RuntimeError(f"{subprocess.list2cmdline(argv)}: {result.stderr.strip()}")
    if result.stdout and not report_json:
        print(result.stdout, end="")
    return result.stdout


def csv_rows(path: Path) -> list[dict]:
    with path.open(encoding="utf-8", newline="") as stream:
        return list(csv.DictReader(stream))


def check_svg(path: Path, scenario_id: str) -> None:
    svg = ElementTree.parse(path).getroot()
    content = " ".join(svg.itertext())
    require(svg.tag == "{http://www.w3.org/2000/svg}svg", f"Invalid SVG: {path.name}")
    require(
        "SYNTHETIC SIMULATION DATA" in content
        and scenario_id in content
        and f"seed {SEED}" in content.lower(),
        f"Missing synthetic run context in {path.name}",
    )


def verify_preset(root: Path, name: str, code_version: str) -> Path:
    run = root / f"{name}-{SEED}"
    manifest_path = run / "manifest.json"
    generation_args = ("--seed", str(SEED), "--code-version", code_version)
    command(
        "-m", "simulation.scenarios.generate", "--preset", name,
        *generation_args, "--output", run,
    )
    command("-m", "simulation.experiments.run", manifest_path)
    scenario, manifest, events = read_run(manifest_path)
    require(
        manifest["seed"] == SEED
        and manifest["code_version"] == code_version
        and manifest["provenance"]["synthetic"] is True
        and manifest["policy"] == {"id": BASELINE, "settings": {}},
        f"Unexpected provenance for {name}",
    )

    export = root / f"{name}-export"
    command("backend/export_simulation.py", manifest_path, export)
    summary = json.loads((export / "summary.json").read_text(encoding="utf-8"))
    metadata = json.loads((export / "metadata.json").read_text(encoding="utf-8"))
    incidents = summary["incidents"]
    reported = sum(event["type"] == "report_created" for event in events)
    resolved = sum(event["type"] == "incident_resolved" for event in events)
    require(reported > 0 and resolved > 0, f"Expected a completed incident for {name}")
    require(
        (incidents["reported"], incidents["resolved"]) == (reported, resolved),
        "Export counts disagree with events",
    )
    require(
        summary["synthetic"] is True
        and metadata["synthetic"] is True
        and metadata["metadata"]["seed"] == SEED
        and metadata["metadata"]["code_version"] == code_version,
        "Export lost synthetic provenance",
    )
    require(
        len(csv_rows(export / "incident_details.csv")) == reported,
        "Incident detail count disagrees with events",
    )
    require(
        sum(int(cell["incident_count"]) for cell in csv_rows(export / "hotspot_counts.csv")) == reported,
        "Hotspot counts disagree with events",
    )
    require(
        len(csv_rows(export / "guardian_workload.csv")) == len(scenario["guardians"]),
        "Workload roster differs",
    )
    require(bool(csv_rows(export / "incident_trends.csv")), "Missing incident trend data")
    require(summary["responder_capacity"]["available"] is True, "Missing measured responder capacity")
    for chart in ("hotspot_heatmap", "incident_trends", "queue_trends", "responder_demand"):
        check_svg(export / f"{chart}.svg", scenario["scenario_id"])

    pair = root / f"{name}-comparison"
    command(
        "-m", "simulation.experiments.compare", "--config", run / "generation.json",
        *generation_args, "--output", pair,
    )
    pair_seed = pair / f"seed-{SEED}"
    baseline_path = pair_seed / BASELINE / "manifest.json"
    coordinated_path = pair_seed / COORDINATED / "manifest.json"
    require(
        all(
            (run / filename).read_bytes() == (baseline_path.parent / filename).read_bytes()
            for filename in RUN_FILES
        ),
        f"The repeated {name} FIFO run differs from the first run",
    )
    second_scenario, second, _ = read_run(coordinated_path)
    require(
        second_scenario == scenario
        and second["run_id"] != manifest["run_id"]
        and second["code_version"] == code_version
        and second["policy"] == {"id": COORDINATED, "settings": {"seconds_per_tier": 60}},
        f"Paired {name} run did not reuse the same scenario and provenance",
    )
    comparison = json.loads((pair_seed / "comparison.json").read_text(encoding="utf-8"))
    policies = comparison["policies"]
    require(
        comparison["synthetic"] is True
        and comparison["seed"] == SEED
        and set(policies) == {BASELINE, COORDINATED}
        and comparison["differences_second_minus_first"]["incidents.reported"] == 0
        and policies[BASELINE]["configuration"] == policies[COORDINATED]["configuration"],
        f"Invalid matched policy output for {name}",
    )
    if name == "surge":
        conflict = comparison["capacity_conflict"]
        require(
            conflict is not None and conflict["fifo_selected"] != conflict["coordinated_selected"],
            "The surge example should include a capacity conflict",
        )
    paired_export = root / f"{name}-paired-export"
    command(
        "backend/export_simulation.py", baseline_path, paired_export,
        "--compare", coordinated_path,
    )
    require(bool(csv_rows(paired_export / "comparison_metrics.csv")), "Missing paired metrics")
    check_svg(paired_export / "responder_capacity_comparison.svg", scenario["scenario_id"])
    return manifest_path


def main() -> None:
    code_version = subprocess.check_output(
        ["git", "rev-parse", "HEAD"], cwd=ROOT, encoding="utf-8"
    ).strip()
    with TemporaryDirectory(prefix="bachao-simulation-") as directory:
        root = Path(directory)
        manifests = {name: verify_preset(root, name, code_version) for name in PRESETS}

        manifest = manifests["normal"]
        _, _, events = read_run(manifest)
        resolved = next(
            event["incident_id"] for event in events if event["type"] == "incident_resolved"
        )
        replay = json.loads(
            command(
                "-m", "simulation.integration.replay", manifest, "--incident", resolved,
                report_json=True,
            )
        )
        actions = [step["response_type"] for step in replay["responses"]]
        require(
            replay["incident_id"] == resolved
            and replay["backend_status"] == "resolved"
            and isinstance(replay["backend_incident_id"], int)
            and bool(replay["backend_reference"])
            and actions[-3:] == ["ACCEPTED", "ARRIVED", "COMPLETED"],
            "Generated incident did not complete the authenticated replay",
        )
    require(not root.exists(), "Temporary smoke workspace was retained")
    print("Simulation quickstart passed for normal, surge and shortage, including isolated replay.")


if __name__ == "__main__":
    main()
