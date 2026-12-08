/**
 * Cross-engine determinism probe: replays every minigame over fixed keys and scripted inputs
 * and folds the results into one hash. Node (unit test) and Chromium/WebKit (e2e) must agree
 * on it, so a sim change that alters any verdict is a deliberate, reviewed edit of the constant.
 */
import { hashSeed } from '@/engine/codexNaming';
import type { MinigameBinding } from '@/engine/minigames/bind';
import { MINIGAMES } from '@/engine/minigames/registry';

/**
 * Changing a sim, its seeded config or the assist roll changes the hash. That is the review
 * signal: update this constant on purpose and say why in the PR. The unit test checks it in
 * Node and tests/e2e/determinism.spec.ts checks it in Chromium and WebKit.
 */
export const MINIGAME_GOLDEN_HASH = '6ae573ad';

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

/** Hex hash over every minigame's verdicts for the fixed probe set. */
export function minigameGolden(): string {
  const all = Object.values(MINIGAMES).flatMap((binding) =>
    Array.from({ length: KEY_COUNT }, (_, index) => digest(binding, index))
  );
  return hashSeed(JSON.stringify(all)).toString(16);
}
