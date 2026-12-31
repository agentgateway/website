#!/usr/bin/env node
// Decides when a capture mode must rewrite every baseline, for run-all.mjs and the Kubernetes
// workflow.
//
// A bare `--update-snapshots` rewrites only the baselines that fail the comparison, and
// `maxDiffPixelRatio: 0.01` lets a small change pass. So each spec has an inputs record,
// `__screenshots__/<spec>-snapshots/inputs-<DOC_VERSION>.sha256`, that lists what its baselines
// were captured from:
//   - the hash of the spec file, and of the mode's `FIXTURE=` file
//   - the agentgateway release, for a docs line that has one
// When the record is missing or no longer matches, the mode runs with `--update-snapshots=all`.
//
// Why the release is part of the record: after the 1.9 docs release, `latest` moved from the 1.8.1
// image to 1.9.0, but the specs did not change. In images where a drawer covers most of the page,
// the UI changes stayed under the ratio, so the 1.8.1 baselines were kept, and sync-docs published
// them over the 1.9 images. `main` has no release line in its record, because its nightly image
// changes every day and would rewrite every baseline each night.
//
// CLI, for captures that do not go through run-all.mjs (reads DOC_VERSION):
//   node scripts/capture-inputs.mjs flag <npm script>    prints the --update-snapshots flag to use
//   node scripts/capture-inputs.mjs record <npm script>  writes the records, after the mode passes
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { resolvePatch } from './resolve-image.mjs';

const pwDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const scripts = JSON.parse(readFileSync(resolve(pwDir, 'package.json'), 'utf8')).scripts;
const VERSION = process.env.DOC_VERSION;

export const snapDirOf = (spec) => `__screenshots__/${spec.replace(/^tests\//, '')}-snapshots`;
const recordPath = (spec) => resolve(pwDir, snapDirOf(spec), `inputs-${VERSION}.sha256`);

// Each spec of a mode, with the files whose contents its captures depend on.
export function specsOf(mode) {
  const script = scripts[mode] ?? '';
  const fixture = script.match(/FIXTURE=([\w.-]+)/)?.[1];
  return (script.match(/tests\/[\w.-]+\.spec\.ts/g) ?? []).map((spec) => ({
    spec,
    inputs: [spec, ...(fixture ? [`fixtures/${fixture}`] : [])],
  }));
}

// The released version that DOC_VERSION captures, or null for `main` and its nightly image.
function release() {
  const patch = resolvePatch(VERSION);
  return /^\d+\.\d+\.\d+$/.test(patch ?? '') ? patch : null;
}

// The inputs record's expected text: the release, then one "<sha256>  <path>" line per input.
function record(inputs) {
  const version = release();
  const lines = inputs.map((p) => {
    const hash = createHash('sha256').update(readFileSync(resolve(pwDir, p))).digest('hex');
    return `${hash}  ${p}`;
  });
  return '# Inputs these baselines were captured from. Written by scripts/run-all.mjs in CI.\n' +
    (version ? `# agentgateway v${version}\n` : '') +
    lines.join('\n') + '\n';
}

// Why a mode's baselines are stale, as "spec: reason" strings. Empty when none are.
export function staleInputs(mode) {
  const stale = [];
  for (const { spec, inputs } of specsOf(mode)) {
    // No baselines yet: the bare flag already writes missing ones.
    if (!existsSync(resolve(pwDir, snapDirOf(spec)))) continue;
    if (!VERSION) continue;
    if (!existsSync(recordPath(spec))) {
      stale.push(`${spec}: no inputs-${VERSION}.sha256 record yet`);
    } else if (readFileSync(recordPath(spec), 'utf8') !== record(inputs)) {
      stale.push(`${spec}: spec, fixture, or release differs from inputs-${VERSION}.sha256`);
    }
  }
  return stale;
}

export function writeRecords(mode) {
  for (const { spec, inputs } of specsOf(mode)) {
    if (existsSync(resolve(pwDir, snapDirOf(spec)))) writeFileSync(recordPath(spec), record(inputs));
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const [command, mode] = process.argv.slice(2);
  if (!VERSION || !['flag', 'record'].includes(command) || !specsOf(mode).length) {
    console.error('usage: DOC_VERSION=<latest|main> capture-inputs.mjs flag|record <npm script>');
    process.exit(2);
  }
  if (command === 'record') writeRecords(mode);
  else {
    const stale = staleInputs(mode);
    for (const reason of stale) console.error(`${mode}: rewriting every baseline: ${reason}`);
    console.log(stale.length ? '--update-snapshots=all' : '--update-snapshots');
  }
}
