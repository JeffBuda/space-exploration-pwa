import type { GamePhase } from '@/engine/gameStateMachine.types';

/** What happens in the real game while PyBot is halted (SPEC.md section 6). */
export type SafeIdleBehavior =
  'BILLING_CONTINUES' | 'HOP_COMPLETES' | 'MINING_CONTINUES' | 'WAIT_FOR_PLAYER' | 'TERMINAL';

export interface SafeIdleRule {
  readonly phase: GamePhase;
  readonly behavior: SafeIdleBehavior;
  readonly ticksAdvanceClock: boolean;
  readonly summary: string;
}

/**
 * Complete safe-idle table as data, covering every `GamePhase` (SPEC.md section 6, PB-149).
 */
export const SAFE_IDLE_TABLE: Readonly<Record<GamePhase, SafeIdleRule>> = Object.freeze({
  INSTALL_GATE: {
    phase: 'INSTALL_GATE',
    behavior: 'WAIT_FOR_PLAYER',
    ticksAdvanceClock: false,
    summary: 'Install gate waits for the player; PyBot stays idle.',
  },
  STAR_SYSTEM_HUB: {
    phase: 'STAR_SYSTEM_HUB',
    behavior: 'BILLING_CONTINUES',
    ticksAdvanceClock: true,
    summary: 'Ship stays in system; hourly maintenance and loan payments keep billing.',
  },
  SPACEPORT_WELCOME: {
    phase: 'SPACEPORT_WELCOME',
    behavior: 'BILLING_CONTINUES',
    ticksAdvanceClock: true,
    summary: 'Ship stays docked; hourly maintenance and loan payments keep billing.',
  },
  SPACEPORT_MARKET: {
    phase: 'SPACEPORT_MARKET',
    behavior: 'BILLING_CONTINUES',
    ticksAdvanceClock: true,
    summary: 'Ship stays at the market; hourly maintenance and loan payments keep billing.',
  },
  SPACEPORT_JOB_BOARD: {
    phase: 'SPACEPORT_JOB_BOARD',
    behavior: 'BILLING_CONTINUES',
    ticksAdvanceClock: true,
    summary: 'Ship stays at the job board; hourly maintenance and loan payments keep billing.',
  },
  SPACEPORT_BANK: {
    phase: 'SPACEPORT_BANK',
    behavior: 'BILLING_CONTINUES',
    ticksAdvanceClock: true,
    summary: 'Ship stays at the bank; hourly maintenance and loan payments keep billing.',
  },
  ORBITING_BODY: {
    phase: 'ORBITING_BODY',
    behavior: 'BILLING_CONTINUES',
    ticksAdvanceClock: true,
    summary: 'Ship stays in orbit; hourly maintenance and loan payments keep billing.',
  },
  IN_TRANSIT: {
    phase: 'IN_TRANSIT',
    behavior: 'HOP_COMPLETES',
    ticksAdvanceClock: true,
    summary: 'The active hop completes on the clock; the ship arrives and waits.',
  },
  LANDED_MINING: {
    phase: 'LANDED_MINING',
    behavior: 'MINING_CONTINUES',
    ticksAdvanceClock: true,
    summary: 'Mining continues and cargo accrues until the player or PyBot acts.',
  },
  MINIGAME: {
    phase: 'MINIGAME',
    behavior: 'WAIT_FOR_PLAYER',
    ticksAdvanceClock: false,
    summary: 'Active minigame or pending result waits with no timeout.',
  },
  PIRATE_LOSS: {
    phase: 'PIRATE_LOSS',
    behavior: 'WAIT_FOR_PLAYER',
    ticksAdvanceClock: false,
    summary: 'Pirate toll waits for acknowledgement with no timeout.',
  },
  END_GAME: {
    phase: 'END_GAME',
    behavior: 'TERMINAL',
    ticksAdvanceClock: false,
    summary: 'Terminal phase; PyBot transitions to ENDED.',
  },
});

/** Look up the safe-idle contract for a game phase. */
export function safeIdleRuleFor(phase: GamePhase): SafeIdleRule {
  return SAFE_IDLE_TABLE[phase];
}
