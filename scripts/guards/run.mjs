#!/usr/bin/env node
import { runDocPaths } from './docPaths.mjs';
import { runCommentDensity } from './commentDensity.mjs';
import { runGoldenGuard } from './goldenGuard.mjs';
import { runHandoffLint } from './handoffLint.mjs';
import { runMinigameScopeGuard } from './minigameScopeGuard.mjs';
import { registryProblems } from '../minigameRegistry.mjs';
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
  report(`ownership gate (${branch} vs ${base})`, runOwnershipGate({ branch, base })),
  report('golden hash needs a decision row', runGoldenGuard({ base })),
  report('docs name paths that exist', runDocPaths()),
  report(`game scope (${branch} vs ${base})`, runMinigameScopeGuard({ branch, base })),
  report(
    'minigame registry matches src/minigames (npm run minigames:sync)',
    await registryProblems()
  ),
];

process.exit(results.every(Boolean) ? 0 : 1);
