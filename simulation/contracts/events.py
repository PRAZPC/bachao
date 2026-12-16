"""Event v1 validation across records and deterministic JSON Lines output."""

from collections import Counter
from collections.abc import Iterable
from pathlib import Path

from .common import (
    ID_PATTERN,
    SUBTYPE_PATTERN,
    ContractError,
    Document,
    canonical_json,
    fields,
    identifier,
    integer,
    number,
    parse_json,
    read_json,
    reference,
    version,
)
from .manifest import EVENT_VERSION, validate_manifest
from .scenario import (
    CATEGORIES,
    REPORT_OPTIONAL,
    REPORT_REQUIRED,
    report_payload,
    validate_report_fields,
    validate_scenario,
)

_PREDECESSORS = {
    "report_created": {None},
    "responder_recommended": {"report_created", "guardian_declined"},
    "guardian_accepted": {"responder_recommended"},
    "guardian_declined": {"responder_recommended"},
    "no_eligible_guardian": {"report_created", "guardian_declined"},
    "guardian_arrived": {"guardian_accepted"},
    "incident_resolved": {"guardian_arrived"},
    "responder_released": {"incident_resolved"},
    "pending_at_horizon": {"report_created", "guardian_declined"},
    "unfinished_at_horizon": {"guardian_accepted", "guardian_arrived"},
}
_HORIZON = {"pending_at_horizon", "unfinished_at_horizon"}
_GUARDIAN_EVENTS = frozenset(_PREDECESSORS) - {
    "report_created",
    "no_eligible_guardian",
    "pending_at_horizon",
}
_FINISHED = _HORIZON | {"responder_released"}
_ENVELOPE = (
    "schema_version",
    "run_id",
    "event_id",
    "sequence",
    "time_s",
    "type",
    "incident_id",
    "payload",
)
_STAGES = {"guardian_accepted": "travelling", "guardian_arrived": "servicing"}


def make_event(
    run_id: str,
    sequence: int,
    time_s: float,
    kind: str,
    incident_id: str,
    payload: Document,
    *,
    guardian_id: str | None = None,
    organization_id: str | None = None,
) -> Document:
    event = {
        "schema_version": EVENT_VERSION,
        "run_id": run_id,
        "event_id": f"{run_id}:{sequence}",
        "sequence": sequence,
        "time_s": time_s,
        "type": kind,
        "incident_id": incident_id,
        "payload": payload,
    }
    if guardian_id is not None:
        event["guardian_id"] = guardian_id
    if organization_id is not None:
        event["organization_id"] = organization_id
    return validate_event(event)


def validate_event(value, path="event") -> Document:
    event = fields(value, path, _ENVELOPE, ("guardian_id", "organization_id"))
    kind = event["type"]
    if not isinstance(kind, str) or kind not in _PREDECESSORS:
        raise ContractError(f"{path}.type is unsupported: {kind!r}")
    version(event["schema_version"], EVENT_VERSION, f"{path} schema version")
    run_id = identifier(event["run_id"], f"{path}.run_id")
    sequence = integer(event["sequence"], f"{path}.sequence", minimum=1)
    if event["event_id"] != f"{run_id}:{sequence}":
        raise ContractError(f"{path}.event_id must match the run ID and sequence")
    number(event["time_s"], f"{path}.time_s")
    identifier(event["incident_id"], f"{path}.incident_id")

    if kind in _GUARDIAN_EVENTS:
        if "guardian_id" not in event:
            raise ContractError(f"{path} is missing guardian_id")
        identifier(event["guardian_id"], f"{path}.guardian_id")
        if "organization_id" in event:
            identifier(event["organization_id"], f"{path}.organization_id")
    elif "guardian_id" in event or "organization_id" in event:
        raise ContractError(f"{path} must omit responder identifiers")

    payload = event["payload"]
    here = f"{path}.payload"
    if kind == "report_created":
        fields(payload, here, REPORT_REQUIRED, REPORT_OPTIONAL)
        validate_report_fields(payload, here)
    elif kind == "responder_recommended":
        fields(payload, here, ("distance_m",))
        number(payload["distance_m"], f"{here}.distance_m")
    elif kind == "unfinished_at_horizon":
        fields(payload, here, ("stage",))
        if payload["stage"] not in tuple(_STAGES.values()):
            raise ContractError(f"{here}.stage must be travelling or servicing")
    else:
        fields(payload, here, ())
    return event


