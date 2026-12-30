#!/usr/bin/env node
// Run every standalone capture mode in sequence, for `npm run capture:all` and `update:all`.
//
// Each mode runs after `clean:ui`, so a leftover UI container never answers for the next mode.
// A failed mode does not stop the run: the remaining modes still capture, and the run exits 1
// at the end with a list of the modes that failed. (An `a && b && c` chain skipped every mode
// after the first failure, and in CI that also skipped the whole `main` pass.)
//
// Usage: node scripts/run-all.mjs [extra playwright args, such as --update-snapshots]
//
// Recapturing after a spec or fixture edit: a bare `--update-snapshots` rewrites only the
// baselines that fail the comparison, and `maxDiffPixelRatio: 0.01` lets a small edit pass, such
// as a different model name typed into one field. So the old image stays. To catch that, a mode
// runs with `--update-snapshots=all` when the inputs of one of its specs changed since that
// spec's baselines were captured. The inputs are each spec file and the mode's `FIXTURE=` file,
// read from the mode's package.json script. Every other mode keeps the bare flag.
//
// How "changed" is decided, per spec and DOC_VERSION: an inputs record,
// `__screenshots__/<spec>-snapshots/inputs-<DOC_VERSION>.sha256`, lists the hash of each input as
// of the last capture. The baselines are stale when the record no longer matches, or when there
// is no record yet. CI writes the record after a mode passes, and the refresh PR commits it with
// the images, so the mode stops being flagged once that PR merges, even when the recapture changed
// no pixels. A missing record means one full recapture, the first time, for every spec.
// Not tracked: launcher config for the non-fixture modes (such as `llm-config.yaml`) and the
// shared `fixtures/test.ts`. A UI change in a new release is still caught only above the ratio.
//
// Failed modes in CI: a mode can rewrite some baselines before a later test fails. So in CI a
// failed mode's baselines for this DOC_VERSION go back to their committed state, and sync-docs and
// the refresh PR see only images from modes that passed. Local runs keep them, for inspection.
//
// Finishing inside the CI job limit: because a failed mode keeps none of its images, the tests
// after its first few failures cost time and add nothing. Each failure waits out a timeout of
// 10 to 30 seconds, and a UI release that breaks many specs pushed the nightly past its 2-hour
// limit, so GitHub cancelled it before the refresh PR step, and the modes that passed were lost
// too. Two env vars bound the run:
//   CAPTURE_MAX_FAILURES=<n>  stop a mode after n failed tests (Playwright `--max-failures`).
//                             The first n failures still show in the log, for triage.
//                             Unset or 0 runs every test, to list every failure.
//   CAPTURE_DEADLINE=<epoch seconds>  start no mode after this time. The modes left are reported
//                             as skipped and fail the run like a failed mode, and the next
//                             version and sync-docs still run.
//
// Telling sync-docs what was not captured: a failed or skipped mode leaves its committed baselines
// in place, and sync-docs cannot tell those from fresh ones. For `main` that published stale
// baselines as img/main/ overrides, because they differ from the fresh `latest` ones. So each run
// writes `.capture-status/<target>-<DOC_VERSION>.json`, listing the snapshot folders of the modes
// that did not pass. It is written first with every mode listed and rewritten at the end, so a run
// killed partway leaves every folder marked incomplete rather than a previous run's list.
import { spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { lineAtLeast } from './resolve-image.mjs';

const MODES = [
  'test:standalone',
  'test:welcome',
  'test:mcp',
  'test:a2a',
  'test:llm',
  'test:virtual',
  'test:openapi',
  'test:jwt',
  'test:storage',
  'test:file',
  'test:costs',
  'test:logs',
  'test:tour',
  'test:traffic-add',
  'test:ui-tabs-a',
  'test:ui-tabs-b',
  'test:ui-tabs-c',
  'test:ui-tabs-d',
  'test:ui-tabs-e',
  'test:ui-tabs-e-listeners',
  'test:ui-tabs-e-binds',
  'test:ui-tabs-f',
  'test:ui-tabs-f-2',
  'test:ui-tabs-g',
  'test:ui-tabs-h',
  'test:ui-tabs-i',
  'test:ui-tabs-j',
];

// The first docs line of a mode whose every capture needs that line. On an older line, such as
// `latest` before the release, the mode does not run. Its committed baselines stay, and it gets no
// inputs record, which would wrongly say that they were captured from the current spec.
const MODE_SINCE = {
  'test:ui-tabs-b': '1.9',
  'test:ui-tabs-c': '1.9',
  'test:ui-tabs-d': '1.9',
  'test:ui-tabs-e-listeners': '1.9',
  'test:ui-tabs-j': '1.9',
};

const extra = process.argv.slice(2);
const npm = (args) => spawnSync('npm', args, { stdio: 'inherit' }).status ?? 1;

const pwDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const scripts = JSON.parse(readFileSync(resolve(pwDir, 'package.json'), 'utf8')).scripts;
const git = (...args) => execFileSync('git', args, { cwd: pwDir, encoding: 'utf8' }).trim();

const VERSION = process.env.DOC_VERSION;
const snapDirOf = (spec) => `__screenshots__/${spec.replace(/^tests\//, '')}-snapshots`;
const recordPath = (spec) => resolve(pwDir, snapDirOf(spec), `inputs-${VERSION}.sha256`);

// Each spec of a mode, with the files whose contents its captures depend on.
function specsOf(mode) {
  const script = scripts[mode] ?? '';
  const fixture = script.match(/FIXTURE=([\w.-]+)/)?.[1];
  return (script.match(/tests\/[\w.-]+\.spec\.ts/g) ?? []).map((spec) => ({
    spec,
    inputs: [spec, ...(fixture ? [`fixtures/${fixture}`] : [])],
  }));
}

// The inputs record's expected text: one "<sha256>  <path>" line per input.
function record(inputs) {
  const lines = inputs.map((p) => {
    const hash = createHash('sha256').update(readFileSync(resolve(pwDir, p))).digest('hex');
    return `${hash}  ${p}`;
  });
  return '# Inputs these baselines were captured from. Written by scripts/run-all.mjs in CI.\n' +
    lines.join('\n') + '\n';
}

// Why a mode's baselines are stale, as "spec: reason" strings. Empty when none are.
function staleInputs(mode) {
  const stale = [];
  for (const { spec, inputs } of specsOf(mode)) {
    const snapDir = snapDirOf(spec);
    // No baselines yet: the bare flag already writes missing ones.
    if (!existsSync(resolve(pwDir, snapDir))) continue;
    if (!VERSION) continue;
    if (!existsSync(recordPath(spec))) {
      stale.push(`${spec}: no inputs-${VERSION}.sha256 record yet`);
    } else if (readFileSync(recordPath(spec), 'utf8') !== record(inputs)) {
      stale.push(`${spec}: inputs differ from inputs-${VERSION}.sha256`);
    }
  }
  return stale;
}

// Put a failed mode's baselines for this DOC_VERSION back to their committed state: restore the
// tracked files and delete new ones. Other versions' baselines in the same folders are untouched.
function discardBaselines(mode) {
  const target = process.env.CAPTURE_TARGET || 'standalone';
  const marker = `-${target}-${VERSION}-`;
  const restored = [];
  for (const { spec } of specsOf(mode)) {
    const snapDir = snapDirOf(spec);
    if (!existsSync(resolve(pwDir, snapDir))) continue;
    const tracked = new Set(git('ls-files', '--', snapDir).split('\n').filter(Boolean));
    for (const name of readdirSync(resolve(pwDir, snapDir))) {
      if (!name.includes(marker) || !name.endsWith('.png')) continue;
      const rel = `${snapDir}/${name}`;
      if (tracked.has(rel)) git('checkout', 'HEAD', '--', rel);
      else rmSync(resolve(pwDir, rel));
      restored.push(rel);
    }
  }
  return restored;
}

const bareUpdate = extra.includes('--update-snapshots');
// Records are written only in CI, where the Linux-rendered baselines are the canonical set.
const inCI = process.env.CI === 'true' && Boolean(VERSION);
const writeRecords = bareUpdate && inCI;

function argsFor(mode) {
  if (!bareUpdate) return extra;
  const stale = staleInputs(mode);
  if (!stale.length) return extra;
  console.log(`\n${mode}: baselines are stale, so rewriting every baseline:\n` +
    stale.map((s) => `  - ${s}`).join('\n'));
  return extra.map((a) => (a === '--update-snapshots' ? '--update-snapshots=all' : a));
}

// A positive whole number from an env var, or 0 when it is unset or not one.
const envInt = (name) => {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : 0;
};
const maxFailures = envInt('CAPTURE_MAX_FAILURES');
const deadline = envInt('CAPTURE_DEADLINE');
// An explicit `-x` or `--max-failures` on the command line wins over the env var.
const limitArgs =
  maxFailures && !extra.some((a) => a === '-x' || a.startsWith('--max-failures'))
    ? [`--max-failures=${maxFailures}`]
    : [];

const target = process.env.CAPTURE_TARGET || 'standalone';
const statusPath = resolve(pwDir, '.capture-status', `${target}-${VERSION}.json`);
// Record the snapshot folders of the given modes as incomplete, for sync-docs to skip.
function writeStatus(modes) {
  if (!VERSION) return;
  const incomplete = [...new Set(modes.flatMap((m) => specsOf(m).map(({ spec }) => snapDirOf(spec))))]
    .map((dir) => dir.replace(/^__screenshots__\//, ''));
  mkdirSync(dirname(statusPath), { recursive: true });
  writeFileSync(statusPath, JSON.stringify({ target, version: VERSION, incomplete }, null, 2) + '\n');
}
writeStatus(MODES);

const failed = [];
const skipped = [];
const timings = [];
const recaptured = [];
for (const mode of MODES) {
  // Not for this docs line: its committed baselines are this line's real captures, so it is not
  // added to `skipped`, and sync-docs still publishes and compares against them.
  const since = MODE_SINCE[mode];
  if (since && !lineAtLeast(VERSION || 'latest', since)) {
    timings.push(`${mode.padEnd(28)}     -   skipped, needs docs ${since} or later`);
    continue;
  }
  if (deadline && Date.now() / 1000 >= deadline) {
    skipped.push(mode);
    timings.push(`${mode.padEnd(28)}     -   SKIPPED (past CAPTURE_DEADLINE)`);
    continue;
  }
  npm(['run', 'clean:ui']);
  const args = argsFor(mode);
  if (args !== extra) recaptured.push(mode);
  const runArgs = [...args, ...limitArgs];
  const start = Date.now();
  const status = npm(['run', mode, ...(runArgs.length ? ['--', ...runArgs] : [])]);
  const secs = Math.round((Date.now() - start) / 1000);
  const note = args !== extra ? '  (all baselines rewritten)' : '';
  timings.push(`${mode.padEnd(28)} ${String(secs).padStart(5)}s  ${status === 0 ? 'ok' : 'FAILED'}${note}`);
  if (status !== 0) {
    failed.push(mode);
    if (inCI) {
      const restored = discardBaselines(mode);
      console.log(`\n${mode} failed, so its ${VERSION} baselines were reset to the committed ` +
        `state (${restored.length} file(s)) and stay out of sync-docs and the refresh PR.`);
    }
  }
  // Only a passing mode updates its records, so a failed capture is retried the next night.
  if (writeRecords && status === 0) {
    for (const { spec, inputs } of specsOf(mode)) {
      if (existsSync(resolve(pwDir, snapDirOf(spec)))) writeFileSync(recordPath(spec), record(inputs));
    }
  }
}
npm(['run', 'clean:ui']);
writeStatus([...failed, ...skipped]);

console.log('\nCapture modes:\n' + timings.join('\n'));
if (recaptured.length) {
  console.log(`\nRewrote every baseline for ${recaptured.length} mode(s) whose spec or fixture ` +
    `changed, or that had no inputs record yet: ${recaptured.join(', ')}`);
}
if (maxFailures) {
  console.log(`\nEach mode stopped after ${maxFailures} failed test(s) (CAPTURE_MAX_FAILURES), ` +
    'so a failed mode lists only its first failures.');
}
if (failed.length) {
  console.error(`\n${failed.length} of ${MODES.length} modes failed: ${failed.join(', ')}`);
}
if (skipped.length) {
  console.error(`\n${skipped.length} of ${MODES.length} modes were skipped because the run ` +
    `passed CAPTURE_DEADLINE: ${skipped.join(', ')}`);
}
if (failed.length || skipped.length) process.exit(1);
