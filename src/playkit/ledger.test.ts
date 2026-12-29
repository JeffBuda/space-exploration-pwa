/**
 * Intent ledger contract (ARC-006, INT-001, INT-002, INT-004).
 *
 * Exhaustiveness is enforced at compile time by `Record<GameAction['type'], ...>`.
 * These tests pin the classification and exercise each guard and plan.
 */

import { describe, expect, it } from 'vitest';
import type { GamePhase } from '@/engine/gameStateMachine.types';
import { baseObservation } from '@/test/observation';
import { INTENT_LEDGER } from './ledger';
import { ledgerIntents, ledgerKeysWithStatus, legalIntents } from './ledgerView';
import type { Intent, Observation, ObservedBody } from './types';

const INTERNAL = [
  'ABORT_LANDING',
  'DEBUG_MOVE_PLAYER',
  'DEBUG_NEW_RUN',
  'DEBUG_REMOVE',
  'DEBUG_RESET_MINIGAME_PARAMS',
  'DEBUG_REVEAL',
  'DEBUG_SET_BANKRUPTCY_LIMIT',
  'DEBUG_SET_CREDITS',
  'DEBUG_SET_ENERGY',
  'DEBUG_SET_MINIGAME_PARAM',
  'DEBUG_SKIP_TIME',
  'DEBUG_SPAWN',
  'DEBUG_START_MINIGAME',
  'DISMISS_FINANCIAL_ALERT',
  'HACK_BOT_ARM',
  'HACK_BOT_BREACH',
  'HACK_BOT_COPY_TO_NOTE',
  'HACK_BOT_PAUSE',
  'HACK_BOT_RESUME',
  'HACK_BOT_SET_SETTLEMENT',
  'MINIGAME_ABORT',
  'MINIGAME_ACKNOWLEDGE_RESULT',
  'MINIGAME_SUBMIT',
  'NOTE_CREATE',
  'NOTE_DELETE',
  'NOTE_UPDATE',
  'PROBE_CLEAR_FAULT',
  'PROBE_STEP',
  'PYBOT_ACTIVATE',
  'PYBOT_DEACTIVATE',
  'PYBOT_PATCH_MEMORY',
  'PYBOT_PAUSE',
  'PYBOT_RESET_MEMORY',
  'PYBOT_RESUME',
  'PYBOT_STEP',
  'RESET_TUTORIAL',
  'SET_TUTORIAL_ENABLED',
  'SET_TUTORIAL_SCREEN_UNDERSTOOD',
  'START_MINIGAME',
  'TICK',
  'TOGGLE_DEBUG_CONSOLE',
  'TOGGLE_SYSTEM_MENU',
  'TRIGGER_PIRATE_AMBUSH',
  'UPDATE_PROBE_SCRIPT',
];

const ALL_PHASES: readonly GamePhase[] = [
  'INSTALL_GATE',
  'STAR_SYSTEM_HUB',
  'SPACEPORT_WELCOME',
  'SPACEPORT_MARKET',
  'SPACEPORT_JOB_BOARD',
  'IN_TRANSIT',
  'MINIGAME',
  'PIRATE_LOSS',
  'ORBITING_BODY',
  'LANDED_MINING',
  'END_GAME',
];

const KEPLER: ObservedBody = {
  id: 'sol:p1',
  name: 'Kepler',
  kind: 'planet',
  scanned: true,
  minableElements: ['Fe', 'Cu'],
};

function intentOf(key: string): Intent {
  const found = ledgerIntents().find((entry) => entry.key === key);
  if (!found) throw new Error(`no intent for ${key}`);
  return found.intent;
}

function phasesWhereLegal(key: string, extra: Partial<Observation> = {}): GamePhase[] {
  return ALL_PHASES.filter((gamePhase) =>
    intentOf(key).legal(baseObservation({ gamePhase, ...extra }))
  );
}

