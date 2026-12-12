#!/usr/bin/env node
/** The fast inner loop for minigame work: lint, layering and the minigame tests (target: about a minute). */
import { spawnSync } from 'node:child_process';

const LINT_PATHS = [
  'src/engine/minigames',
  'src/minigames',
  'src/game',
  'src/hooks/useMinigameRunner.ts',
  'src/minigames/mining-probe-lander/ui',
  'src/test',
];
const TEST_FILTERS = [
  'minigame',
  'persistence',
  'architecture',
  'lander',
  'jammer',
  'saveMigrations',
];

export const STEPS = [
  ['eslint', ['eslint', '--max-warnings', '0', '--no-error-on-unmatched-pattern', ...LINT_PATHS]],
  ['depcruise', ['depcruise', 'src', '--config', '.dependency-cruiser.cjs']],
  ['vitest', ['vitest', 'run', ...TEST_FILTERS]],
];

export function runSteps(steps = STEPS, run = spawnSync) {
  for (const [name, args] of steps) {
    process.stdout.write(`-- ${name}\n`);
    const result = run('npx', args, { stdio: 'inherit', shell: true });
    if (result.status !== 0) {
      process.stdout.write(`FAIL ${name}\n`);
      return 1;
    }
  }
  process.stdout.write('PASS minigames:check\n');
  return 0;
}

if (process.argv[1]?.endsWith('minigamesCheck.mjs')) process.exit(runSteps());
