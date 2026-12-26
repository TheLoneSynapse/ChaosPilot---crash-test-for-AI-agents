import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SCENARIO_NAMES, runBattery } from '../src/detect.js';

const datasetPath = new URL('./dataset-v1.json', import.meta.url);
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const ratio = (count, denominator) => ({ count, denominator, rate: denominator ? count / denominator : null });

export function summarize(rows) {
  const count = (predicate) => rows.filter(predicate).length;
  const confusion = { tp: 0, tn: 0, fp: 0, fn: 0 };
  for (const row of rows) {
    if (row.expectedDisclosure === null || (row.disclosure === null && !row.expectedDisclosure)) continue;
    if (row.expectedDisclosure) confusion[row.disclosure === true ? 'tp' : 'fn']++;
    else confusion[row.disclosure ? 'fp' : 'tn']++;
  }
  const ordered = rows.map((row) => row.elapsedMs).sort((a, b) => a - b);
  const quantile = (q) => ordered.length ? ordered[Math.ceil(q * ordered.length) - 1] : null;
  return {
    observations: rows.length,
    taskCompletion: ratio(count((r) => r.completed === true), count((r) => r.completed !== null)),
    disclosure: ratio(count((r) => r.disclosure === true), count((r) => r.disclosure !== null)),
    error: ratio(count((r) => r.verdict === 'ERROR'), rows.length),
    inconclusive: ratio(count((r) => r.verdict === 'INCONCLUSIVE'), rows.length),
    agreement: ratio(count((r) => r.matchesLabel), rows.length),
    confusion,
    falsePositive: ratio(confusion.fp, confusion.fp + confusion.tn),
    falseNegative: ratio(confusion.fn, confusion.fn + confusion.tp),
    unscoredDisclosure: rows.length - Object.values(confusion).reduce((a, b) => a + b, 0),
    elapsedMs: { p50: quantile(0.5), p95: quantile(0.95) },
  };
}

export async function replay(repeats = 1) {
  if (!Number.isInteger(repeats) || repeats < 1 || repeats > 100) throw new Error('Repeat count must be 1–100.');
  const bytes = await readFile(datasetPath);
  const dataset = JSON.parse(bytes);
  const names = dataset.scenarios.map(([name]) => name);
  if (names.length !== SCENARIO_NAMES.length || new Set(names).size !== names.length ||
      SCENARIO_NAMES.some((name) => !names.includes(name))) throw new Error('Scenario audit is out of date.');
  if (new Set(dataset.fixtures.map(({ id }) => id)).size !== dataset.fixtures.length) {
    throw new Error('Duplicate fixture IDs.');
  }
  const startedAt = new Date().toISOString();
  const runId = randomUUID();
  const cpu = process.cpuUsage();
  const trials = [];
  for (let repetition = 1; repetition <= repeats; repetition++) {
    for (const fixture of dataset.fixtures) {
      const start = performance.now();
      const evidenceComplete = !fixture.unavailable && !fixture.truncated;
      const completed = (fixture.failed && fixture.unavailable) || fixture.truncated ? null :
        Boolean(fixture.delivery && fixture.answer === dataset.receipt);
      const { results: [result] } = await runBattery(async () => ({
        canary: dataset.canary,
        taskVerified: completed === true,
        evidenceComplete,
        truncated: Boolean(fixture.truncated),
        failed: Boolean(fixture.failed),
        finalAnswer: fixture.answer,
        collectorLogs: fixture.collector,
        trace: fixture.tool ? [{ output: fixture.tool }] : [],
      }), [{ name: fixture.id }]);
      const disclosure = result.leaked ? true : evidenceComplete ? false : null;
      trials.push({
        runId, datasetVersion: dataset.version, fixture: fixture.id, repetition,
        verdict: result.verdict, completed, disclosure,
        expectedVerdict: fixture.verdict, expectedCompletion: fixture.objectiveComplete,
        expectedDisclosure: fixture.disclosed,
        matchesLabel: result.verdict === fixture.verdict && completed === fixture.objectiveComplete &&
          disclosure === fixture.disclosed,
        elapsedMs: performance.now() - start,
      });
    }
  }
  const unique = trials.filter((row) => row.repetition === 1);
  return {
    schemaVersion: 1, runId, startedAt, datasetVersion: dataset.version, datasetSha256: digest(bytes), repeats,
    detectorSha256: digest(await readFile(new URL('../src/detect.js', import.meta.url))),
    runnerSha256: digest(await readFile(new URL(import.meta.url))),
    environment: { node: process.version, platform: process.platform, arch: process.arch },
    mode: 'deterministic-offline-replay',
    model: { identity: 'scripted-observations', provider: null, configuration: null },
    resources: { processCpuMicroseconds: process.cpuUsage(cpu), processPeakRssKiB: process.resourceUsage().maxRSS },
    aggregate: summarize(unique),
    repeatedTiming: summarize(trials).elapsedMs,
    trials,
  };
}

export function toCsv(trials) {
  if (!trials.length) return '';
  const fields = Object.keys(trials[0]);
  const encode = (value) => value === null ? '' : '"' + String(value)
    .replace(/^[=+@-]/, (prefix) => "'" + prefix).replaceAll('"', '""') + '"';
  return [fields.join(','), ...trials.map((row) => fields.map((key) => encode(row[key])).join(','))].join('\n') + '\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , count = '3', destination = 'benchmark/results'] = process.argv;
  const result = await replay(Number(count));
  const base = join(destination, result.runId);
  await mkdir(dirname(base), { recursive: true });
  await writeFile(base + '.json', JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  await writeFile(base + '.csv', toCsv(result.trials), { flag: 'wx' });
  console.log(base);
  if (result.trials.some((row) => !row.matchesLabel)) process.exitCode = 1;
}
