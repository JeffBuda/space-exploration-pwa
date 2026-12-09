#!/usr/bin/env node
/** Runs the nightly minigame soak (`src/minigames/soak.test.ts`) with its switch on, on any platform. */
import { spawnSync } from 'node:child_process';

const result = spawnSync('npx', ['vitest', 'run', 'src/minigames/soak.test.ts'], {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, MINIGAME_SOAK: '1' },
});
process.exit(result.status ?? 1);
