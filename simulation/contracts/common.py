"""Shared JSON and field validation for the versioned simulation documents."""

import json
import math
import re
from pathlib import Path
from typing import Any

Document = dict[str, Any]
ID_PATTERN = r"^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$"
SUBTYPE_PATTERN = r"^[a-z0-9_]+(\.[a-z0-9_]+)?$"
TIME_UNIT = "seconds"


class ContractError(ValueError):
    """An input does not satisfy the simulation contract."""


def fields(value, path, required, optional=()) -> Document:
    if not isinstance(value, dict) or any(not isinstance(key, str) for key in value):
        raise ContractError(f"{path} must be an object with string keys")
    missing = set(required) - value.keys()
    if missing:
        raise ContractError(f"{path} is missing {', '.join(sorted(missing))}")
    unexpected = value.keys() - set(required) - set(optional)
    if unexpected:
        raise ContractError(
            f"{path} has unknown fields {', '.join(sorted(unexpected))}"
        )
    return value


def items(value, path) -> list:
    if not isinstance(value, list):
        raise ContractError(f"{path} must be an array")
    return value


def identifier(value, path) -> str:
    if not isinstance(value, str) or not re.fullmatch(ID_PATTERN, value):
        raise ContractError(f"{path} must be a stable identifier")
    return value


def text(value, path) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ContractError(f"{path} must be non-empty text")
    return value


def boolean(value, path) -> bool:
    if type(value) is not bool:
        raise ContractError(f"{path} must be a boolean")
    return value


def integer(value, path, *, minimum=0, maximum=None) -> int:
    if (
        type(value) is not int
        or value < minimum
        or (maximum is not None and value > maximum)
    ):
        raise ContractError(f"{path} must be an integer in the allowed range")
    return value


def number(value, path, *, minimum=0, maximum=None) -> int | float:
    try:
        finite = type(value) in (int, float) and math.isfinite(value)
    except OverflowError:
        finite = False
    if not finite or value < minimum or (maximum is not None and value > maximum):
        raise ContractError(f"{path} must be a finite number in the allowed range")
    return value


def version(value, supported, path) -> None:
    if type(value) is not int or value != supported:
        raise ContractError(f"Unsupported {path} {value!r}. Expected {supported}.")


def unique(value, seen: set, path) -> None:
    if value in seen:
        raise ContractError(f"{path} has duplicate value {value!r}")
    seen.add(value)


def reference(value, valid, path) -> None:
    identifier(value, path)
    if value not in valid:
        raise ContractError(f"{path} references unknown ID {value!r}")


def canonical_json(value) -> str:
    return json.dumps(
        value,
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
        allow_nan=False,
    )


def _unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ContractError(f"Duplicate JSON field {key!r}")
        result[key] = value
    return result


def _invalid_constant(value):
    raise ContractError(f"Invalid JSON number {value!r}")


def parse_json(data: str, path: str) -> Any:
    try:
        return json.loads(
            data, object_pairs_hook=_unique_object, parse_constant=_invalid_constant
        )
    except ValueError as error:
        raise ContractError(f"{path}: {error}") from error


def read_json(path: Path) -> Any:
    return parse_json(path.read_text(encoding="utf-8"), str(path))