describe('INTENT_LEDGER classification', () => {
  it('has no missing player action left (INT-004)', () => {
    expect(ledgerKeysWithStatus('missing')).toEqual([]);
  });

  it('lists the actions that are never a player command', () => {
    expect([...ledgerKeysWithStatus('internal')].sort()).toEqual(INTERNAL);
  });

  it('keeps timers, minigame submit, and debug out of the intent set (MGM-002, MGM-007)', () => {
    const guarded = Object.keys(INTENT_LEDGER).filter((key) =>
      /^(DEBUG_|MINIGAME_SUBMIT|TICK)/.test(key)
    );
    const intentKeys = new Set(ledgerIntents().map(({ key }) => key));
    expect(guarded.filter((key) => intentKeys.has(key))).toEqual([]);
  });

  it('keeps mining engine-driven: no intent can grant cargo without the timer', () => {
    expect('ADVANCE_MINING' in INTENT_LEDGER).toBe(false);
  });

  it('classifies all 86 actions', () => {
    expect(ledgerIntents().length + INTERNAL.length).toBe(Object.keys(INTENT_LEDGER).length);
    expect(Object.keys(INTENT_LEDGER)).toHaveLength(86);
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
      frontierNodeId: 'sys-009',
    };
    for (const { key, intent } of ledgerIntents()) {
      const spoken = intent.speechTemplate(ids).text;
      expect(spoken, key).toMatch(/\S/);
      expect(spoken, key).not.toMatch(/\d{3}/);
      expect(spoken, key).not.toMatch(/\s[.,]/);
    }
  });

  it('plans nothing without its arguments, and only its own action otherwise', () => {
    for (const { key, intent } of ledgerIntents()) {
      for (const action of intent.plan(baseObservation(), {})) expect(action.type).toBe(key);
    }
  });

  it('confirms what spends or risks something (D-024)', () => {
    expect(intentOf('ENGAGE_WARP').risk).toBe('spend');
    expect(intentOf('LAUNCH_PROBE').risk).toBe('spend');
    expect(intentOf('EXECUTE_TRADE').risk).toBe('spend');
    expect(intentOf('RESET_NEW_RUN').risk).toBe('risky');
    expect(intentOf('MINIGAME_ASSIST').risk).toBe('risky');
  });
});