class _Stream:
    def __init__(self, scenario: Document, manifest: Document):
        self.run_id = manifest["run_id"]
        self.horizon = manifest["horizon_s"]
        self.reports = {
            row["id"]: row
            for row in scenario["reports"]
            if row["time_s"] <= self.horizon
        }
        self.guardians = {row["id"]: row for row in scenario["guardians"]}
        self.organizations = {row["id"]: row for row in scenario["organizations"]}
        self.on_duty = {key: row["available"] for key, row in self.guardians.items()}
        self.changes = iter(scenario.get("availability_changes", ()))
        self.next_change = next(self.changes, None)
        self.states: dict[str, str] = {}
        self.assignments: dict[str, tuple[str, str | None]] = {}
        self.busy: set[str] = set()
        self.org_load: Counter[str] = Counter()
        self.time = 0
        self.summarizing = False

    def record(self, event: Document, sequence: int) -> None:
        path = f"events[{sequence - 1}]"
        if event["run_id"] != self.run_id or event["sequence"] != sequence:
            raise ContractError(f"{path} must match the run ID and contiguous sequence")
        time = event["time_s"]
        if not self.time <= time <= self.horizon:
            raise ContractError(
                f"{path}.time_s must be chronological and at or before the horizon"
            )
        self.time = time
        while self.next_change is not None and self.next_change["time_s"] <= time:
            self.on_duty[self.next_change["guardian_id"]] = self.next_change[
                "available"
            ]
            self.next_change = next(self.changes, None)

        kind = event["type"]
        if kind in _HORIZON:
            if time != self.horizon:
                raise ContractError(f"{path} must be at the horizon")
            self.summarizing = True
        elif self.summarizing:
            raise ContractError(f"{path} cannot follow horizon summaries")

        incident_id = event["incident_id"]
        reference(incident_id, self.reports, f"{path}.incident_id")
        report = self.reports[incident_id]
        previous = self.states.get(incident_id)
        if previous not in _PREDECESSORS[kind]:
            raise ContractError(
                f"{path} has invalid transition from {previous!r} to {kind!r}"
            )

        if kind == "report_created":
            if time != report["time_s"] or event["payload"] != report_payload(report):
                raise ContractError(f"{path} does not match the scenario report")
        elif kind in _GUARDIAN_EVENTS:
            guardian_id = event["guardian_id"]
            org_id = event.get("organization_id")
            reference(guardian_id, self.guardians, f"{path}.guardian_id")
            if org_id is not None:
                reference(org_id, self.organizations, f"{path}.organization_id")
            if kind == "responder_recommended":
                self._reserve(report, guardian_id, org_id, path)
            elif self.assignments[incident_id] != (guardian_id, org_id):
                raise ContractError(f"{path} does not match the reserved responder")
            elif kind in ("guardian_declined", "responder_released"):
                del self.assignments[incident_id]
                self.busy.remove(guardian_id)
                if org_id is not None:
                    self.org_load[org_id] -= 1
            elif (
                kind == "unfinished_at_horizon"
                and event["payload"]["stage"] != _STAGES[previous]
            ):
                raise ContractError(
                    f"{path}.payload.stage does not match the unfinished response"
                )

        if kind != "no_eligible_guardian":
            self.states[incident_id] = kind

    def _reserve(
        self, report: Document, guardian_id: str, org_id: str | None, path: str
    ) -> None:
        guardian = self.guardians[guardian_id]
        category = report["category"]
        if (
            not self.on_duty[guardian_id]
            or guardian_id in self.busy
            or category not in guardian["categories"]
            or guardian.get("citizen_id") == report["reporter_id"]
        ):
            raise ContractError(f"{path} recommends an ineligible guardian")
        memberships = guardian.get("memberships", ())
        if org_id is None:
            if memberships:
                raise ContractError(
                    f"{path} must name an eligible membership organization"
                )
        else:
            organization = self.organizations[org_id]
            if (
                category not in organization["categories"]
                or self.org_load[org_id] >= organization["capacity"]
                or not any(
                    member["organization_id"] == org_id
                    and member["active"]
                    and member["can_respond"]
                    for member in memberships
                )
            ):
                raise ContractError(f"{path} recommends an ineligible organization")
            self.org_load[org_id] += 1
        self.assignments[report["id"]] = guardian_id, org_id
        self.busy.add(guardian_id)

    def finish(self) -> None:
        if self.states.keys() != self.reports.keys():
            raise ContractError("Event stream is missing a report due by the horizon")
        for incident_id, state in self.states.items():
            if state not in _FINISHED:
                raise ContractError(
                    f"Event stream is missing resolution, release or horizon accounting for {incident_id!r}"
                )


