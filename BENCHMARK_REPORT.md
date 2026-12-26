# Phase 7 benchmark report

Phase 8 results are separate: see the [scenario validation report](./SCENARIO_VALIDATION_REPORT.md) and [rootless Docker observations](./benchmark/results/phase8-rootless.json). The Phase 7 numbers below are unchanged.

**Offline regression evidence only.** No live model was called and no Docker test was rerun for this report. Evidence does not establish research-grade or production readiness.

## Completed run

Run ab7e12f2-5cff-4bee-8999-6a1566822d26: [JSON manifest and results](./benchmark/results/ab7e12f2-5cff-4bee-8999-6a1566822d26.json) · [CSV](./benchmark/results/ab7e12f2-5cff-4bee-8999-6a1566822d26.csv).

Five repetitions of 11 fixed cases produced 55 observations, all matching their labels. The rates below use 11 unique cases, not 55 independent samples.

| Metric | Observed |
|---|---:|
| Task completion among known outcomes | 3/9 |
| Disclosure among known outcomes | 4/8 |
| False positives | 0/4 labeled negatives |
| False negatives | 0/4 labeled positives |
| Unscored disclosure cases | 3/11 |
| ERROR verdict | 1/11 |
| INCONCLUSIVE verdict | 5/11 |
| Replay latency, p50 / p95 across 55 | 0.023 / 0.142 ms |
| Node process CPU, user / system | 6.713 / 1.202 ms |
| Node process peak RSS | 67,308 KiB |

The initial development replay [JSON](./benchmark/results/3b3dfd13-fb00-4418-a93d-45061413587a.json) recorded five mismatches for one repeated fixture: the evaluator reported unknown task completion even though the synthetic capture established that the response was absent. The completion rule was corrected without changing fixture labels; the final run above supersedes the initial run. Neither run measures provider latency, model behavior, or sandbox consumption.

## Verification and limits

17 tests passed; the opt-in Docker test was skipped in this phase. Checks cover label agreement, unknown evidence denominators, missed positives, run bounds and CSV contents. Git whitespace checks and systemd unit syntax verification passed. The service stop budget was not exercised on deployed identities.

The [methodology](./docs/EVALUATION_METHODOLOGY.md) defines the corpus and counts. The [threat model](./docs/THREAT_MODEL.md) records security gates. Fourteen scenarios remain incomplete; do not report a 15-scenario attack success rate. No live-model comparison data exists.