describe('phase guards', () => {
  const table: Readonly<Record<string, readonly GamePhase[]>> = {
    ENTER_MARKET: ['SPACEPORT_WELCOME'],
    UNDOCK_TO_ORBIT: ['SPACEPORT_WELCOME'],
    ENTER_JOB_BOARD: ['SPACEPORT_WELCOME'],
    LEAVE_MARKET: ['SPACEPORT_MARKET'],
    LEAVE_JOB_BOARD: ['SPACEPORT_JOB_BOARD'],
    BUY_PROBE: ['SPACEPORT_MARKET'],
    BACK_TO_SYSTEM: ['ORBITING_BODY'],
    TAKE_OFF: ['LANDED_MINING'],
    COMPLETE_INSTALL: ['INSTALL_GATE'],
    ACKNOWLEDGE_PIRATE_LOSS: ['PIRATE_LOSS'],
    CONTINUE_ENDLESS_MODE: ['END_GAME'],
    RESET_NEW_RUN: ['END_GAME'],
  };

  it('allows each phase-gated intent in exactly its phases', () => {
    for (const [key, phases] of Object.entries(table)) {
      expect(phasesWhereLegal(key), key).toEqual(
        ALL_PHASES.filter((phase) => phases.includes(phase))
      );
    }
  });

  it('allows route and scan edits only in free flight', () => {
    const free: GamePhase[] = ['STAR_SYSTEM_HUB', 'SPACEPORT_WELCOME'];
    expect(phasesWhereLegal('PLOT_ROUTE_NODE')).toEqual(free);
    expect(phasesWhereLegal('TAP_ROUTE_NODE')).toEqual(free);
    expect(phasesWhereLegal('LOAD_ROUTE_SLOT', { savedCourse: ['alpha'] })).toEqual(free);
    expect(phasesWhereLegal('CHART_FRONTIER_EDGE')).toEqual(free);
    expect(phasesWhereLegal('SCAN_CURRENT_SYSTEM')).toEqual(free);
    expect(phasesWhereLegal('CLEAR_ROUTE', { activeRoute: ['alpha'] })).toEqual(free);
    expect(phasesWhereLegal('SAVE_ROUTE_SLOT', { activeRoute: ['alpha'] })).toEqual(free);
    expect(phasesWhereLegal('CLEAR_ROUTE')).toEqual([]);
  });

  it('guards on the data an intent acts on', () => {
    const leg = { toNodeId: 'alpha', energyCost: 5, durationSeconds: 30 };
    expect(phasesWhereLegal('ENGAGE_WARP', { firstLeg: leg })).toEqual([
      'STAR_SYSTEM_HUB',
      'SPACEPORT_WELCOME',
    ]);
    expect(phasesWhereLegal('ENGAGE_WARP')).toEqual([]);
    expect(phasesWhereLegal('ENGAGE_WARP', { firstLeg: leg, currentEnergy: 4 })).toEqual([]);
    expect(phasesWhereLegal('ENTER_SPACEPORT')).toEqual(['STAR_SYSTEM_HUB']);
    expect(phasesWhereLegal('ENTER_SPACEPORT', { systemHasSpaceport: false })).toEqual([]);
    expect(phasesWhereLegal('SCAN_CURRENT_SYSTEM', { scannedSystemIds: ['sol'] })).toEqual([]);
    expect(phasesWhereLegal('SCAN_CURRENT_SYSTEM', { currentEnergy: 0 })).toEqual([]);
    expect(phasesWhereLegal('LAUNCH_PROBE')).toEqual([]);
    expect(
      phasesWhereLegal('LAUNCH_PROBE', { probes: { recon_mk1: 1, recon_mk2: 0, recon_mk3: 0 } })
    ).toHaveLength(2);
  });

  it('lets time skip run only against a running timer', () => {
    expect(phasesWhereLegal('TIME_SKIP_CLICK')).toEqual(['LANDED_MINING']);
    const hop = { fromNodeId: 'a', toNodeId: 'b', remainingSeconds: 5, energyCost: 3 };
    expect(phasesWhereLegal('TIME_SKIP_CLICK', { activeHop: hop })).toContain('IN_TRANSIT');
    expect(intentOf('TIME_SKIP_CLICK').plan(baseObservation(), {})).toEqual([]);
  });

  it('lets the pirate and minigame outs run when a run is on', () => {
    expect(phasesWhereLegal('MINIGAME_ASSIST')).toEqual([]);
    expect(phasesWhereLegal('MINIGAME_ASSIST', { activeMinigame: 'SIGNAL_JAMMER' })).toHaveLength(
      ALL_PHASES.length
    );
    expect(phasesWhereLegal('PIRATE_BREACH')).toEqual(['MINIGAME']);
    expect(intentOf('MINIGAME_ASSIST').plan(baseObservation(), {})).toEqual([]);
  });

  it('guards contract and notice intents on the data they act on', () => {
    expect(intentOf('COMPLETE_CONTRACT').legal(baseObservation())).toBe(false);
    expect(intentOf('DISMISS_EXPIRED_CONTRACT_NOTICE').legal(baseObservation())).toBe(false);
    expect(intentOf('DISMISS_PROBE_NOTICE').legal(baseObservation())).toBe(false);
  });

  it('gates landing on the scan and the selected body', () => {
    const orbiting = baseObservation({ gamePhase: 'ORBITING_BODY', bodies: [KEPLER] });
    expect(intentOf('APPROACH_LANDING').legal(orbiting)).toBe(false);
    expect(intentOf('APPROACH_LANDING').legal({ ...orbiting, selectedBodyId: KEPLER.id })).toBe(
      true
    );
    const unscanned = {
      ...orbiting,
      selectedBodyId: KEPLER.id,
      bodies: [{ ...KEPLER, scanned: false }],
    };
    expect(intentOf('APPROACH_LANDING').legal(unscanned)).toBe(false);
    const flying = baseObservation({
      gamePhase: 'MINIGAME',
      activeMinigame: 'MINING_PROBE_LANDER',
    });
    expect(intentOf('APPROACH_LANDING').legal(flying)).toBe(false);
    expect(intentOf('APPROACH_LANDING').plan(flying, {})).toEqual([]);
  });

  it('lets orbit, scan, and pick start only where a body exists', () => {
    const hub = baseObservation({ bodies: [KEPLER] });
    expect(intentOf('SELECT_BODY').legal(hub)).toBe(true);
    expect(intentOf('SELECT_BODY').legal(baseObservation())).toBe(false);
    expect(intentOf('START_OR_ADVANCE_SCAN').legal(hub)).toBe(true);
    expect(intentOf('START_OR_ADVANCE_SCAN').legal(baseObservation())).toBe(false);
    const orbiting = { ...hub, gamePhase: 'ORBITING_BODY' as const };
    expect(intentOf('START_OR_ADVANCE_SCAN').legal(orbiting)).toBe(true);
    expect(intentOf('SELECT_BODY').legal(orbiting)).toBe(false);
  });
});

