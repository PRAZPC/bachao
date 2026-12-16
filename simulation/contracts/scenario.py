"""Scenario v1 validation, independent of the simulator and backend."""

import re

from .common import (
    SUBTYPE_PATTERN,
    TIME_UNIT,
    ContractError,
    Document,
    boolean,
    fields,
    identifier,
    integer,
    items,
    number,
    reference,
    text,
    unique,
    version,
)

SCENARIO_VERSION = 1
# The optional backend compatibility suite checks these against IncidentType.
CATEGORIES = ("Medical", "Police", "Fire", "General", "Natural Disaster", "Accident")
REPORT_REQUIRED = ("reporter_id", "location", "category")
REPORT_OPTIONAL = (
    "subtype",
    "description",
    "location_accuracy_m",
    "location_age_s",
    "zone",
)


def validate_location(value, path) -> None:
    location = fields(value, path, ("latitude", "longitude"))
    number(location["latitude"], f"{path}.latitude", minimum=-90, maximum=90)
    number(location["longitude"], f"{path}.longitude", minimum=-180, maximum=180)


def _category(value, path) -> None:
    if value not in CATEGORIES:
        raise ContractError(f"{path} has unsupported category {value!r}")


def _categories(value, path) -> None:
    seen = set()
    for category in items(value, path):
        _category(category, path)
        unique(category, seen, path)


def validate_report_fields(report: Document, path: str) -> None:
    identifier(report["reporter_id"], f"{path}.reporter_id")
    validate_location(report["location"], f"{path}.location")
    _category(report["category"], f"{path}.category")
    if "subtype" in report:
        subtype = text(report["subtype"], f"{path}.subtype")
        if len(subtype) > 40 or not re.fullmatch(SUBTYPE_PATTERN, subtype):
            raise ContractError(f"{path}.subtype must be a subtype key")
    if "description" in report:
        description = report["description"]
        if not isinstance(description, str) or len(description) > 500:
            raise ContractError(
                f"{path}.description must be text of at most 500 characters"
            )
    if "location_accuracy_m" in report:
        number(
            report["location_accuracy_m"],
            f"{path}.location_accuracy_m",
            maximum=100_000,
        )
    if "location_age_s" in report:
        integer(report["location_age_s"], f"{path}.location_age_s", maximum=2_592_000)
    if "zone" in report:
        identifier(report["zone"], f"{path}.zone")


def report_payload(report: Document) -> Document:
    return {
        key: report[key]
        for key in (*REPORT_REQUIRED, *REPORT_OPTIONAL)
        if key in report
    }


def validate_timing(value, path) -> None:
    timing = fields(value, path, ("speed_m_per_s", "service_seconds"))
    if number(timing["speed_m_per_s"], f"{path}.speed_m_per_s") == 0:
        raise ContractError(f"{path}.speed_m_per_s must be positive")
    number(timing["service_seconds"], f"{path}.service_seconds")


def _records(value, path, required, optional=()):
    seen = set()
    for index, row in enumerate(items(value, path)):
        here = f"{path}[{index}]"
        fields(row, here, ("id", *required), optional)
        unique(identifier(row["id"], f"{here}.id"), seen, here)
        yield row, here


def validate_scenario(value) -> Document:
    scenario = fields(
        value,
        "scenario",
        (
            "schema_version",
            "scenario_id",
            "seed",
            "time_unit",
            "horizon_s",
            "timing",
            "citizens",
            "organizations",
            "guardians",
            "reports",
        ),
        ("availability_changes",),
    )
    version(scenario["schema_version"], SCENARIO_VERSION, "scenario schema version")
    identifier(scenario["scenario_id"], "scenario.scenario_id")
    integer(scenario["seed"], "scenario.seed")
    if scenario["time_unit"] != TIME_UNIT:
        raise ContractError("scenario.time_unit must be seconds")
    number(scenario["horizon_s"], "scenario.horizon_s")
    validate_timing(scenario["timing"], "scenario.timing")

    citizens = {row["id"] for row, _ in _records(scenario["citizens"], "citizens", ())}
    organizations = set()
    for row, path in _records(
        scenario["organizations"], "organizations", ("categories", "capacity")
    ):
        _categories(row["categories"], f"{path}.categories")
        integer(row["capacity"], f"{path}.capacity")
        organizations.add(row["id"])

    guardians = set()
    for row, path in _records(
        scenario["guardians"],
        "guardians",
        ("location", "categories", "available"),
        ("citizen_id", "memberships", "accept_probability"),
    ):
        guardians.add(row["id"])
        validate_location(row["location"], f"{path}.location")
        _categories(row["categories"], f"{path}.categories")
        boolean(row["available"], f"{path}.available")
        if "citizen_id" in row:
            reference(row["citizen_id"], citizens, f"{path}.citizen_id")
        if "accept_probability" in row:
            number(row["accept_probability"], f"{path}.accept_probability", maximum=1)
        seen = set()
        memberships = items(row.get("memberships", []), f"{path}.memberships")
        for index, membership in enumerate(memberships):
            here = f"{path}.memberships[{index}]"
            fields(membership, here, ("organization_id", "active", "can_respond"))
            reference(
                membership["organization_id"], organizations, f"{here}.organization_id"
            )
            unique(membership["organization_id"], seen, here)
            boolean(membership["active"], f"{here}.active")
            boolean(membership["can_respond"], f"{here}.can_respond")

    previous = 0
    for report, path in _records(
        scenario["reports"], "reports", ("time_s", *REPORT_REQUIRED), REPORT_OPTIONAL
    ):
        validate_report_fields(report, path)
        reference(report["reporter_id"], citizens, f"{path}.reporter_id")
        time = number(report["time_s"], f"{path}.time_s")
        if time < previous:
            raise ContractError(f"{path}.time_s must be chronological")
        previous = time

    previous = 0
    seen = set()
    for index, change in enumerate(
        items(scenario.get("availability_changes", []), "availability_changes")
    ):
        path = f"availability_changes[{index}]"
        fields(change, path, ("time_s", "guardian_id", "available"))
        reference(change["guardian_id"], guardians, f"{path}.guardian_id")
        boolean(change["available"], f"{path}.available")
        time = number(change["time_s"], f"{path}.time_s")
        if time < previous:
            raise ContractError(f"{path}.time_s must be chronological")
        unique((time, change["guardian_id"]), seen, path)
        previous = time
    return scenario
