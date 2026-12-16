"""Run manifest validation and safe fixture-relative references."""

from pathlib import PurePosixPath

from .common import (
    TIME_UNIT,
    ContractError,
    Document,
    canonical_json,
    fields,
    identifier,
    integer,
    number,
    parse_json,
    text,
    version,
)
from .scenario import SCENARIO_VERSION, validate_timing

MANIFEST_VERSION = 1
EVENT_VERSION = 1


def _relative_path(value, path) -> str:
    value = text(value, path)
    parts = value.split("/")
    if any(part in ("", ".", "..") for part in parts) or any(
        c in value for c in "\\:\0"
    ):
        raise ContractError(f"{path} must be a relative POSIX file path")
    return str(PurePosixPath(value))


def validate_manifest(value, scenario: Document | None = None) -> Document:
    manifest = fields(
        value,
        "manifest",
        (
            "schema_version",
            "run_id",
            "scenario_id",
            "scenario_schema_version",
            "event_schema_version",
            "scenario_path",
            "seed",
            "time_unit",
            "horizon_s",
            "policy",
            "timing",
            "code_version",
            "provenance",
            "outputs",
        ),
    )
    version(manifest["schema_version"], MANIFEST_VERSION, "manifest schema version")
    version(
        manifest["scenario_schema_version"],
        SCENARIO_VERSION,
        "manifest scenario schema version",
    )
    version(
        manifest["event_schema_version"], EVENT_VERSION, "manifest event schema version"
    )
    identifier(manifest["run_id"], "manifest.run_id")
    identifier(manifest["scenario_id"], "manifest.scenario_id")
    integer(manifest["seed"], "manifest.seed")
    if manifest["time_unit"] != TIME_UNIT:
        raise ContractError("manifest.time_unit must be seconds")
    number(manifest["horizon_s"], "manifest.horizon_s")
    validate_timing(manifest["timing"], "manifest.timing")
    text(manifest["code_version"], "manifest.code_version")

    policy = fields(manifest["policy"], "manifest.policy", ("id", "settings"))
    identifier(policy["id"], "manifest.policy.id")
    settings = policy["settings"]
    if not isinstance(settings, dict):
        raise ContractError("manifest.policy.settings must be a JSON object")
    try:
        encoded = canonical_json(settings)
    except (TypeError, ValueError) as error:
        raise ContractError(
            "manifest.policy.settings must contain JSON values"
        ) from error
    if parse_json(encoded, "manifest.policy.settings") != settings:
        raise ContractError("manifest.policy.settings must contain JSON values")

    provenance = fields(
        manifest["provenance"], "manifest.provenance", ("synthetic", "description")
    )
    if provenance["synthetic"] is not True:
        raise ContractError("manifest.provenance.synthetic must be true")
    text(provenance["description"], "manifest.provenance.description")
    scenario_path = _relative_path(manifest["scenario_path"], "manifest.scenario_path")
    outputs = fields(manifest["outputs"], "manifest.outputs", ("events",))
    if _relative_path(outputs["events"], "manifest.outputs.events") == scenario_path:
        raise ContractError("manifest events and scenario paths must differ")

    if scenario is not None:
        for key in ("scenario_id", "seed", "horizon_s", "time_unit", "timing"):
            if manifest[key] != scenario[key]:
                raise ContractError(f"manifest.{key} does not match scenario")
    return manifest
