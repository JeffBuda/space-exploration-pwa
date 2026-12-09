/**
 * Intent ledger contract (ARC-006, INT-001, INT-002).
 *
 * Exhaustiveness is enforced at compile time by `Record<GameAction['type'], ...>`.
 * These tests pin the classification and exercise each guard and plan.
 */

import { describe, expect, it } from 'vitest';
import { INTENT_LEDGER } from './ledger';
import { ledgerIntents, ledgerKeysWithStatus } from './ledgerView';
import type { GamePhase } from '@/engine/gameStateMachine.types';
import type { Intent, Observation } from './types';

const MISSING = [
  'ACCEPT_CONTRACT',
  'ACKNOWLEDGE_PIRATE_LOSS',
  'COMPLETE_INSTALL',
  'CONTINUE_ENDLESS_MODE',
  'ENTER_JOB_BOARD',
  'MINIGAME_ASSIST',
  'RESET_NEW_RUN',
  'TIME_SKIP_CLICK',
];

const INTERNAL = [
  'DEBUG_SET_CREDITS',
  'DEBUG_SET_ENERGY',
  'MINIGAME_SUBMIT',
  'PIRATE_BREACH',
  'TICK',
  'TOGGLE_DEBUG_CONSOLE',
  'TOGGLE_SYSTEM_MENU',
  'TRIGGER_PIRATE_AMBUSH',
];

function baseState(): Observation {
  return {
    gamePhase: 'STAR_SYSTEM_HUB',
    credits: 100,
    currentEnergy: 50,
    maxEnergy: 100,
    currentLocationId: 'sol',
    lastSpaceportSystemId: 'sol',
    activeRoute: ['alpha'],
    activeHop: null,
    selectedBodyId: null,
    scannedBodyIds: [],
    scannedSystemIds: [],
    revealedNodeIds: ['sol'],
    probes: { recon: 2, survey: 0 },
    activeProbes: [],
    cargo: {},
    discoveredElementIds: [],
    activeContracts: [],
    recentExpiredContracts: [],
    latestRetiredProbeNotice: null,
    elapsedSeconds: 0,
    miningElement: null,
    descentRemainingSeconds: 0,
    scanRemainingSeconds: 0,
  };
}

function intentOf(key: string): Intent {
  const found = ledgerIntents().find((entry) => entry.key === key);
  if (!found) throw new Error(`no intent for ${key}`);
  return found.intent;
}

describe('INTENT_LEDGER classification', () => {
  it('lists the player actions that still need an intent', () => {
    expect([...ledgerKeysWithStatus('missing')].sort()).toEqual(MISSING);
  });

  it('lists the actions that are never a player command', () => {
    expect([...ledgerKeysWithStatus('internal')].sort()).toEqual(INTERNAL);
  });

  it('keeps every minigame and debug action out of the intent set (MGM-002, MGM-007)', () => {
    const guarded = Object.keys(INTENT_LEDGER).filter(
      (key) => key.startsWith('DEBUG_') || key.startsWith('MINIGAME_')
    );
    const intentKeys = new Set(ledgerIntents().map(({ key }) => key));
    expect(guarded.filter((key) => intentKeys.has(key))).toEqual([]);
    expect(INTENT_LEDGER.MINIGAME_SUBMIT).toBe('internal');
  });

  it('classifies all 45 actions', () => {
    expect(ledgerIntents().length + MISSING.length + INTERNAL.length).toBe(
      Object.keys(INTENT_LEDGER).length
    );
  });
});

