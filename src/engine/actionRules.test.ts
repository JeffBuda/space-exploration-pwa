import { describe, expect, it } from 'vitest';
import type { GamePhase } from './gameStateMachine.types';
import { canDepart, canEngageWarp, departureActions } from './actionRules';

const PHASES: readonly GamePhase[] = [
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

describe('actionRules', () => {
  it('allows warp only from a star system hub or spaceport', () => {
    const allowed = PHASES.filter(canEngageWarp);
    expect(allowed).toEqual(['STAR_SYSTEM_HUB', 'SPACEPORT_WELCOME']);
  });

  it('leaves warp-ready places with no steps and every other leavable place with the steps out', () => {
    const steps = (gamePhase: GamePhase, colonyEstablishments = []) =>
      departureActions({ gamePhase, colonyEstablishments })?.map((action) => action.type);
    expect(steps('STAR_SYSTEM_HUB')).toEqual([]);
    expect(steps('SPACEPORT_WELCOME')).toEqual([]);
    expect(steps('SPACEPORT_MARKET')).toEqual(['LEAVE_MARKET']);
    expect(steps('SPACEPORT_JOB_BOARD')).toEqual(['LEAVE_JOB_BOARD']);
    expect(steps('SPACEPORT_BANK')).toEqual(['LEAVE_BANK']);
    expect(steps('ORBITING_BODY')).toEqual(['BACK_TO_SYSTEM']);
    expect(steps('LANDED_MINING')).toEqual(['TAKE_OFF', 'BACK_TO_SYSTEM']);
  });

  it('cannot depart in flight, ambushed, in a minigame, at the gate or after the end', () => {
    for (const gamePhase of [
      'IN_TRANSIT',
      'PIRATE_LOSS',
      'MINIGAME',
      'INSTALL_GATE',
      'END_GAME',
    ] as const) {
      expect(canDepart({ gamePhase, colonyEstablishments: [] })).toBe(false);
    }
  });

  it('will not take off from a landing while a colony build would forfeit its progress', () => {
    const building = { bodyId: 'b', progressSeconds: 10, establishedAtElapsedSeconds: 0 };
    expect(canDepart({ gamePhase: 'LANDED_MINING', colonyEstablishments: [building] })).toBe(false);
    expect(canDepart({ gamePhase: 'ORBITING_BODY', colonyEstablishments: [building] })).toBe(true);
  });
});
