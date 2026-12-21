import { describe, expect, it } from 'vitest';
import { SECONDS_PER_HOUR } from '@/engine/constants';
import type { GamePhase, GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { make, PHASE_STATES } from '@/test/phaseStates';
import { tickFor } from '@/test/warpAction';
import { SAFE_IDLE_TABLE, safeIdleRuleFor } from './safeIdle';

const ALL_PHASES: readonly GamePhase[] = [
  'INSTALL_GATE',
  'STAR_SYSTEM_HUB',
  'SPACEPORT_WELCOME',
  'SPACEPORT_MARKET',
  'SPACEPORT_JOB_BOARD',
  'SPACEPORT_BANK',
  'IN_TRANSIT',
  'PIRATE_LOSS',
  'ORBITING_BODY',
  'MINIGAME',
  'LANDED_MINING',
  'END_GAME',
];

describe('SAFE_IDLE_TABLE (SPEC.md §6)', () => {
  it('covers every GamePhase', () => {
    expect(Object.keys(SAFE_IDLE_TABLE).sort()).toEqual([...ALL_PHASES].sort());
    ALL_PHASES.forEach((phase) => {
      expect(safeIdleRuleFor(phase)).toBe(SAFE_IDLE_TABLE[phase]);
    });
  });

  it('keeps billing maintenance in hub/port/orbit phases', () => {
    const phases: readonly GamePhase[] = [
      'STAR_SYSTEM_HUB',
      'SPACEPORT_WELCOME',
      'SPACEPORT_MARKET',
      'SPACEPORT_JOB_BOARD',
      'SPACEPORT_BANK',
      'ORBITING_BODY',
    ];
    phases.forEach((phase) => {
      const before = make({ gamePhase: phase, credits: 500 });
      const after = gameReducer(before, tickFor(SECONDS_PER_HOUR));
      expect(after.credits).toBeLessThan(before.credits);
      expect(after.gamePhase).toBe(phase);
    });
  });

  it('completes the active hop in IN_TRANSIT', () => {
    const start: GameState = {
      ...PHASE_STATES.IN_TRANSIT,
      ambushTriggeredThisLeg: true,
    };
    const hop = start.activeHop;
    expect(hop).not.toBeNull();
    const after = gameReducer(start, tickFor((hop?.remainingSeconds ?? 0) + 1));
    expect(after.activeHop).toBeNull();
    expect(after.currentLocationId).toBe(hop?.toNodeId);
    expect(['STAR_SYSTEM_HUB', 'SPACEPORT_WELCOME']).toContain(after.gamePhase);
  });

  it('continues mining in LANDED_MINING', () => {
    const before = PHASE_STATES.LANDED_MINING;
    const after = gameReducer(before, tickFor(600));
    const totalBefore = Object.values(before.cargo).reduce((a, b) => a + b, 0);
    const totalAfter = Object.values(after.cargo).reduce((a, b) => a + b, 0);
    expect(totalAfter).toBeGreaterThan(totalBefore);
  });

  it('waits without timeout in MINIGAME and PIRATE_LOSS', () => {
    const mgAfter = gameReducer(PHASE_STATES.MINIGAME, tickFor(3600));
    expect(mgAfter.gamePhase).toBe('MINIGAME');
    expect(mgAfter.minigames.active).toEqual(PHASE_STATES.MINIGAME.minigames.active);

    const pendingState: GameState = {
      ...PHASE_STATES.MINIGAME,
      minigames: {
        ...PHASE_STATES.MINIGAME.minigames,
        pendingResult: {
          result: { kind: 'SIGNAL_JAMMER', context: 'c', won: true, finalMode: 'WON' },
          outcome: {},
        },
      },
    };
    const pendingAfter = gameReducer(pendingState, tickFor(3600));
    expect(pendingAfter.gamePhase).toBe('MINIGAME');
    expect(pendingAfter.minigames.pendingResult).toEqual(pendingState.minigames.pendingResult);

    const lossAfter = gameReducer(PHASE_STATES.PIRATE_LOSS, tickFor(3600));
    expect(lossAfter.gamePhase).toBe('PIRATE_LOSS');
  });

  it('keeps END_GAME and INSTALL_GATE phases intact on ticks', () => {
    expect(gameReducer(PHASE_STATES.END_GAME, tickFor(60)).gamePhase).toBe('END_GAME');
    expect(gameReducer(PHASE_STATES.INSTALL_GATE, tickFor(60)).gamePhase).toBe('INSTALL_GATE');
  });
});
