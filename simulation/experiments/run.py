"""Execute a generated FIFO run and validate the resulting shared bundle."""

import argparse
from pathlib import Path

from ..contracts.common import ContractError, read_json
from ..contracts.events import read_run, serialize_events
from ..contracts.manifest import validate_manifest
from ..integration.engine import run_scenario


def complete_run(manifest_path: Path) -> int:
    manifest = validate_manifest(read_json(manifest_path))
    directory = manifest_path.parent.resolve()
    scenario_path = directory / manifest["scenario_path"]
    event_path = directory / manifest["outputs"]["events"]
    if not event_path.resolve().is_relative_to(directory):
        raise ContractError("The event output must stay inside the run directory")

    scenario = read_json(scenario_path)
    events = run_scenario(scenario, manifest)
    encoded = serialize_events(events, scenario, manifest)
    event_path.parent.mkdir(parents=True, exist_ok=True)
    with event_path.open("xb") as stream:
        stream.write(encoded)
    _, _, validated = read_run(manifest_path)
    return len(validated)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path, help="Manifest generated for fifo-nearest")
    args = parser.parse_args()
    try:
        count = complete_run(args.manifest)
    except FileExistsError:
        parser.error("The event output already exists. Generate a new run directory.")
    except (ContractError, OSError) as error:
        parser.error(str(error))
    print(f"Wrote and validated {count} synthetic events for {args.manifest}")


if __name__ == "__main__":
    main()
