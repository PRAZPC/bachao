"""Generate synthetic inputs for the shared response simulation contract."""

import argparse
from hashlib import sha256
from pathlib import Path
from random import Random

from ..contracts.common import (
    TIME_UNIT,
    ContractError,
    Document,
    canonical_json,
    fields,
    identifier,
    integer,
    items,
    number,
    read_json,
    reference,
    unique,
)
from ..contracts.manifest import EVENT_VERSION, MANIFEST_VERSION, validate_manifest
from ..contracts.scenario import (
    CATEGORIES,
    SCENARIO_VERSION,
    validate_location,
    validate_scenario,
    validate_timing,
)

# Sample kinds only. Backend compatibility tests check these against the live taxonomy.
SUBTYPES = {
    "Medical": ("medical.cardiac_arrest", "medical.chest_pain"),
    "Police": ("police.theft", "police.vehicle_theft"),
    "Fire": ("fire.building_fire", "fire.smoke_detector"),
    "General": ("guardian.stranded", "guardian.power_outage"),
    "Natural Disaster": ("disaster.flood", "disaster.landslide"),
    "Accident": ("medical.accident", "medical.head_trauma"),
}
GENERATOR_VERSION = 1
PRESETS = ("normal", "surge", "shortage")
CONFIG_FILE = "generation.json"
SCENARIO_FILE = "scenario.json"
MANIFEST_FILE = "manifest.json"
EVENT_FILE = "events.jsonl"


def preset(name: str) -> Document:
    """Return an editable configuration with fictional geography and rates."""
    if name not in PRESETS:
        raise ContractError(f"Unknown scenario preset {name!r}")
    config = {
        "name": name,
        "horizon_s": 3600,
        "timing": {"speed_m_per_s": 10, "service_seconds": 300},
        "citizens_per_zone": 12,
        "guardians_per_zone": 3,
        "arrival_rate_per_hour": 18,
        "category_weights": dict(zip(CATEGORIES, (5, 2, 2, 2, 1, 3), strict=True)),
        "zones": [
            {
                "id": "west",
                "latitude": 0.0,
                "longitude": -0.015,
                "spread_deg": 0.008,
                "weight": 1,
            },
            {
                "id": "east",
                "latitude": 0.0,
                "longitude": 0.015,
                "spread_deg": 0.008,
                "weight": 2,
            },
        ],
    }
    if name == "surge":
        config["surge"] = {
            "zone": "east",
            "start_s": 900,
            "end_s": 1800,
            "extra_rate_per_hour": 60,
        }
    if name == "shortage":
        config["off_duty_windows"] = [
            {"zone": "east", "start_s": 900, "end_s": 2700, "guardian_count": 2}
        ]
    return config


def _window(row: Document, horizon: float, path: str) -> None:
    start = number(row["start_s"], f"{path}.start_s")
    end = number(row["end_s"], f"{path}.end_s", maximum=horizon)
    if start >= end:
        raise ContractError(f"{path} requires start_s < end_s")


def validate_config(config: Document) -> None:
    fields(
        config,
        "generation config",
        (
            "name",
            "horizon_s",
            "timing",
            "citizens_per_zone",
            "guardians_per_zone",
            "arrival_rate_per_hour",
            "category_weights",
            "zones",
        ),
        ("surge", "off_duty_windows"),
    )
    identifier(config["name"], "name")
    horizon = number(config["horizon_s"], "horizon_s")
    validate_timing(config["timing"], "timing")
    integer(config["citizens_per_zone"], "citizens_per_zone", minimum=1)
    guardians = integer(config["guardians_per_zone"], "guardians_per_zone")
    number(config["arrival_rate_per_hour"], "arrival_rate_per_hour")
    weights = fields(config["category_weights"], "category_weights", (), CATEGORIES)
    category_total = sum(
        integer(value, f"category_weights.{key}") for key, value in weights.items()
    )
    if not number(category_total, "total category weight"):
        raise ContractError("category_weights needs a positive weight")

    zones = set()
    zone_weight = 0
    for zone in items(config["zones"], "zones"):
        fields(zone, "zone", ("id", "latitude", "longitude", "spread_deg", "weight"))
        zone_id = identifier(zone["id"], "zone.id")
        unique(zone_id, zones, "zones")
        for axis, limit in (("latitude", 90), ("longitude", 180)):
            number(zone[axis], f"zone.{axis}", minimum=-limit, maximum=limit)
        spread = number(zone["spread_deg"], "zone.spread_deg")
        for sign in (-1, 1):
            validate_location(
                {
                    axis: zone[axis] + sign * spread
                    for axis in ("latitude", "longitude")
                },
                "zone bounds",
            )
        zone_weight += integer(zone["weight"], "zone.weight")
    if not number(zone_weight, "total zone weight"):
        raise ContractError("zones need a positive weight")

    if "surge" in config:
        surge = fields(
            config["surge"],
            "surge",
            ("zone", "start_s", "end_s", "extra_rate_per_hour"),
        )
        reference(surge["zone"], zones, "surge.zone")
        _window(surge, horizon, "surge")
        number(surge["extra_rate_per_hour"], "surge.extra_rate_per_hour")
    for row in items(config.get("off_duty_windows", []), "off_duty_windows"):
        fields(row, "duty window", ("zone", "start_s", "end_s", "guardian_count"))
        reference(row["zone"], zones, "duty window.zone")
        _window(row, horizon, "duty window")
        integer(
            row["guardian_count"],
            "duty window.guardian_count",
            minimum=1,
            maximum=guardians,
        )


