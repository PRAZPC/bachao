# Compare dispatch policies

The experiment compares two dispatchers on matched synthetic arrivals, initial guardian and organization rosters, and duty changes. It uses the shared scenario generator and response engine and the paired export metrics. [Scenario generation](simulation-scenarios.md) · [Response engine](response-simulation.md) · [Metric definitions](simulation-exports.md)

From the repository root, with the response engine from PR #159 available, run:

```sh
python -m simulation.experiments.compare --preset surge --code-version "$(git rev-parse HEAD)" --output runs/surge-comparison
```

The default seeds are `141`, `142`, and `143`. Supply repeated `--seed` flags to choose a different set, or use `--config` to run a saved `generation.json` from #141. Each seed directory contains two shared run bundles with the same scenario and distinct policy settings and run IDs. Its `comparison.json` includes both policy summaries, paired differences, and a capacity-conflict trace when one is detected.

## Dispatch and guardian decisions

FIFO ranks by report timestamp. Severity-weighted queueing subtracts a fixed credit from the report timestamp. The default credit is 60 seconds per severity step. Tier A receives four steps, B three, C two, D one, and E or unknown zero. The tiers come from Bachao's static subtype table and serve as synthetic experiment inputs. A report more than 240 seconds older than a new report retains precedence under the default policy. The `--seconds-per-tier` option controls this window, and the manifest records the setting. Equal queue scores break ties by original report time and incident ID.

Both dispatchers see pending reports and the engine-filtered pool of eligible guardians. They recommend the nearest eligible guardian, breaking ties by guardian ID and organization ID. The engine reserves capacity and lets the guardian accept or decline before assigning the next report. A decline releases the reservation, and the engine considers the pending queue again. Reports with no eligible guardian stay queued. The generated roster uses default deterministic acceptance so the comparison isolates the queue rule.

## Read the results

The export groups waiting outcomes by the same static severity tiers and the scenario's zones in both runs. Use report-to-accept and report-to-arrival means with their observed counts and eligible denominators. Unobserved transitions are censored at the horizon. Unresolved totals include both pending reports and unfinished assignments. Workload counts confirmed assignments by guardian and keeps unresolved assignments separate from completed-duration samples.

The capacity-conflict trace records a time when the same guardian first accepts different pending reports under the two policies. It gives each report's zone, severity tier, original timestamp, and acceptance time under each policy. A missing acceptance time means the report awaited assignment at the horizon. Compare each seed's results before drawing conclusions about trade-offs between earlier service to higher-tier reports, longer waits for lower-tier reports, and how work shifts between guardians.

## Example surge results

These results use the default 60-second credit and the three recorded seeds. The arrival mean uses only reports with a recorded arrival. Unresolved totals use all reports in the run.

| Seed | Reports | Arrivals per policy | Unresolved FIFO → weighted | Mean arrival seconds FIFO → weighted |
|---|---:|---:|---:|---:|
| 141 | 24 | 23 | 2 → 2 | 320.4 → 324.1 |
| 142 | 37 | 27 | 12 → 11 | 443.1 → 437.8 |
| 143 | 30 | 29 | 1 → 1 | 278.4 → 278.4 |

In seed 141, one east-zone guardian became free at second 1380.6. FIFO selected the older tier B report. The weighted queue selected the tier A report first. Each policy accepted the other report at second 1616.1, shifting about 235.5 seconds of waiting between the two reports.