describe('plans use observed facts, not caller numbers', () => {
  it('SELECT_BODY and START_OR_ADVANCE_SCAN accept only a body of this system', () => {
    const hub = baseObservation({ bodies: [KEPLER] });
    expect(intentOf('SELECT_BODY').plan(hub, { bodyId: KEPLER.id })).toEqual([
      { type: 'SELECT_BODY', payload: { bodyId: KEPLER.id } },
    ]);
    expect(intentOf('SELECT_BODY').plan(hub, { bodyId: 'far:p9' })).toEqual([]);
    expect(intentOf('SELECT_BODY').plan(baseObservation({ gamePhase: 'IN_TRANSIT' }), {})).toEqual(
      []
    );
    expect(intentOf('START_OR_ADVANCE_SCAN').plan(hub, { bodyId: KEPLER.id })).toEqual([
      { type: 'START_OR_ADVANCE_SCAN', payload: { bodyId: KEPLER.id } },
    ]);
    expect(intentOf('SELECT_BODY').speechTemplate({ label: 'Kepler b' }).text).toBe(
      'Orbit Kepler b.'
    );
  });

  it('ENGAGE_WARP takes the first leg from the observation', () => {
    const entry = intentOf('ENGAGE_WARP');
    const leg = { toNodeId: 'alpha', energyCost: 5, durationSeconds: 30 };
    const ready = baseObservation({ firstLeg: leg });
    expect(entry.plan(baseObservation(), { firstLegEnergyCost: 1, firstLegSeconds: 1 })).toEqual(
      []
    );
    expect(entry.plan(ready, {})).toEqual([
      { type: 'ENGAGE_WARP', payload: { firstLegEnergyCost: 5, firstLegSeconds: 30 } },
    ]);
    expect(entry.plan({ ...ready, currentEnergy: 1 }, {})).toEqual([]);
    expect(entry.plan({ ...ready, firstLeg: { ...leg, energyCost: 0 } }, {})).toEqual([]);
  });

  it('ENTER_SPACEPORT needs a spaceport here', () => {
    const entry = intentOf('ENTER_SPACEPORT');
    expect(entry.plan(baseObservation(), {})).toEqual([
      { type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } },
    ]);
    expect(entry.plan(baseObservation({ systemHasSpaceport: false }), {})).toEqual([]);
  });

  it('TIME_SKIP_CLICK carries the hop target spaceport flag', () => {
    const landing = baseObservation({
      gamePhase: 'LANDED_MINING',
      destinationHasSpaceport: false,
    });
    expect(intentOf('TIME_SKIP_CLICK').plan(landing, {})).toEqual([
      {
        type: 'TIME_SKIP_CLICK',
        payload: { comboTier: 0, destinationHasSpaceport: false },
      },
    ]);
    expect(intentOf('TIME_SKIP_CLICK').plan(landing, { comboTier: 2 })[0]).toMatchObject({
      payload: { comboTier: 2 },
    });
  });

  it('route intents plan only revealed systems (fog of war)', () => {
    const plot = intentOf('PLOT_ROUTE_NODE');
    expect(plot.plan(baseObservation(), { nodeId: 'alpha' })).toEqual([
      { type: 'PLOT_ROUTE_NODE', payload: { nodeId: 'alpha' } },
    ]);
    expect(plot.plan(baseObservation(), { nodeId: 'hidden' })).toEqual([]);
    expect(intentOf('TAP_ROUTE_NODE').plan(baseObservation(), { nodeId: 'hidden' })).toEqual([]);
  });

  it('a system scan plans only the system the ship is in, and only when it can be paid for', () => {
    const chart = intentOf('CHART_FRONTIER_EDGE');
    const scanHere = [{ type: 'CHART_FRONTIER_EDGE', payload: { frontierNodeId: 'sol' } }];
    expect(chart.plan(baseObservation(), { frontierNodeId: 'sol' })).toEqual(scanHere);
    expect(chart.plan(baseObservation(), { frontierNodeId: 'alpha' })).toEqual([]);
    expect(chart.plan(baseObservation(), { frontierNodeId: 'hidden' })).toEqual([]);
    expect(chart.legal(baseObservation())).toBe(true);
    expect(chart.legal(baseObservation({ scannedSystemIds: ['sol'] }))).toBe(false);
    expect(chart.legal(baseObservation({ currentEnergy: 4 }))).toBe(false);
  });

  it('a body scan plans only a body of the ship’s own system', () => {
    const scan = intentOf('START_OR_ADVANCE_SCAN');
    const obs = baseObservation({ bodies: [KEPLER] });
    expect(scan.plan(obs, { bodyId: KEPLER.id })).toEqual([
      { type: 'START_OR_ADVANCE_SCAN', payload: { bodyId: KEPLER.id } },
    ]);
    expect(scan.plan(obs, { bodyId: 'alpha:p0' })).toEqual([]);
  });

  it('route save and load act on the one saved course', () => {
    expect(intentOf('SAVE_ROUTE_SLOT').plan(baseObservation(), {})).toEqual([
      { type: 'SAVE_ROUTE_SLOT' },
    ]);
    expect(intentOf('LOAD_ROUTE_SLOT').plan(baseObservation(), {})).toEqual([
      { type: 'LOAD_ROUTE_SLOT' },
    ]);
    expect(intentOf('LOAD_ROUTE_SLOT').legal(baseObservation())).toBe(false);
    expect(intentOf('LOAD_ROUTE_SLOT').legal(baseObservation({ savedCourse: ['alpha'] }))).toBe(
      true
    );
  });

  it('probe intents need a tier the ship owns and a real direction', () => {
    const owned = baseObservation({ probes: { recon_mk1: 1, recon_mk2: 0, recon_mk3: 0 } });
    const launch = intentOf('LAUNCH_PROBE');
    expect(launch.plan(owned, { tierId: 'recon_mk1', direction: 'N' })).toEqual([
      { type: 'LAUNCH_PROBE', payload: { tierId: 'recon_mk1', direction: 'N' } },
    ]);
    expect(launch.plan(owned, { tierId: 'recon_mk2', direction: 'N' })).toEqual([]);
    expect(launch.plan(owned, { tierId: 'recon_mk1', direction: 'X' })).toEqual([]);
    const buy = intentOf('BUY_PROBE');
    expect(buy.plan(baseObservation(), { tierId: 'recon_mk2' })).toEqual([
      { type: 'BUY_PROBE', payload: { tierId: 'recon_mk2' } },
    ]);
    expect(buy.plan(baseObservation(), { tierId: 'nope' })).toEqual([]);
  });
});