def _location(zone: Document, rng: Random) -> Document:
    spread = zone["spread_deg"]
    return {
        axis: round(zone[axis] + rng.uniform(-spread, spread), 6)
        for axis in ("latitude", "longitude")
    }


def _arrivals(rng: Random, start: float, end: float, rate: float):
    if rate == 0:
        return
    time = start
    while True:
        arrival = time + rng.expovariate(1) * 3600 / rate
        if arrival > end:
            return
        if arrival <= time:
            raise ContractError("Arrival interval is smaller than clock precision")
        yield arrival
        time = arrival


def _reports(rng, zones, zone_weights, category_weights, residents, times, label):
    for index, time in enumerate(times, 1):
        zone = rng.choices(zones, weights=zone_weights)[0]
        category = rng.choices(CATEGORIES, weights=category_weights)[0]
        yield {
            "id": f"report-{label}-{index:06}",
            "time_s": time,
            "reporter_id": rng.choice(residents[zone["id"]]),
            "category": category,
            "subtype": rng.choice(SUBTYPES[category]),
            "location": _location(zone, rng),
            "zone": zone["id"],
            "location_accuracy_m": rng.randint(8, 80),
            "location_age_s": rng.randint(0, 30),
        }


def _apply_duty_windows(windows, guardians_by_zone):
    # Sum overlapping absences. Adjacent windows leave the guardian off duty.
    boundaries = {}
    for row in windows:
        for guardian in guardians_by_zone[row["zone"]][: row["guardian_count"]]:
            times = boundaries.setdefault(guardian["id"], {})
            for time, delta in ((row["start_s"], 1), (row["end_s"], -1)):
                times[time] = times.get(time, 0) + delta

    changes = []
    for guardians in guardians_by_zone.values():
        for guardian in guardians:
            outstanding = 0
            for time, delta in sorted(boundaries.get(guardian["id"], {}).items()):
                available = outstanding == 0
                outstanding += delta
                if time == 0:
                    guardian["available"] = outstanding == 0
                elif available != (outstanding == 0):
                    changes.append(
                        {
                            "time_s": time,
                            "guardian_id": guardian["id"],
                            "available": outstanding == 0,
                        }
                    )
    return sorted(changes, key=lambda row: (row["time_s"], row["guardian_id"]))


