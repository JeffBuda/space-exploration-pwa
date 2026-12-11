import { describe, expect, it } from 'vitest';
import type { GamePhase } from './gameStateMachine.types';
import { canEngageWarp } from './actionRules';

const PHASES: readonly GamePhase[] = [
  'INSTALL_GATE',
  'STAR_SYSTEM_HUB',
  'SPACEPORT_WELCOME',
  'SPACEPORT_MARKET',
  'SPACEPORT_JOB_BOARD',
  'IN_TRANSIT',
  'PIRATE_LOSS',
  'ORBITING_BODY',
  'LANDING_APPROACH',
  'MINIGAME',
  'LANDED_MINING',
  'CODEX_VICTORY',
];

describe('actionRules', () => {
  it('allows warp only from a star system hub or spaceport', () => {
    const allowed = PHASES.filter(canEngageWarp);
    expect(allowed).toEqual(['STAR_SYSTEM_HUB', 'SPACEPORT_WELCOME']);
  });
});