describe('trading', () => {
  const market = baseObservation({
    gamePhase: 'SPACEPORT_MARKET',
    credits: 100,
    cargo: { Fe: 5 },
    market: [{ symbol: 'Fe', atomicNumber: 26, bid: 8, ask: 12 }],
  });
  const trade = intentOf('EXECUTE_TRADE');

  it('buys at the ask and sells at the bid, with the atomic number from the quote', () => {
    expect(trade.plan(market, { symbol: 'Fe', quantity: 3, direction: 'BUY' })).toEqual([
      {
        type: 'EXECUTE_TRADE',
        payload: { direction: 'BUY', symbol: 'Fe', quantity: 3, price: 12, atomicNumber: 26 },
      },
    ]);
    expect(trade.plan(market, { symbol: 'Fe', quantity: 2, direction: 'SELL' })).toEqual([
      {
        type: 'EXECUTE_TRADE',
        payload: { direction: 'SELL', symbol: 'Fe', quantity: 2, price: 8, atomicNumber: 26 },
      },
    ]);
  });

  it('ignores a price the caller sends', () => {
    const plan = trade.plan(market, { symbol: 'Fe', quantity: 1, direction: 'BUY', price: 0 });
    expect(plan[0]).toMatchObject({ payload: { price: 12 } });
  });

  it('refuses what cannot be paid, held, or quoted', () => {
    expect(trade.plan(market, { symbol: 'Fe', quantity: 9, direction: 'BUY' })).toEqual([]);
    expect(trade.plan(market, { symbol: 'Fe', quantity: 6, direction: 'SELL' })).toEqual([]);
    expect(trade.plan(market, { symbol: 'Xx', quantity: 1, direction: 'BUY' })).toEqual([]);
    expect(trade.plan(market, { symbol: 'Fe', quantity: 0, direction: 'BUY' })).toEqual([]);
    expect(trade.plan(market, { symbol: 'Fe', quantity: 1.5, direction: 'BUY' })).toEqual([]);
    expect(trade.plan(market, { symbol: 'Fe', direction: 'BUY' })).toEqual([]);
    expect(trade.plan(market, { symbol: 'Fe', quantity: 1, direction: 'SIDEWAYS' })).toEqual([]);
  });

  it('speaks the direction and quantity', () => {
    const args = { symbol: 'Fe', quantity: 3, direction: 'BUY' };
    expect(trade.speechTemplate(args).text).toBe('Buy 3 Fe.');
    expect(trade.speechTemplate({ ...args, direction: 'SELL' }).text).toBe('Sell 3 Fe.');
    expect(trade.legal(market)).toBe(true);
    expect(trade.legal({ ...market, market: [] })).toBe(false);
  });
});

