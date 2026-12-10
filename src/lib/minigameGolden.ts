/**
 * Cross-engine determinism probe: replays one minigame over fixed keys and scripted inputs and
 * folds its verdicts into one hash. Node (unit test) and Chromium/WebKit (e2e) must agree on it.
 * Each game records its own value in its slice (`src/minigames/<slug>/golden.ts`), so a change to
 * one game's verdicts touches only that game.
 */
import { hashSeed } from '@/engine/codexNaming';
import type { MinigameBinding } from '@/engine/minigames/bind';

const KEY_COUNT = 40;

/** Inputs that wander over the whole slider range, including out-of-range and junk values. */
const WANDER = {
  steps: 240,
  events: [
    { step: 0, input: [10, 200] },
    { step: 9, input: [999, 9999] },
    { step: 31, input: [33, 575] },
    { step: 32, input: [0, 0] },
    { step: 77, input: [41, 780] },
    { step: 120, input: [1, 2, 3, 4, 5] },
  ],
};

function digest(binding: MinigameBinding, index: number): readonly unknown[] {
  const key = `golden::${binding.kind}::${String(index)}`;
  const solved = binding.solve(key);
  return [
    solved,
    binding.judge(key, solved),
    binding.judge(key, WANDER),
    binding.judge(key, { steps: 600, events: [] }),
    binding.assistRoll(key),
  ];
}

/** Hex hash over one game's verdicts for the fixed probe set. */
export function gameGolden(binding: MinigameBinding): string {
  const all = Array.from({ length: KEY_COUNT }, (_, index) => digest(binding, index));
  return hashSeed(JSON.stringify(all)).toString(16);
}
