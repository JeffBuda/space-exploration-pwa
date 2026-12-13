/**
 * Undocking from a spaceport is gated, on about half of attempts (seeded per attempt),
 * by the game answering `SPACEPORT_UNDOCK`. A win completes the undock to the system
 * hub; a loss — played or by d100 assist — leaves the ship in the port.
 */
import { describe, expect, it } from 'vitest';
import { createGameReducer, createInitialGameState, type GameState } from './gameStateMachine';
import { registryOf } from './engineEnv';
import { isUndockGateTriggered } from './gameStateMachine.minigames';
import { MINIGAME_DEFS } from '@/minigames';
import { deepFreeze } from '@/test/deepFreeze';
import { gameReducer } from '@/game/gameReducer';

const SEED = 'undock-gate-seed';
const COUNTER = 'PASSWORD_HAXR::sol';
const BINDING = MINIGAME_DEFS.PASSWORD_HAXR;

const BASE = createInitialGameState(SEED);

/** A docked state whose next undock is attempt `used + 1` at Sol. */
function docked(used = 0): GameState {
  return {
    ...BASE,
    gamePhase: 'SPACEPORT_WELCOME',
    minigames: { ...BASE.minigames, attempts: used > 0 ? { [COUNTER]: used } : {} },
  };
}

/** The first `used` count whose next undock attempt has the wanted gate (and assist) outcome. */
function findUsed(want: { triggered: boolean; assist?: boolean }): number {
  for (let used = 0; used < 500; used += 1) {
    if (isUndockGateTriggered(docked(used), used + 1) !== want.triggered) continue;
    if (want.assist === undefined) return used;
    const key = `${SEED}::PASSWORD_HAXR::sol::${String(used + 1)}`;
    if (BINDING.assistRoll(key).succeeded === want.assist) return used;
  }
  throw new Error(`no undock attempt in 500 for ${JSON.stringify(want)}`);
}

const undock = (state: GameState): GameState =>
  gameReducer(deepFreeze(state), { type: 'UNDOCK_TO_ORBIT' });

const ack = (state: GameState): GameState =>
  gameReducer(state, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });

describe('undock password gate', () => {
  it('triggers on about half of attempts, deterministically', () => {
    const attempts = Array.from({ length: 200 }, (_, i) => i + 1);
    const triggered = attempts.filter((attempt) => isUndockGateTriggered(docked(), attempt));
    expect(triggered.length).toBeGreaterThan(70);
    expect(triggered.length).toBeLessThan(130);
    expect(attempts.filter((attempt) => isUndockGateTriggered(docked(), attempt))).toEqual(
      triggered
    );
  });

  it('undocks straight to the hub when the attempt is not gated, burning no attempt', () => {
    const used = findUsed({ triggered: false });
    const next = undock(docked(used));
    expect(next.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(next.minigames.active).toBeNull();
    expect(next.minigames.attempts).toEqual(docked(used).minigames.attempts);
  });

  it('starts the password run when gated, keyed to seed, port and attempt', () => {
    const used = findUsed({ triggered: true });
    const next = undock(docked(used));
    expect(next.gamePhase).toBe('MINIGAME');
    expect(next.minigames.active?.kind).toBe('PASSWORD_HAXR');
    expect(next.minigames.active?.attempt).toBe(used + 1);
    expect(next.minigames.active?.key).toBe(`${SEED}::PASSWORD_HAXR::sol::${String(used + 1)}`);
    expect(next.minigames.attempts).toEqual({ [COUNTER]: used + 1 });
  });

  it('a winning log completes the undock to the system hub', () => {
    const gated = undock(docked(findUsed({ triggered: true })));
    const active = gated.minigames.active;
    if (!active) throw new Error('expected an active password run');
    const log = BINDING.solve(active.key, active);
    const won = ack(gameReducer(deepFreeze(gated), { type: 'MINIGAME_SUBMIT', payload: { log } }));
    expect(won.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(won.minigames.active).toBeNull();
    expect(won.minigames.lastResult?.won).toBe(true);
  });

  it('a played loss (idle log expires) blocks the undock and returns to the port', () => {
    const gated = undock(docked(findUsed({ triggered: true })));
    const lost = ack(
      gameReducer(deepFreeze(gated), {
        type: 'MINIGAME_SUBMIT',
        payload: { log: { steps: BINDING.maxSteps, events: [] } },
      })
    );
    expect(lost.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(lost.minigames.active).toBeNull();
    expect(lost.minigames.lastResult?.won).toBe(false);
    // Deny only: nothing else was spent to learn the hatch stays shut.
    expect(lost.credits).toBe(gated.credits);
    expect(lost.currentEnergy).toBe(gated.currentEnergy);
    expect(lost.elapsedSeconds).toBe(gated.elapsedSeconds);
  });

  it('a winning d100 assist completes the undock; a losing one stays docked', () => {
    const assistWins = undock(docked(findUsed({ triggered: true, assist: true })));
    const won = ack(gameReducer(deepFreeze(assistWins), { type: 'MINIGAME_ASSIST' }));
    expect(won.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(won.minigames.lastAssist?.succeeded).toBe(true);

    const assistLoses = undock(docked(findUsed({ triggered: true, assist: false })));
    const lost = ack(gameReducer(deepFreeze(assistLoses), { type: 'MINIGAME_ASSIST' }));
    expect(lost.gamePhase).toBe('SPACEPORT_WELCOME');
    expect(lost.minigames.lastAssist?.succeeded).toBe(false);
  });

  it('aborting the run also leaves the ship docked', () => {
    const gated = undock(docked(findUsed({ triggered: true })));
    const aborted = ack(gameReducer(deepFreeze(gated), { type: 'MINIGAME_ABORT' }));
    expect(aborted.gamePhase).toBe('SPACEPORT_WELCOME');
  });

  it('a failed retry burns the attempt, so the next undock re-rolls as a new attempt', () => {
    const used = findUsed({ triggered: true });
    const gated = undock(docked(used));
    const back = ack(gameReducer(deepFreeze(gated), { type: 'MINIGAME_ABORT' }));
    expect(back.minigames.attempts).toEqual({ [COUNTER]: used + 1 });
    const retry = undock(back);
    const expectGate = isUndockGateTriggered(back, used + 2);
    expect(retry.gamePhase).toBe(expectGate ? 'MINIGAME' : 'STAR_SYSTEM_HUB');
    if (expectGate) expect(retry.minigames.active?.attempt).toBe(used + 2);
  });

  it('undocks directly when the registry has no game for the trigger', () => {
    const bare = createGameReducer({ minigames: registryOf({}) });
    const state = docked(findUsed({ triggered: true }));
    expect(bare(deepFreeze(state), { type: 'UNDOCK_TO_ORBIT' }).gamePhase).toBe('STAR_SYSTEM_HUB');
  });

  it('only gates a real departure from the spaceport welcome', () => {
    const hub = { ...docked(findUsed({ triggered: true })), gamePhase: 'STAR_SYSTEM_HUB' as const };
    const next = undock(hub);
    expect(next.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(next.minigames.active).toBeNull();
  });
});