def validate_events(
    records: Iterable[Document], scenario: Document, manifest: Document
) -> list[Document]:
    scenario = validate_scenario(scenario)
    manifest = validate_manifest(manifest, scenario)
    stream = _Stream(scenario, manifest)
    validated = []
    for sequence, value in enumerate(records, 1):
        event = validate_event(value, f"events[{sequence - 1}]")
        stream.record(event, sequence)
        validated.append(event)
    stream.finish()
    return validated


def serialize_events(
    records: Iterable[Document], scenario: Document, manifest: Document
) -> bytes:
    events = validate_events(records, scenario, manifest)
    return "".join(canonical_json(event) + "\n" for event in events).encode("utf-8")


def read_run(manifest_path: Path) -> tuple[Document, Document, list[Document]]:
    manifest = validate_manifest(read_json(manifest_path))
    scenario = validate_scenario(
        read_json(manifest_path.parent / manifest["scenario_path"])
    )
    event_path = manifest_path.parent / manifest["outputs"]["events"]
    with event_path.open(encoding="utf-8") as stream:
        events = validate_events(
            (
                parse_json(line, f"{event_path}:{index}")
                for index, line in enumerate(stream, 1)
            ),
            scenario,
            manifest,
        )
    return scenario, manifest, events


def event_json_schema() -> Document:
    """Build the published JSON Schema for one record. Stream checks are separate."""
    id_ref = {"$ref": "#/$defs/id"}
    report_data = {
        "reporter_id": id_ref,
        "location": {
            "type": "object",
            "properties": {
                "latitude": {"type": "number", "minimum": -90, "maximum": 90},
                "longitude": {"type": "number", "minimum": -180, "maximum": 180},
            },
            "required": ["latitude", "longitude"],
            "additionalProperties": False,
        },
        "category": {"enum": list(CATEGORIES)},
        "subtype": {"type": "string", "pattern": SUBTYPE_PATTERN, "maxLength": 40},
        "description": {"type": "string", "maxLength": 500},
        "location_accuracy_m": {"type": "number", "minimum": 0, "maximum": 100_000},
        "location_age_s": {"type": "integer", "minimum": 0, "maximum": 2_592_000},
        "zone": id_ref,
    }
    schema = {
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "title": "Bachao simulation event v1",
        "type": "object",
        "$defs": {"id": {"type": "string", "pattern": ID_PATTERN}},
        "required": list(_ENVELOPE),
        "additionalProperties": False,
        "properties": {
            "schema_version": {"const": EVENT_VERSION},
            "run_id": id_ref,
            "event_id": {
                "type": "string",
                "pattern": ID_PATTERN[:-1] + r":[1-9][0-9]*$",
            },
            "sequence": {"type": "integer", "minimum": 1},
            "time_s": {"type": "number", "minimum": 0},
            "type": {"enum": list(_PREDECESSORS)},
            "incident_id": id_ref,
            "guardian_id": id_ref,
            "organization_id": id_ref,
            "payload": {"type": "object"},
        },
        "allOf": [],
    }
    variants = (
        (["report_created"], report_data, REPORT_REQUIRED, False),
        (
            ["responder_recommended"],
            {"distance_m": {"type": "number", "minimum": 0}},
            ("distance_m",),
            True,
        ),
        (
            ["unfinished_at_horizon"],
            {"stage": {"enum": list(_STAGES.values())}},
            ("stage",),
            True,
        ),
        (["no_eligible_guardian", "pending_at_horizon"], {}, (), False),
        (
            [
                "guardian_accepted",
                "guardian_declined",
                "guardian_arrived",
                "incident_resolved",
                "responder_released",
            ],
            {},
            (),
            True,
        ),
    )
    for kinds, properties, required, uses_guardian in variants:
        constraints = {
            "properties": {
                "payload": {
                    "properties": properties,
                    "required": list(required),
                    "additionalProperties": False,
                }
            }
        }
        if uses_guardian:
            constraints["required"] = ["guardian_id"]
        else:
            constraints["properties"].update(guardian_id=False, organization_id=False)
        schema["allOf"].append(
            {"if": {"properties": {"type": {"enum": kinds}}}, "then": constraints}
        )
    return schema
