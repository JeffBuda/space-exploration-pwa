import { describe, expect, it } from 'vitest';
import { TICK_CADENCE_MS } from './constants';
import { createInitialGameState } from './gameStateMachine';
import type { GamePhase } from './gameStateMachine.types';
import { tickCadenceMs } from './tickCadence';

const stateIn = (gamePhase: GamePhase, scanRemainingSeconds = 0) => ({
  ...createInitialGameState('cadence-seed'),
  gamePhase,
  scanRemainingSeconds,
});

describe('tickCadenceMs', () => {
  it.each<[GamePhase, number]>([
    ['INSTALL_GATE', TICK_CADENCE_MS.IDLE],
    ['STAR_SYSTEM_HUB', TICK_CADENCE_MS.IDLE],
    ['SPACEPORT_WELCOME', TICK_CADENCE_MS.IDLE],
    ['SPACEPORT_MARKET', TICK_CADENCE_MS.IDLE],
    ['SPACEPORT_JOB_BOARD', TICK_CADENCE_MS.IDLE],
    ['PIRATE_LOSS', TICK_CADENCE_MS.IDLE],
    ['UNSAFE_RECOVERY', TICK_CADENCE_MS.IDLE],
    ['CODEX_VICTORY', TICK_CADENCE_MS.IDLE],
    ['IN_TRANSIT', TICK_CADENCE_MS.TIMED],
    ['LANDING_APPROACH', TICK_CADENCE_MS.TIMED],
    ['LANDED_MINING', TICK_CADENCE_MS.TIMED],
    ['PIRATE_ENCOUNTER', TICK_CADENCE_MS.REFLEX],
  ])('%s ticks every %i ms', (phase, expected) => {
    expect(tickCadenceMs(stateIn(phase))).toBe(expected);
  });

  it('ticks fast only while a scan is running in orbit', () => {
    expect(tickCadenceMs(stateIn('ORBITING_BODY', 12))).toBe(TICK_CADENCE_MS.TIMED);
    expect(tickCadenceMs(stateIn('ORBITING_BODY', 0))).toBe(TICK_CADENCE_MS.IDLE);
  });

  it('orders the intervals from reflex to idle', () => {
    expect(TICK_CADENCE_MS.REFLEX).toBeLessThan(TICK_CADENCE_MS.TIMED);
    expect(TICK_CADENCE_MS.TIMED).toBeLessThan(TICK_CADENCE_MS.IDLE);
  });
});
