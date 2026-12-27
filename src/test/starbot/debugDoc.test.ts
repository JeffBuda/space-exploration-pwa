/** Every example line in `docs/starbot/DEBUG.md` must be a line the debug shell reads and runs. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { DEBUG_SHELL } from '@/lib/debugShell';
import { bigUniverse, fakeHost, NOW_MS, sector } from '@/test/debugShellFixtures';

const DOC = readFileSync(
  fileURLToPath(new URL('../../../docs/starbot/DEBUG.md', import.meta.url)),
  'utf8'
).replace(/\r\n/g, '\n');

const EXAMPLES = [...DOC.matchAll(/```text\n([\s\S]*?)```/g)]
  .flatMap((block) => block[1].split('\n'))
  .map((line) => line.trim())
  .filter((line) => line !== '');

const COLONY = {
  bodyId: 'sol-earth',
  profitSharePct: 5,
  establishedAtElapsedSeconds: 0,
  totalProfitCr: 0,
};

/** The mini sector with a second port, so a freighter has somewhere to trade. */
function twoPorts(): GameState {
  const base = sector();
  return {
    ...base,
    universeNodes: {
      ...base.universeNodes,
      'kepler-186': { ...base.universeNodes['kepler-186'], hasSpaceport: true },
    },
  };
}

const MADE: readonly GameAction[] = [
  {
    type: 'DEBUG_SPAWN',
    payload: { kind: 'freighter', homePortId: 'sol', awayPortId: 'kepler-186', hacked: false },
  },
  { type: 'DEBUG_SPAWN', payload: { kind: 'pirate', edgeId: 'e-sol-kepler' } },
];

const STATES: readonly GameState[] = [
  bigUniverse(),
  bigUniverse({ currentLocationId: 'sys-005' }),
  sector(),
  sector({ colonies: [COLONY] }),
  twoPorts(),
  MADE.reduce(gameReducer, twoPorts()),
];

/** True when the line runs without a refusal on `state`, with a system list open for the lines that continue one. */
function runsOn(line: string, state: GameState): boolean {
  const host = fakeHost({
    snapshots: [
      {
        name: 'before-spawn',
        savedAtMs: NOW_MS,
        seed: 'abc',
        elapsedSeconds: 60,
        credits: 5,
        bytes: 2048,
      },
    ],
    lastChange: {
      line: 'set credits',
      before: state,
      after: { ...state, credits: 5 },
      actions: ['DEBUG_SET_CREDITS'],
    },
  });
  const input = { state, view: null, nowMs: NOW_MS, host, chat: ['you: hello'] };
  const { view } = DEBUG_SHELL.run('debug ls systems', input);
  return DEBUG_SHELL.run(line, { ...input, view }).blocked === null;
}

describe('docs/starbot/DEBUG.md', () => {
  it('has examples to check', () => {
    expect(EXAMPLES.length).toBeGreaterThan(30);
  });

  it.each(EXAMPLES)('"%s" runs on a test universe', (line) => {
    expect(
      STATES.some((state) => runsOn(line, state)),
      `no test universe runs: ${line}`
    ).toBe(true);
  });
});