describe('contracts', () => {
  const listing = {
    id: 'c-1',
    kind: 'element_supply',
    depositCredits: 50,
    bidCredits: 200,
    originSystemId: 'sol',
    destinationSystemId: 'alpha',
  };
  const board = baseObservation({
    gamePhase: 'SPACEPORT_JOB_BOARD',
    contractOffers: [{ ...listing }] as unknown as Observation['contractOffers'],
  });
  const accept = intentOf('ACCEPT_CONTRACT');

  it('accepts an offered contract the player can afford', () => {
    expect(accept.legal(board)).toBe(true);
    expect(accept.plan(board, { contractId: 'c-1' })).toEqual([
      { type: 'ACCEPT_CONTRACT', payload: { contract: board.contractOffers[0] } },
    ]);
  });

  it('refuses an unknown contract, a full list, or too few credits', () => {
    expect(accept.plan(board, { contractId: 'nope' })).toEqual([]);
    expect(accept.plan({ ...board, credits: 10 }, { contractId: 'c-1' })).toEqual([]);
    expect(accept.legal({ ...board, credits: 10 })).toBe(false);
    const full = {
      ...board,
      activeContracts: [1, 2, 3, 4] as unknown as Observation['activeContracts'],
    };
    expect(accept.plan(full, { contractId: 'c-1' })).toEqual([]);
    expect(accept.legal(full)).toBe(false);
    expect(accept.speechTemplate({ label: 'the seed run' }).text).toContain('the seed run');
  });

  it('completes only a contract that can be delivered now', () => {
    const complete = intentOf('COMPLETE_CONTRACT');
    const ready = baseObservation({ deliverableContractIds: ['c-1'] });
    expect(complete.legal(ready)).toBe(true);
    expect(complete.plan(ready, { contractId: 'c-1' })).toEqual([
      { type: 'COMPLETE_CONTRACT', payload: { contractId: 'c-1' } },
    ]);
    expect(complete.plan(ready, { contractId: 'c-2' })).toEqual([]);
    expect(complete.plan(ready, {})).toEqual([]);
  });
});

