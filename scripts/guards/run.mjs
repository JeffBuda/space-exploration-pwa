#!/usr/bin/env node
import { runDocPaths } from './docPaths.mjs';
import { runEngineClosedGuard } from './engineClosedGuard.mjs';
import { runBriefLint } from './briefLint.mjs';
import { runCommentDensity } from './commentDensity.mjs';
import { runGoldenGuard } from './goldenGuard.mjs';
import { runHandoffLint } from './handoffLint.mjs';
import { runOwnershipGate } from './ownershipGate.mjs';
import { resolveBaseRef } from '../baseRef.mjs';
import { runRatchet } from './ratchet.mjs';
import { git, report } from './shared.mjs';

function option(name, fallback) {
  const prefix = `--${name}=`;
  return process.argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length) ?? fallback;
}

if (process.argv.includes('--update-ratchet')) {
  runRatchet({ update: true });
  process.stdout.write('Ratchet baseline rewritten.\n');
  process.exit(0);
}

const branch = option('branch', git(['rev-parse', '--abbrev-ref', 'HEAD']));
const base = option('base', resolveBaseRef());

const results = [
  report('ratchet (suppressions and assertions never rise)', runRatchet()),
  report('comment policy (playkit and starbot)', runCommentDensity()),
  report('handoff prompts', runHandoffLint()),
  report('game briefs', runBriefLint()),
  report(`ownership gate (${branch} vs ${base})`, runOwnershipGate({ branch, base })),
  report('golden hash needs a decision row', runGoldenGuard({ base })),
  report('docs name paths that exist', runDocPaths()),
  report('a new game leaves the engine alone', runEngineClosedGuard({ branch, base })),
];

process.exit(results.every(Boolean) ? 0 : 1);
