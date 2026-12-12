#!/usr/bin/env node
import { runCommentDensity } from './commentDensity.mjs';
import { runHandoffLint } from './handoffLint.mjs';
import { runOwnershipGate } from './ownershipGate.mjs';
import { runRatchet } from './ratchet.mjs';
import { runVisualContract } from './visualContract.mjs';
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
const base = option('base', 'origin/main');

const results = [
  report('ratchet (suppressions and assertions never rise)', runRatchet()),
  report('comment policy (playkit and starbot)', runCommentDensity()),
  report('handoff prompts', runHandoffLint()),
  report(`ownership gate (${branch} vs ${base})`, runOwnershipGate({ branch, base })),
  report('visual UX contract (CLAUDE.md)', runVisualContract()),
];

process.exit(results.every(Boolean) ? 0 : 1);
