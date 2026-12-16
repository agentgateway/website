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
// How "changed" is decided, per spec and DOC_VERSION:
// - An inputs record, `__screenshots__/<spec>-snapshots/inputs-<DOC_VERSION>.sha256`, lists the
//   hash of each input as of the last capture. Stale when the record no longer matches. CI writes
//   it after a mode passes, and the refresh PR commits it with the images, so the mode stops
//   being flagged once that PR merges, even when the recapture changed no pixels.
// - No record yet: stale when an input has a commit that the baseline folder has not caught up
//   with. This needs full git history, so a shallow clone warns and skips it.
// Not tracked: launcher config for the non-fixture modes (such as `llm-config.yaml`) and the
// shared `fixtures/test.ts`. A UI change in a new release is still caught only above the ratio.
import { spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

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
];

const extra = process.argv.slice(2);
const npm = (args) => spawnSync('npm', args, { stdio: 'inherit' }).status ?? 1;

const pwDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const scripts = JSON.parse(readFileSync(resolve(pwDir, 'package.json'), 'utf8')).scripts;
const git = (...args) => execFileSync('git', args, { cwd: pwDir, encoding: 'utf8' }).trim();

// Last commit on HEAD that touched a path (relative to playwright/), or '' if none.
const lastCommit = (path) => git('rev-list', '-1', 'HEAD', '--', path);
const isAncestor = (a, b) =>
  spawnSync('git', ['merge-base', '--is-ancestor', a, b], { cwd: pwDir }).status === 0;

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
    if (VERSION && existsSync(recordPath(spec))) {
      if (readFileSync(recordPath(spec), 'utf8') !== record(inputs)) {
        stale.push(`${spec}: inputs differ from inputs-${VERSION}.sha256`);
      }
      continue;
    }
    if (shallow) continue;
    const snapCommit = lastCommit(snapDir);
    if (!snapCommit) continue;
    for (const input of inputs) {
      const inputCommit = lastCommit(input);
      if (inputCommit && !isAncestor(inputCommit, snapCommit)) {
        stale.push(`${spec}: ${input} changed in ${inputCommit.slice(0, 9)}, after the baselines`);
      }
    }
  }
  return stale;
}

const bareUpdate = extra.includes('--update-snapshots');
// Records are written only in CI, where the Linux-rendered baselines are the canonical set.
const writeRecords = bareUpdate && process.env.CI === 'true' && Boolean(VERSION);
const shallow = git('rev-parse', '--is-shallow-repository') === 'true';
if (bareUpdate && shallow) {
  console.warn('! Shallow clone: specs without an inputs record cannot be checked against git ' +
    'history, so they use the bare --update-snapshots. Check out with fetch-depth: 0.');
}

function argsFor(mode) {
  if (!bareUpdate) return extra;
  const stale = staleInputs(mode);
  if (!stale.length) return extra;
  console.log(`\n${mode}: inputs changed since their baselines, so rewriting every baseline:\n` +
    stale.map((s) => `  - ${s}`).join('\n'));
  return extra.map((a) => (a === '--update-snapshots' ? '--update-snapshots=all' : a));
}

const failed = [];
const timings = [];
const recaptured = [];
for (const mode of MODES) {
  npm(['run', 'clean:ui']);
  const args = argsFor(mode);
  if (args !== extra) recaptured.push(mode);
  const start = Date.now();
  const status = npm(['run', mode, ...(args.length ? ['--', ...args] : [])]);
  const secs = Math.round((Date.now() - start) / 1000);
  const note = args !== extra ? '  (all baselines rewritten)' : '';
  timings.push(`${mode.padEnd(28)} ${String(secs).padStart(5)}s  ${status === 0 ? 'ok' : 'FAILED'}${note}`);
  if (status !== 0) failed.push(mode);
  // Only a passing mode updates its records, so a failed capture is retried the next night.
  if (writeRecords && status === 0) {
    for (const { spec, inputs } of specsOf(mode)) {
      if (existsSync(resolve(pwDir, snapDirOf(spec)))) writeFileSync(recordPath(spec), record(inputs));
    }
  }
}
npm(['run', 'clean:ui']);

console.log('\nCapture modes:\n' + timings.join('\n'));
if (recaptured.length) {
  console.log(`\nRewrote every baseline for ${recaptured.length} mode(s) whose spec or fixture ` +
    `changed since its baselines: ${recaptured.join(', ')}`);
}
if (failed.length) {
  console.error(`\n${failed.length} of ${MODES.length} modes failed: ${failed.join(', ')}`);
  process.exit(1);
}
