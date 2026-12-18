"""Compare FIFO dispatch with severity-weighted queueing on synthetic runs."""

from __future__ import annotations

import argparse
from collections import defaultdict
from importlib.util import find_spec
from pathlib import Path
from typing import TYPE_CHECKING

from backend.services.severity_tiers import SUB_TYPE_TIER
from backend.services.simulation_export import compare_runs, shared_run_to_log

from ..contracts.common import (
    ContractError,
    Document,
    canonical_json,
    number,
    read_json,
)
from ..contracts.events import serialize_events
from ..integration.engine import run_scenario
from ..scenarios.generate import (
    CONFIG_FILE,
    EVENT_FILE,
    MANIFEST_FILE,
    PRESETS,
    SCENARIO_FILE,
    generate_scenario,
    preset,
    validate_config,
)

if TYPE_CHECKING:
    from ..agents import IncidentReport
    from ..dispatch import Candidate

BASELINE = "fifo-nearest"
COORDINATED = "severity-wait"
TIER_STEPS = {"A": 4, "B": 3, "C": 2, "D": 1, "E": 0}
DEFAULT_SEEDS = (141, 142, 143)


def severity_tier(subtype: str | None) -> str:
    """Read Bachao's static subtype tier for synthetic grouping."""
    return SUB_TYPE_TIER.get(subtype, "unspecified")


class SeverityWaitPolicy:
    """Trade a bounded amount of waiting time for each higher severity tier."""

    def __init__(self, seconds_per_tier: float = 60) -> None:
        self.seconds_per_tier = number(seconds_per_tier, "seconds_per_tier")
        number(
            self.seconds_per_tier * max(TIER_STEPS.values()), "maximum priority credit"
        )

    def order_pending(
        self, reports: tuple[IncidentReport, ...]
    ) -> list[IncidentReport]:
        return sorted(reports, key=self._order)

    def _order(self, report: IncidentReport) -> tuple[float, float, str]:
        credit = self.seconds_per_tier * TIER_STEPS.get(
            severity_tier(report.subtype), 0
        )
        return report.reported_at - credit, report.reported_at, report.incident_id

    def select_guardian(
        self, report: IncidentReport, candidates: tuple[Candidate, ...]
    ) -> Candidate:
        from ..dispatch import FifoNearestPolicy

        return FifoNearestPolicy().select_guardian(report, candidates)


def _write_json(path: Path, document: Document) -> None:
    path.write_bytes((canonical_json(document) + "\n").encode())


def _comparison_input(manifest_path: Path, scenario: Document) -> Document:
    log = shared_run_to_log(manifest_path)
    tiers = {
        report["id"]: severity_tier(report.get("subtype"))
        for report in scenario["reports"]
    }
    for event in log["events"]:
        if event["type"] == "reported":
            event["priority"] = tiers[event["incident_id"]]
    return log


def capacity_conflict(
    scenario: Document, fifo: list[Document], coordinated: list[Document]
) -> Document | None:
    """Find two waiting reports served in opposite order by the same guardian."""
    reports = {report["id"]: report for report in scenario["reports"]}
    first = {
        row["incident_id"]: row for row in fifo if row["type"] == "guardian_accepted"
    }
    second = {
        row["incident_id"]: row
        for row in coordinated
        if row["type"] == "guardian_accepted"
    }
    coordinated_by_slot = defaultdict(list)
    for incident_id, event in second.items():
        coordinated_by_slot[event["guardian_id"], event["time_s"]].append(incident_id)
    for fifo_id, fifo_event in first.items():
        guardian = fifo_event["guardian_id"]
        cutoff = fifo_event["time_s"]
        for coordinated_id in coordinated_by_slot[guardian, cutoff]:
            if (
                fifo_id == coordinated_id
                or max(reports[fifo_id]["time_s"], reports[coordinated_id]["time_s"])
                > cutoff
            ):
                continue
            fifo_other = first.get(coordinated_id)
            coordinated_other = second.get(fifo_id)
            if (fifo_other and fifo_other["time_s"] <= cutoff) or (
                coordinated_other and coordinated_other["time_s"] <= cutoff
            ):
                continue
            return {
                "time_s": cutoff,
                "guardian_id": guardian,
                "reports": [
                    {
                        "incident_id": key,
                        "reported_at_s": reports[key]["time_s"],
                        "zone": reports[key].get("zone", "unassigned"),
                        "severity_tier": severity_tier(reports[key].get("subtype")),
                        "fifo_accept_s": first[key]["time_s"] if key in first else None,
                        "coordinated_accept_s": second[key]["time_s"]
                        if key in second
                        else None,
                    }
                    for key in (fifo_id, coordinated_id)
                ],
                "fifo_selected": fifo_id,
                "coordinated_selected": coordinated_id,
            }
    return None


def run_pair(
    config: Document,
    seed: int,
    code_version: str,
    policy: SeverityWaitPolicy,
    output: Path,
) -> Document:
    """Write two shared run bundles and their #144 comparison for one seed."""
    scenario, baseline = generate_scenario(config, seed=seed, code_version=code_version)
    coordinated = baseline | {
        "run_id": f"{scenario['scenario_id']}-severity-wait",
        "policy": {
            "id": COORDINATED,
            "settings": {"seconds_per_tier": policy.seconds_per_tier},
        },
    }
    first = run_scenario(scenario, baseline)
    second = run_scenario(scenario, coordinated, policy=policy)
    output.mkdir(parents=True)
    for manifest, records in ((baseline, first), (coordinated, second)):
        directory = output / manifest["policy"]["id"]
        directory.mkdir()
        _write_json(directory / CONFIG_FILE, config)
        _write_json(directory / SCENARIO_FILE, scenario)
        _write_json(directory / MANIFEST_FILE, manifest)
        (directory / EVENT_FILE).write_bytes(
            serialize_events(records, scenario, manifest)
        )
    report = compare_runs(
        _comparison_input(output / BASELINE / MANIFEST_FILE, scenario),
        _comparison_input(output / COORDINATED / MANIFEST_FILE, scenario),
    )
    report["capacity_conflict"] = capacity_conflict(scenario, first, second)
    _write_json(output / "comparison.json", report)
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--preset", choices=PRESETS, default="surge")
    source.add_argument("--config", type=Path, help="Use a saved #141 generation.json")
    parser.add_argument(
        "--seed", type=int, action="append", help="Repeat to choose multiple seeds"
    )
    parser.add_argument("--seconds-per-tier", type=float, default=60)
    parser.add_argument("--code-version", required=True)
    parser.add_argument(
        "--output", type=Path, required=True, help="New comparison directory"
    )
    args = parser.parse_args()
    try:
        seeds = args.seed or DEFAULT_SEEDS
        if any(seed < 0 for seed in seeds) or len(set(seeds)) != len(seeds):
            raise ContractError("Seeds must be distinct non-negative integers")
        policy = SeverityWaitPolicy(args.seconds_per_tier)
        config = (
            read_json(args.config) if args.config is not None else preset(args.preset)
        )
        validate_config(config)
        if find_spec("simulation.runner") is None:
            raise ContractError(
                "Running comparisons requires the response engine from PR #159"
            )
        args.output.mkdir(parents=True)
        for seed in seeds:
            run_pair(
                config, seed, args.code_version, policy, args.output / f"seed-{seed}"
            )
    except (OSError, ContractError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