def generate_scenario(
    config: Document, *, seed: int, code_version: str, run_id: str | None = None
) -> tuple[Document, Document]:
    """Return validated scenario and baseline run manifest for one configuration."""
    validate_config(config)
    integer(seed, "seed")
    identity = canonical_json([GENERATOR_VERSION, seed, config])
    digest = sha256(identity.encode()).hexdigest()[:24]
    scenario_id = f"generated-{digest}"
    horizon = config["horizon_s"]
    timing = dict(config["timing"])
    zones = sorted(config["zones"], key=lambda zone: zone["id"])
    roster_rng = Random(f"{seed}:roster")
    residents = {}
    by_zone = {}
    citizens, guardians, organizations = [], [], []
    for zone_index, zone in enumerate(zones, 1):
        zone_id = zone["id"]
        resident_ids = [
            f"citizen-{zone_index}-{index}"
            for index in range(1, config["citizens_per_zone"] + 1)
        ]
        residents[zone_id] = resident_ids
        by_zone[zone_id] = local_guardians = []
        citizens.extend({"id": value} for value in resident_ids)
        org_id = f"organization-{zone_index}"
        count = config["guardians_per_zone"]
        for index in range(count):
            actor_id = f"responder-{zone_index}-{index + 1}"
            citizens.append({"id": actor_id})
            skills = [
                CATEGORIES[(index * 2 + offset) % len(CATEGORIES)]
                for offset in range(2)
            ]
            local_guardians.append(
                {
                    "id": f"guardian-{zone_index}-{index + 1}",
                    "citizen_id": actor_id,
                    "location": _location(zone, roster_rng),
                    "categories": skills,
                    "memberships": [
                        {"organization_id": org_id, "active": True, "can_respond": True}
                    ],
                    "available": True,
                }
            )
        categories = {
            skill for guardian in local_guardians for skill in guardian["categories"]
        }
        organizations.append(
            {
                "id": org_id,
                "categories": [kind for kind in CATEGORIES if kind in categories],
                "capacity": count,
            }
        )
        guardians.extend(local_guardians)
    changes = _apply_duty_windows(config.get("off_duty_windows", []), by_zone)

    weights = [config["category_weights"].get(kind, 0) for kind in CATEGORIES]
    reports = list(
        _reports(
            Random(f"{seed}:base-reports"),
            zones,
            [zone["weight"] for zone in zones],
            weights,
            residents,
            _arrivals(
                Random(f"{seed}:base-times"),
                0,
                horizon,
                config["arrival_rate_per_hour"],
            ),
            "base",
        )
    )
    if surge := config.get("surge"):
        target = next(zone for zone in zones if zone["id"] == surge["zone"])
        reports.extend(
            _reports(
                Random(f"{seed}:surge-reports"),
                [target],
                [1],
                weights,
                residents,
                _arrivals(
                    Random(f"{seed}:surge-times"),
                    surge["start_s"],
                    surge["end_s"],
                    surge["extra_rate_per_hour"],
                ),
                "surge",
            )
        )

    scenario = {
        "schema_version": SCENARIO_VERSION,
        "scenario_id": scenario_id,
        "seed": seed,
        "time_unit": TIME_UNIT,
        "horizon_s": horizon,
        "timing": timing,
        "citizens": citizens,
        "guardians": guardians,
        "organizations": organizations,
        "reports": sorted(reports, key=lambda row: (row["time_s"], row["id"])),
        "availability_changes": changes,
    }
    manifest = {
        "schema_version": MANIFEST_VERSION,
        "run_id": run_id if run_id is not None else f"{scenario_id}-fifo",
        "scenario_id": scenario_id,
        "scenario_schema_version": SCENARIO_VERSION,
        "event_schema_version": EVENT_VERSION,
        "scenario_path": SCENARIO_FILE,
        "seed": seed,
        "time_unit": TIME_UNIT,
        "horizon_s": horizon,
        "timing": dict(timing),
        "policy": {"id": "fifo-nearest", "settings": {}},
        "code_version": code_version,
        "provenance": {
            "synthetic": True,
            "description": f"Rule-based generator v{GENERATOR_VERSION}, {config['name']}; configuration in {CONFIG_FILE}.",
        },
        "outputs": {"events": EVENT_FILE},
    }
    return validate_scenario(scenario), validate_manifest(manifest, scenario)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--preset", choices=PRESETS, default="normal")
    source.add_argument(
        "--config", type=Path, help="Path to a saved generation.json configuration"
    )
    parser.add_argument("--seed", type=int, required=True)
    parser.add_argument(
        "--code-version", required=True, help="Code revision for the run manifest"
    )
    parser.add_argument("--run-id", help="Override the generated baseline run ID")
    parser.add_argument("--output", type=Path, required=True, help="New run directory")
    args = parser.parse_args()
    try:
        config = (
            read_json(args.config) if args.config is not None else preset(args.preset)
        )
        scenario, manifest = generate_scenario(
            config, seed=args.seed, code_version=args.code_version, run_id=args.run_id
        )
        args.output.mkdir(parents=True)
        for filename, document in (
            (CONFIG_FILE, config),
            (SCENARIO_FILE, scenario),
            (MANIFEST_FILE, manifest),
        ):
            (args.output / filename).write_bytes(
                (canonical_json(document) + "\n").encode()
            )
    except (ContractError, OSError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
