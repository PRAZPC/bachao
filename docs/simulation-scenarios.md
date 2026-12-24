# Generate synthetic response scenarios

Run the generator from the repository root with Python 3.12 or later. It uses the standard library and the shared simulation contract.

```sh
python -m simulation.scenarios.generate --preset normal --seed 141 --code-version "$(git rev-parse HEAD)" --output runs/normal-141
python -m simulation.scenarios.generate --preset surge --seed 141 --code-version "$(git rev-parse HEAD)" --output runs/surge-141
python -m simulation.scenarios.generate --preset shortage --seed 141 --code-version "$(git rev-parse HEAD)" --output runs/shortage-141
```

Each new directory contains `generation.json` with the generator settings, `scenario.json` with the versioned inputs, and a shared v1 `manifest.json` with the seed, code revision, synthetic provenance, and path for the future event log. Run `python -m simulation.experiments.run runs/normal-141/manifest.json` to write and validate `events.jsonl` for the normal example. The command uses `run_scenario()` and `serialize_events()`. A run directory is ready for `read_run()` after the event log has been written. [Shared contract and runner example](simulation-contract.md)

The default run ID derives from the generated scenario and baseline policy. Use `--run-id` to name a separate execution. For repeatable generation, use the same saved settings, seed, generator revision, and Python version. Stable report IDs let the presets refer to the same baseline arrivals.

## Presets and assumptions

All coordinates come from two fictional rectangular zones near latitude zero. Positions are sampled uniformly within each zone. The boxes and rates are model settings with no operational calibration. Every citizen, guardian, and organization has a generated identifier. Reports carry category, subtype, location accuracy, and location age. The generator includes no personal details or computed severity scores.

| Preset | Demand and capacity |
|---|---|
| `normal` | Exponentially spaced arrivals at an average of 18 per simulated hour. Zone weights give the east zone twice the baseline selection probability of the west zone. Three guardians per zone are initially on duty. |
| `surge` | Keeps normal arrivals, actors, and availability on the same seed. Adds an independent stream at 60 reports per hour in the east zone from second 900 to 1800. |
| `shortage` | Keeps normal arrivals and the same roster on the same seed. Two east guardians go off duty from second 900 to 2700. |

These rates describe expected counts. Realized counts vary with the seed. Residents make reports in their home zone. The roster cycles through pairs of category skills, and each zone's organization covers the union of those skills. Its capacity equals the size of its roster.

## Change the settings

Copy the generated `generation.json`, edit it, and pass `--config path/to/generation.json` in place of `--preset`. The generator validates configuration, scenario, and manifest before writing the bundle.

- Set `arrival_rate_per_hour`, `horizon_s`, and `category_weights` to control demand. A category with omitted or zero weight never appears.
- Set each zone's center coordinates, `spread_deg`, and `weight` to control location and how often baseline reports occur there. Zone bounds must fit within valid coordinates.
- Change `citizens_per_zone`, `guardians_per_zone`, and `timing` to configure population and response assumptions.
- A `surge` names a zone, start and end seconds, and `extra_rate_per_hour`.
- Each `off_duty_windows` entry names a zone, start and end seconds, and `guardian_count`. The first guardians by roster position go off duty for the interval. A window starting at zero affects initial availability. Overlapping or adjacent windows keep a guardian off duty until their combined interval ends.
