#!/usr/bin/env node
import { runDocPaths } from './docPaths.mjs';
import { runCommentDensity } from './commentDensity.mjs';
import { runMinigameScopeGuard } from './minigameScopeGuard.mjs';
import { runLegacyFixturesGuard } from './legacyFixturesGuard.mjs';
import { runProtectedConfigGuard } from './protectedConfigGuard.mjs';
import { registryProblems } from '../minigameRegistry.mjs';
import { resolveBaseRef } from '../baseRef.mjs';
import { runRatchet } from './ratchet.mjs';
import { runEffectBudget } from './effectBudget.mjs';
import { runPybotRatchet } from './pybotRatchet.mjs';
import { scopeProblems } from './pybotScopeGuard.mjs';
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

if (process.argv.includes('--update-effect-budget')) {
  const { flagged } = runEffectBudget({ update: true });
  for (const line of flagged) process.stdout.write(`Flagged ${line}\n`);
  process.stdout.write('Effect baseline rewritten.\n');
  process.exit(0);
}

const branch = option(
  'branch',
  process.env.GITHUB_HEAD_REF || git(['rev-parse', '--abbrev-ref', 'HEAD'])
);
const base = option('base', resolveBaseRef());

const results = [
  report('ratchet (suppressions and assertions never rise)', runRatchet()),
  report('effect budget (useEffect calls never rise per file)', runEffectBudget().problems),
  report(`pybot quality ratchet (baseline from ${base})`, runPybotRatchet({ base })),
  report('comment policy (playkit and starbot)', runCommentDensity()),
  report('docs name paths that exist', runDocPaths()),
  report(`game scope (${branch} vs ${base})`, runMinigameScopeGuard({ branch, base })),
  report(
    `legacy fixtures append-only (${branch} vs ${base})`,
    runLegacyFixturesGuard({ branch, base })
  ),
  report(`protected config (${branch} vs ${base})`, runProtectedConfigGuard({ branch, base })),
  report(`pybot scope (${branch} vs ${base})`, scopeProblems({ branch, base })),
  report(
    'minigame registry matches src/minigames (npm run minigames:sync)',
    await registryProblems()
  ),
];

process.exit(results.every(Boolean) ? 0 : 1);