describe('INTENT_LEDGER entries', () => {
  it('gives each intent a unique name', () => {
    const names = ledgerIntents().map(({ intent }) => intent.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('never speaks a raw id, and never leaves a dangling gap', () => {
    const ids = {
      bodyId: 'sys-004',
      nodeId: 'sys-004',
      slotId: 'slot-001',
      frontierNodeId: 'sys-009',
    };
    for (const { key, intent } of ledgerIntents()) {
      const spoken = intent.speechTemplate(ids).text;
      expect(spoken, key).toMatch(/\S/);
      expect(spoken, key).not.toMatch(/\d{3}/);
      expect(spoken, key).not.toMatch(/\s[.,]/);
    }
  });

  it('plans only its own action, and nothing without its arguments', () => {
    for (const { key, intent } of ledgerIntents()) {
      for (const action of intent.plan(baseState(), {})) expect(action.type).toBe(key);
    }
  });

  it('labels the spent resource: warp and probe launch confirm (D-024)', () => {
    expect(intentOf('ENGAGE_WARP').risk).toBe('spend');
    expect(intentOf('LAUNCH_PROBE').risk).toBe('spend');
    expect(intentOf('CANCEL_HOP').risk).toBe('risky');
  });
});

describe('intent guards and plans', () => {
  it('SELECT_BODY needs a target and a hub', () => {
    const entry = intentOf('SELECT_BODY');
    expect(entry.legal(baseState())).toBe(true);
    expect(entry.plan(baseState(), { bodyId: 'sol' })).toEqual([
      { type: 'SELECT_BODY', payload: { bodyId: 'sol' } },
    ]);
    expect(entry.plan(baseState(), {})).toEqual([]);
    expect(entry.legal({ ...baseState(), gamePhase: 'IN_TRANSIT' })).toBe(false);
  });

  it('ENGAGE_WARP is legal from hub or welcome and needs a real first-leg cost', () => {
    const entry = intentOf('ENGAGE_WARP');
    expect(entry.legal(baseState())).toBe(true);
    expect(entry.legal({ ...baseState(), gamePhase: 'SPACEPORT_WELCOME' })).toBe(true);
    expect(entry.legal({ ...baseState(), gamePhase: 'IN_TRANSIT' })).toBe(false);
    expect(entry.plan(baseState(), {})).toEqual([]);
    expect(entry.plan(baseState(), { firstLegEnergyCost: 0, firstLegSeconds: 30 })).toEqual([]);
    expect(entry.plan(baseState(), { firstLegEnergyCost: 5, firstLegSeconds: 30 })).toEqual([
      { type: 'ENGAGE_WARP', payload: { firstLegEnergyCost: 5, firstLegSeconds: 30 } },
    ]);
  });

  it('ENTER_SPACEPORT runs only when the caller confirms a spaceport', () => {
    const entry = intentOf('ENTER_SPACEPORT');
    expect(entry.plan(baseState(), {})).toEqual([]);
    expect(entry.plan(baseState(), { hasSpaceport: false })).toEqual([]);
    expect(entry.plan(baseState(), { hasSpaceport: true })).toEqual([
      { type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } },
    ]);
  });

  it('EXECUTE_TRADE needs complete args and speaks the direction and quantity', () => {
    const entry = intentOf('EXECUTE_TRADE');
    expect(entry.plan(baseState(), {})).toEqual([]);
    expect(
      entry.plan(baseState(), {
        symbol: 'Fe',
        quantity: 3,
        direction: 'SIDEWAYS',
        price: 10,
        atomicNumber: 26,
      })
    ).toEqual([]);
    const args = { symbol: 'Fe', quantity: 3, direction: 'BUY', price: 10, atomicNumber: 26 };
    expect(entry.plan(baseState(), args)).toEqual([
      {
        type: 'EXECUTE_TRADE',
        payload: { direction: 'BUY', symbol: 'Fe', quantity: 3, price: 10, atomicNumber: 26 },
      },
    ]);
    expect(entry.speechTemplate(args).text).toBe('Buy 3 Fe.');
    expect(entry.speechTemplate({ ...args, direction: 'SELL' }).text).toBe('Sell 3 Fe.');
  });

  it('speaks a label when the caller supplies one', () => {
    expect(intentOf('SELECT_BODY').speechTemplate({ label: 'Kepler b' }).text).toBe(
      'Orbit Kepler b.'
    );
  });

  it('BUY_PROBE and LAUNCH_PROBE need valid tier and direction', () => {
    const buy = intentOf('BUY_PROBE');
    expect(buy.plan(baseState(), { tierId: 'recon' })).toEqual([
      { type: 'BUY_PROBE', payload: { tierId: 'recon' } },
    ]);
    expect(buy.plan(baseState(), { tierId: 'nope' })).toEqual([]);
    const launch = intentOf('LAUNCH_PROBE');
    expect(launch.plan(baseState(), { tierId: 'survey', direction: 'N' })).toEqual([
      { type: 'LAUNCH_PROBE', payload: { tierId: 'survey', direction: 'N' } },
    ]);
    expect(launch.plan(baseState(), { tierId: 'recon', direction: 'X' })).toEqual([]);
  });

  it('ADVANCE_MINING needs a selected element', () => {
    const entry = intentOf('ADVANCE_MINING');
    const landed: Observation = { ...baseState(), gamePhase: 'LANDED_MINING', miningElement: 'Fe' };
    expect(entry.legal(landed)).toBe(true);
    expect(entry.legal(baseState())).toBe(false);
    expect(entry.plan(landed, { elementSymbol: 'Fe', units: 2, atomicNumber: 26 })).toEqual([
      { type: 'ADVANCE_MINING', payload: { elementSymbol: 'Fe', units: 2, atomicNumber: 26 } },
    ]);
    expect(entry.plan(baseState(), {})).toEqual([]);
  });
});

const ALL_PHASES: readonly GamePhase[] = [
  'INSTALL_GATE',
  'STAR_SYSTEM_HUB',
  'SPACEPORT_WELCOME',
  'SPACEPORT_MARKET',
  'SPACEPORT_JOB_BOARD',
  'IN_TRANSIT',
  'PIRATE_ENCOUNTER',
  'PIRATE_LOSS',
  'ORBITING_BODY',
  'LANDING_APPROACH',
  'MINING_PROBE_LANDER',
  'LANDED_MINING',
  'CODEX_VICTORY',
];

const PHASE_GUARDS: Readonly<Record<string, readonly GamePhase[]>> = {
  SELECT_BODY: ['STAR_SYSTEM_HUB'],
  ENTER_SPACEPORT: ['STAR_SYSTEM_HUB'],
  ENGAGE_WARP: ['STAR_SYSTEM_HUB', 'SPACEPORT_WELCOME'],
  ENTER_MARKET: ['SPACEPORT_WELCOME'],
  UNDOCK_TO_ORBIT: ['SPACEPORT_WELCOME'],
  LEAVE_MARKET: ['SPACEPORT_MARKET'],
  LEAVE_JOB_BOARD: ['SPACEPORT_JOB_BOARD'],
  EXECUTE_TRADE: ['SPACEPORT_MARKET'],
  BUY_PROBE: ['SPACEPORT_MARKET'],
  SCAN_CURRENT_SYSTEM: ['STAR_SYSTEM_HUB', 'SPACEPORT_WELCOME'],
  START_OR_ADVANCE_SCAN: ['ORBITING_BODY'],
  BACK_TO_SYSTEM: ['ORBITING_BODY'],
  ADVANCE_LANDING: ['LANDING_APPROACH'],
  ABORT_LANDING: ['LANDING_APPROACH'],
  TAKE_OFF: ['LANDED_MINING'],
};

const UNGUARDED_FOR_NOW = [
  'PLOT_ROUTE_NODE',
  'TAP_ROUTE_NODE',
  'CLEAR_ROUTE',
  'SAVE_ROUTE_SLOT',
  'LOAD_ROUTE_SLOT',
  'CHART_FRONTIER_EDGE',
  'LAUNCH_PROBE',
];

describe('phase guards', () => {
  it('allows each phase-gated intent in exactly its phases', () => {
    for (const [key, phases] of Object.entries(PHASE_GUARDS)) {
      const legalIn = ALL_PHASES.filter((gamePhase) =>
        intentOf(key).legal({ ...baseState(), gamePhase })
      );
      expect(legalIn, key).toEqual(ALL_PHASES.filter((phase) => phases.includes(phase)));
    }
  });

  it('has no phase guard yet on route and probe intents (W6 narrows them with observe)', () => {
    for (const key of UNGUARDED_FOR_NOW) {
      const legalIn = ALL_PHASES.filter((gamePhase) =>
        intentOf(key).legal({ ...baseState(), gamePhase })
      );
      expect(legalIn, key).toEqual(ALL_PHASES);
    }
  });

  it('guards contract and notice intents on the data they act on', () => {
    expect(intentOf('COMPLETE_CONTRACT').legal(baseState())).toBe(false);
    expect(intentOf('DISMISS_EXPIRED_CONTRACT_NOTICE').legal(baseState())).toBe(false);
    expect(intentOf('DISMISS_PROBE_NOTICE').legal(baseState())).toBe(false);
    const hopping: Observation = {
      ...baseState(),
      gamePhase: 'IN_TRANSIT',
      activeHop: { fromNodeId: 'a', toNodeId: 'b', remainingSeconds: 5, energyCost: 3 },
    };
    expect(intentOf('CANCEL_HOP').legal(hopping)).toBe(true);
    expect(intentOf('CANCEL_HOP').legal({ ...hopping, activeHop: null })).toBe(false);
    const orbiting: Observation = { ...baseState(), gamePhase: 'ORBITING_BODY' };
    expect(intentOf('APPROACH_LANDING').legal(orbiting)).toBe(false);
    expect(intentOf('APPROACH_LANDING').legal({ ...orbiting, selectedBodyId: 'b1' })).toBe(true);
    const landed: Observation = { ...baseState(), gamePhase: 'LANDED_MINING' };
    expect(intentOf('SELECT_MINING_ELEMENT').legal(landed)).toBe(true);
    expect(intentOf('SELECT_MINING_ELEMENT').legal({ ...landed, miningElement: 'Fe' })).toBe(false);
  });
});
