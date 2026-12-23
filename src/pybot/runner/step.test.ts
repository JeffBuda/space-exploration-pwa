import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { resolveOfflineProgression } from '@/engine/offlineProgression';
import { gameReducer } from '@/game/gameReducer';
import { observe } from '@/playkit/observe';
import { REGISTRY } from '@/test/oracles';
import { make, NODE_A, PHASE_STATES } from '@/test/phaseStates';
import { assertAccepted } from '../../../tests/pybot/support/checkAssert';
import { drawUint32 } from '../vm/random/mersenne';
import { fingerprint, HEARTBEAT_SECONDS } from './fingerprint';
import { activatePyBot, createIdlePyBot, withOfflineSeconds, type PyBotState } from './state';
import { step, type StepDeps } from './step';

const makeDeps = (
  source: string,
  callable: StepDeps<GameState>['callable'] = () => true
): StepDeps<GameState> => ({
  reduce: (s, a) => gameReducer(s, a),
  observe: (s) => observe(s, REGISTRY),
  program: assertAccepted(source),
  callable,
});

const activeBot = (seed = 3, memory: PyBotState['memory'] = {}): PyBotState => ({
  ...activatePyBot(createIdlePyBot(seed), {
    scriptId: 'test',
    scriptName: 'test',
    source: '',
    languageVersion: 1,
    nowSeconds: 0,
  }),
  memory,
});

const withRoute = (): GameState =>
  make({ gamePhase: 'STAR_SYSTEM_HUB', activeRoute: [NODE_A], elapsedSeconds: 5 });

