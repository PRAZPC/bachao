"""Connect the shared contract to the in-memory runner from issue #142."""

from ..contracts.common import ContractError, Document
from ..contracts.events import make_event, validate_events
from ..contracts.manifest import validate_manifest
from ..contracts.scenario import report_payload, validate_scenario

_OBSERVATIONS = {
    "REPORTED": "report_created",
    "RECOMMENDED": "responder_recommended",
    "ACCEPTED": "guardian_accepted",
    "DECLINED": "guardian_declined",
    "NO_ELIGIBLE_GUARDIAN": "no_eligible_guardian",
    "ARRIVED": "guardian_arrived",
    "RESOLVED": "incident_resolved",
    "RELEASED": "responder_released",
    "PENDING_AT_HORIZON": "pending_at_horizon",
    "UNFINISHED_AT_HORIZON": "unfinished_at_horizon",
}


def run_scenario(
    scenario: Document, manifest: Document, *, policy=None
) -> list[Document]:
    """Translate shared inputs, run the engine, and return validated event records."""
    scenario = validate_scenario(scenario)
    manifest = validate_manifest(manifest, scenario)
    if policy is None and manifest["policy"] != {"id": "fifo-nearest", "settings": {}}:
        raise ContractError(
            "Supply a policy corresponding to the manifest policy and settings"
        )

    # This branch can validate and consume contracts before #142 is installed.
    from ..agents import Citizen, Guardian, Location, Membership, Organization
    from ..runner import AvailabilityChange, ResponseTiming, run_simulation

    citizens = {row["id"]: Citizen(row["id"]) for row in scenario["citizens"]}
    arrivals = {row["id"]: row for row in scenario["reports"]}
    reports = [
        citizens[row["reporter_id"]].report(
            row["id"],
            row["time_s"],
            Location(**row["location"]),
            row["category"],
            subtype=row.get("subtype"),
            description=row.get("description"),
            location_accuracy_m=row.get("location_accuracy_m"),
            location_age_s=row.get("location_age_s"),
        )
        for row in arrivals.values()
    ]
    guardians = [
        Guardian(
            row["id"],
            Location(**row["location"]),
            frozenset(row["categories"]),
            memberships=tuple(
                Membership(**membership) for membership in row.get("memberships", ())
            ),
            available=row["available"],
            accept_probability=row.get("accept_probability", 1),
            citizen_id=row.get("citizen_id"),
        )
        for row in scenario["guardians"]
    ]
    organizations = [
        Organization(row["id"], frozenset(row["categories"]), row["capacity"])
        for row in scenario["organizations"]
    ]
    changes = [
        AvailabilityChange(row["time_s"], row["guardian_id"], row["available"])
        for row in scenario.get("availability_changes", ())
    ]
    records = []

    def record(observation, time, report, candidate, stage):
        kind = _OBSERVATIONS[observation.name]
        payload = {}
        if kind == "report_created":
            payload = report_payload(arrivals[report.incident_id])
        elif kind == "responder_recommended":
            payload = {"distance_m": round(candidate.distance_m, 3)}
        elif kind == "unfinished_at_horizon":
            payload = {"stage": stage.name.lower()}
        records.append(
            make_event(
                manifest["run_id"],
                len(records) + 1,
                time,
                kind,
                report.incident_id,
                payload,
                guardian_id=candidate.guardian_id if candidate else None,
                organization_id=candidate.organization_id if candidate else None,
            )
        )

    run_simulation(
        reports,
        guardians,
        horizon=manifest["horizon_s"],
        organizations=organizations,
        availability_changes=changes,
        timing=ResponseTiming(**manifest["timing"]),
        seed=manifest["seed"],
        policy=policy,
        event_sink=record,
    )
    return validate_events(records, scenario, manifest)