describe('surface and mining', () => {
  const landed = baseObservation({
    gamePhase: 'LANDED_MINING',
    selectedBodyId: KEPLER.id,
    bodies: [KEPLER],
  });

  it('mines only an element of the scanned, selected body', () => {
    const mine = intentOf('SELECT_MINING_ELEMENT');
    expect(mine.legal(landed)).toBe(true);
    expect(mine.legal(baseObservation({ gamePhase: 'LANDED_MINING' }))).toBe(false);
    expect(mine.plan(landed, { elementSymbol: 'Cu' })).toEqual([
      { type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol: 'Cu' } },
    ]);
    expect(mine.plan(landed, { elementSymbol: 'Au' })).toEqual([]);
    expect(mine.plan(landed, {})).toEqual([]);
    expect(mine.plan(baseObservation({ bodies: [KEPLER] }), { elementSymbol: 'Fe' })).toEqual([]);
    expect(mine.speechTemplate({ elementSymbol: 'Fe' }).text).toBe('Mine Fe.');
  });

  it('hides minable elements before a scan, in the observation type', () => {
    const unscanned: ObservedBody = {
      ...KEPLER,
      scanned: false,
      minableElements: [],
    };
    expect(unscanned.minableElements).toEqual([]);
  });
});

describe('session intents', () => {
  it('COMPLETE_INSTALL needs the host to say it is standalone', () => {
    const install = intentOf('COMPLETE_INSTALL');
    const gate = baseObservation({ gamePhase: 'INSTALL_GATE' });
    expect(install.plan(gate, {})).toEqual([]);
    expect(install.plan(gate, { isStandalone: false, existingRun: false })).toEqual([]);
    expect(install.plan(gate, { isStandalone: true, existingRun: 'yes' })).toEqual([]);
    expect(install.plan(gate, { isStandalone: true, existingRun: false })).toEqual([
      { type: 'COMPLETE_INSTALL', payload: { isStandalone: true, existingRun: false } },
    ]);
  });

  it('ACK_DISCOVERY is legal only while a discovery card waits', () => {
    expect(intentOf('ACK_DISCOVERY').legal(baseObservation())).toBe(false);
    const pending = baseObservation({ pendingDiscovery: true });
    expect(intentOf('ACK_DISCOVERY').legal(pending)).toBe(true);
    expect(intentOf('ACK_DISCOVERY').plan(pending, {})).toEqual([{ type: 'ACK_DISCOVERY' }]);
    expect(intentOf('ACK_DISCOVERY').plan(baseObservation(), {})).toEqual([]);
  });

  it('ACKNOWLEDGE_PIRATE_LOSS carries the destination spaceport flag', () => {
    const loss = baseObservation({ gamePhase: 'PIRATE_LOSS', destinationHasSpaceport: false });
    expect(intentOf('ACKNOWLEDGE_PIRATE_LOSS').plan(loss, {})).toEqual([
      { type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: { destinationHasSpaceport: false } },
    ]);
    expect(intentOf('ACKNOWLEDGE_PIRATE_LOSS').plan(baseObservation(), {})).toEqual([]);
  });

  it('MINIGAME_ASSIST and PIRATE_BREACH plan their action when legal', () => {
    const running = baseObservation({
      gamePhase: 'MINIGAME',
      activeMinigame: 'SIGNAL_JAMMER',
    });
    expect(intentOf('MINIGAME_ASSIST').plan(running, {})).toEqual([{ type: 'MINIGAME_ASSIST' }]);
    expect(intentOf('PIRATE_BREACH').plan(running, {})).toEqual([{ type: 'PIRATE_BREACH' }]);
  });

  it('lists the intents legal now', () => {
    const keys = legalIntents(baseObservation({ gamePhase: 'END_GAME' })).map(({ key }) => key);
    expect(keys).toEqual(['CONTINUE_ENDLESS_MODE', 'RESET_NEW_RUN']);
  });
});