describe('step — execution semantics (SPEC.md §4)', () => {
  it('commits memory, rng, counters and returns planned actions for an accepted command', () => {
    const source = [
      'import random',
      'from pybot.state import memory',
      'from pybot.commands import warp',
      'def main():',
      '    memory["roll"] = random.randint(1, 100)',
      '    return warp()',
      '',
    ].join('\n');
    const state = withRoute();
    const before = activeBot(11);
    const result = step(state, before, makeDeps(source));
    expect(result.executed).toBe(true);
    expect(result.actions.map((a) => a.type)).toEqual(['ENGAGE_WARP']);
    expect(result.command?.verb).toBe('warp');
    expect(result.pybot.counters).toEqual({ runs: 1, commandsSent: 1 });
    expect(result.pybot.lastFingerprint).toBe(fingerprint(state));
    expect(result.pybot.lastRunAtSeconds).toBe(state.elapsedSeconds);
    expect(result.pybot.nextHeartbeatAtSeconds).toBe(state.elapsedSeconds + HEARTBEAT_SECONDS);
    expect(result.pybot.memory).toHaveProperty('roll');
    expect(result.pybot.rng).not.toEqual(before.rng);
    expect(result.dirty).toBe(true);
    expect(result.logged).toBe(true);
  });

  it('faults once on rejected command, rolls back, and halts on subsequent steps', () => {
    const source =
      'from pybot.state import memory\nfrom pybot.commands import warp\ndef main():\n    memory["dirty"] = True\n    return warp()\n';
    const state = make({ gamePhase: 'STAR_SYSTEM_HUB', activeRoute: [], elapsedSeconds: 5 });
    const before = activeBot(5, { keep: 99 });
    const first = step(state, before, makeDeps(source));
    expect(first.executed).toBe(true);
    expect(first.actions).toEqual([]);
    expect(first.pybot.mode).toBe('FAULT');
    expect(first.pybot.fault?.kind).toBe('CommandRejected');
    expect(first.pybot.memory).toEqual(before.memory);
    expect(first.pybot.rng).toEqual(before.rng);

    const second = step({ ...state, elapsedSeconds: 99 }, first.pybot, makeDeps(source));
    expect(second.executed).toBe(false);
    expect(second.pybot).toBe(first.pybot);
  });

  it('marks quiet heartbeats as neither dirty nor logged', () => {
    const source = 'def main():\n    return None\n';
    const state = make({ gamePhase: 'STAR_SYSTEM_HUB', elapsedSeconds: 10 });
    const before = {
      ...activeBot(1, { x: 1 }),
      lastFingerprint: fingerprint(state),
      lastRunAtSeconds: 0,
      nextHeartbeatAtSeconds: 10,
    };
    const result = step(state, before, makeDeps(source));
    expect(result.executed).toBe(true);
    expect(result.dirty).toBe(false);
    expect(result.logged).toBe(false);
  });

  it('ends on END_GAME and skips INSTALL_GATE', () => {
    const deps = makeDeps('def main():\n    return None\n');
    const bot = activeBot(1);

    const install = step(PHASE_STATES.INSTALL_GATE, bot, deps);
    expect(install.executed).toBe(false);
    expect(install.pybot.mode).toBe('ACTIVE');

    const ended = step(PHASE_STATES.END_GAME, bot, deps);
    expect(ended.executed).toBe(false);
    expect(ended.pybot.mode).toBe('ENDED');
    expect(ended.dirty).toBe(true);
  });

  it('skips invoking the script during MINIGAME and resolves automatically via host d100 assist + acknowledge', () => {
    // Even a script that would immediately divide by zero is never called during MINIGAME.
    const crashingDeps = makeDeps('def main():\n    return 1 / 0\n');
    const initialBot = activeBot(7, { kept: 'yes' });
    const minigameState: GameState = {
      ...PHASE_STATES.MINIGAME,
      elapsedSeconds: 12,
    };

    const assisted = step(minigameState, initialBot, crashingDeps);
    expect(assisted.executed).toBe(true);
    expect(assisted.usage).toBeNull();
    expect(assisted.actions.map((a) => a.type)).toEqual(['MINIGAME_ASSIST']);
    expect(assisted.command).toEqual({ verb: 'assist', args: [] });
    expect(assisted.pybot.mode).toBe('ACTIVE');
    expect(assisted.pybot.counters).toEqual({ runs: 0, commandsSent: 1 });
    expect(assisted.pybot.memory).toEqual(initialBot.memory);
    expect(assisted.pybot.rng).toEqual(initialBot.rng);

    const afterAssist = assisted.actions.reduce(
      (current, action) => gameReducer(current, action),
      minigameState
    );
    const acked = step({ ...afterAssist, elapsedSeconds: 13 }, assisted.pybot, crashingDeps);
    expect(acked.executed).toBe(true);
    expect(acked.usage).toBeNull();
    expect(acked.actions.map((a) => a.type)).toEqual(['MINIGAME_ACKNOWLEDGE_RESULT']);
    expect(acked.command).toEqual({ verb: 'acknowledge_result', args: [] });
    expect(acked.pybot.mode).toBe('ACTIVE');
    expect(acked.pybot.counters).toEqual({ runs: 0, commandsSent: 2 });
  });

  it('triggers on offline wake after resolveOfflineProgression and clears offlineSeconds', () => {
    const source =
      'from pybot.state import memory, clock\ndef main():\n    memory["off"] = clock.offline_seconds\n    return None\n';
    const initial = make({ gamePhase: 'STAR_SYSTEM_HUB', elapsedSeconds: 0 });
    const resolved = resolveOfflineProgression(initial, 121_000, 1_000, false);
    const bot = withOfflineSeconds(
      {
        ...activeBot(2),
        lastFingerprint: fingerprint(resolved.state),
        lastRunAtSeconds: 0,
        nextHeartbeatAtSeconds: resolved.state.elapsedSeconds + 1000,
      },
      resolved.elapsedSeconds
    );
    const result = step(resolved.state, bot, makeDeps(source));
    expect(result.executed).toBe(true);
    expect(result.pybot.offlineSeconds).toBe(0);
    expect(result.pybot.memory).toEqual({ off: 120 });
  });

  it('does not re-run at the same elapsedSeconds', () => {
    const deps = makeDeps('def main():\n    return None\n');
    const state = withRoute();
    const first = step(state, activeBot(1), deps);
    const second = step({ ...state, credits: 9999 }, first.pybot, deps);
    expect(second.executed).toBe(false);
  });

  it('rolls back memory and rng identically on every fault kind (fast-check)', () => {
    const faultingScripts = [
      {
        kind: 'ZeroDivisionError',
        source:
          'import random\nfrom pybot.state import memory\ndef main():\n    memory["x"] = random.randint(1, 5)\n    return 1 / 0\n',
      },
      {
        kind: 'BudgetExceeded',
        source:
          'import random\nfrom pybot.state import memory\ndef main():\n    memory["x"] = random.randint(1, 5)\n    for i in range(100):\n        for j in range(150):\n            pass\n    return None\n',
      },
      {
        kind: 'MemoryTypeError',
        source:
          'import random\nfrom pybot.state import memory\ndef main():\n    memory["x"] = random.randint(1, 5)\n    memory["bad"] = (1, 2)\n    return None\n',
      },
      {
        kind: 'ReturnTypeError',
        source:
          'import random\nfrom pybot.state import memory\ndef main():\n    memory["x"] = random.randint(1, 5)\n    return 42\n',
      },
      {
        kind: 'CommandRejected',
        source:
          'import random\nfrom pybot.state import memory\nfrom pybot.commands import warp\ndef main():\n    memory["x"] = random.randint(1, 5)\n    return warp()\n',
      },
    ];
    const noRoute = make({ gamePhase: 'STAR_SYSTEM_HUB', activeRoute: [], elapsedSeconds: 5 });
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1000 }),
        fc.constantFrom(...faultingScripts),
        fc.integer({ min: 0, max: 20 }),
        (seed, script, initialVal) => {
          const initial = activeBot(seed, { keep: initialVal });
          const res = step(noRoute, initial, makeDeps(script.source));
          expect(res.pybot.mode).toBe('FAULT');
          expect(res.pybot.fault?.kind).toBe(script.kind);
          expect(res.pybot.memory).toEqual(initial.memory);
          expect(res.pybot.rng).toEqual(initial.rng);
          expect(drawUint32(res.pybot.rng).value).toBe(drawUint32(initial.rng).value);
        }
      ),
      { numRuns: 30 }
    );
  });
});
