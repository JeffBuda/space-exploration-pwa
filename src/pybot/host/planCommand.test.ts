import { describe, expect, it } from 'vitest';
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { SAVED_COURSE_SLOT_ID } from '@/engine/constants';
import { marketAt } from '@/engine/portMarkets';
import { gameReducer } from '@/game/gameReducer';
import { observe } from '@/playkit/observe';
import { REGISTRY } from '@/test/oracles';
import {
  BASE,
  NODE_A,
  NO_PORT_NODE,
  PHASE_STATES,
  PORT_NODE,
  SOL_BODY,
  make,
  landing,
  mining,
  orbiting,
  transit,
} from '@/test/phaseStates';
import type { CommandArg } from '../verbs/table';
import { shadowCheckOf } from '../../../tests/pybot/support/shadowCheck';
import { planCommand, type Plan } from './planCommand';

/**
 * Charter S3-2, planning (API.md section 1, SPEC.md section 5): each verb in a state where the game accepts it gives the
 * expected engine actions, and in a state where it does not gives a refusal. Oracle: the real reducer, through the
 * shadow reduce, and the ledger's own rules. Hostile: an id the player has not revealed, an id that does not exist, and
 * a wrong argument value. The callable rule is injected and allows everything here; the registry binding is a separate
 * decision (PLAN.md, the to-do list).
 */

const callable = () => true;

function plan(verb: string, args: readonly CommandArg[], state: GameState): Plan {
  return planCommand(
    { verb, args },
    {
      observation: observe(state, REGISTRY),
      changesGame: shadowCheckOf(state, gameReducer),
      callable,
    }
  );
}

function actionsOf(result: Plan): readonly GameAction[] {
  return result.ok ? result.actions : [];
}

function messageOf(result: Plan): string {
  return result.ok ? '' : result.message;
}

const hub = (overrides: Partial<GameState> = {}): GameState =>
  make({ gamePhase: 'STAR_SYSTEM_HUB', ...overrides });

/** A free-flight hub at `systemId` whose system has not been scanned yet. */
const unscannedHubAt = (systemId: string): GameState =>
  hub({
    currentLocationId: systemId,
    scannedSystemIds: BASE.scannedSystemIds.filter((id) => id !== systemId),
  });

const welcome = (overrides: Partial<GameState> = {}): GameState =>
  make({ gamePhase: 'SPACEPORT_WELCOME', currentLocationId: PORT_NODE, ...overrides });

/** A commodity the spaceport at PORT_NODE quotes, so a trade has a price to fill in. */
const QUOTED = Object.keys(marketAt(BASE.portMarkets, PORT_NODE).prices)[0] ?? 'Fe';

const unrevealedNode = (): string =>
  Object.keys(BASE.universeNodes).find((id) => !BASE.revealedNodeIds.includes(id)) ?? 'missing';

interface LegalRow {
  readonly verb: string;
  readonly args: readonly CommandArg[];
  readonly state: GameState;
  readonly expect: readonly GameAction['type'][];
}

const LEGAL: readonly LegalRow[] = [
  { verb: 'warp', args: [], state: hub({ activeRoute: [NODE_A] }), expect: ['ENGAGE_WARP'] },
  {
    verb: 'dock',
    args: [],
    state: hub({ currentLocationId: PORT_NODE }),
    expect: ['ENTER_SPACEPORT'],
  },
  { verb: 'skip_time', args: [3], state: transit(), expect: ['TIME_SKIP_CLICK'] },
  {
    verb: 'plot_route',
    args: [NODE_A],
    state: hub({ revealedNodeIds: [...BASE.revealedNodeIds, NODE_A] }),
    expect: ['PLOT_ROUTE_NODE'],
  },
  { verb: 'clear_route', args: [], state: hub({ activeRoute: [NODE_A] }), expect: ['CLEAR_ROUTE'] },
  {
    verb: 'save_route',
    args: [],
    state: hub({ activeRoute: [NODE_A] }),
    expect: ['SAVE_ROUTE_SLOT'],
  },
  {
    verb: 'load_route',
    args: [],
    state: hub({ routeSlots: { [SAVED_COURSE_SLOT_ID]: [NODE_A] } }),
    expect: ['LOAD_ROUTE_SLOT'],
  },
  {
    verb: 'scan_system',
    args: [],
    state: hub({
      currentLocationId: NODE_A,
      scannedSystemIds: BASE.scannedSystemIds.filter((id) => id !== NODE_A),
    }),
    expect: ['SCAN_CURRENT_SYSTEM'],
  },
  {
    verb: 'chart_edge',
    args: [NODE_A],
    state: unscannedHubAt(NODE_A),
    expect: ['CHART_FRONTIER_EDGE'],
  },
  {
    verb: 'orbit',
    args: [SOL_BODY.body.id],
    state: hub({ currentLocationId: SOL_BODY.systemId }),
    expect: ['SELECT_BODY'],
  },
  {
    verb: 'scan_body',
    args: [SOL_BODY.body.id],
    state: hub({ currentLocationId: SOL_BODY.systemId }),
    expect: ['START_OR_ADVANCE_SCAN'],
  },
  { verb: 'land', args: [], state: landing(), expect: ['APPROACH_LANDING'] },
  {
    verb: 'select_mining_element',
    args: [SOL_BODY.body.minableElements[0] ?? 'Fe'],
    state: mining({ miningElement: null }),
    expect: ['SELECT_MINING_ELEMENT'],
  },
  { verb: 'take_off', args: [], state: mining(), expect: ['TAKE_OFF'] },
  { verb: 'back_to_system', args: [], state: orbiting(), expect: ['BACK_TO_SYSTEM'] },
  { verb: 'enter_market', args: [], state: welcome(), expect: ['ENTER_MARKET'] },
  {
    verb: 'leave_market',
    args: [],
    state: PHASE_STATES.SPACEPORT_MARKET,
    expect: ['LEAVE_MARKET'],
  },
  {
    verb: 'buy',
    args: [QUOTED, 1],
    state: make({ gamePhase: 'SPACEPORT_MARKET', currentLocationId: PORT_NODE, credits: 500 }),
    expect: ['EXECUTE_TRADE'],
  },
  {
    verb: 'sell',
    args: [QUOTED, 1],
    state: make({
      gamePhase: 'SPACEPORT_MARKET',
      currentLocationId: PORT_NODE,
      cargo: { [QUOTED]: 4 },
    }),
    expect: ['EXECUTE_TRADE'],
  },
  { verb: 'enter_job_board', args: [], state: welcome(), expect: ['ENTER_JOB_BOARD'] },
  {
    verb: 'leave_job_board',
    args: [],
    state: PHASE_STATES.SPACEPORT_JOB_BOARD,
    expect: ['LEAVE_JOB_BOARD'],
  },
  { verb: 'enter_bank', args: [], state: welcome(), expect: ['ENTER_BANK'] },
  { verb: 'leave_bank', args: [], state: PHASE_STATES.SPACEPORT_BANK, expect: ['LEAVE_BANK'] },
  { verb: 'assist', args: [], state: PHASE_STATES.MINIGAME, expect: ['MINIGAME_ASSIST'] },
  {
    verb: 'acknowledge_toll',
    args: [],
    state: PHASE_STATES.PIRATE_LOSS,
    expect: ['ACKNOWLEDGE_PIRATE_LOSS'],
  },
  {
    verb: 'buy_probe',
    args: ['recon_mk1'],
    state: make({ gamePhase: 'SPACEPORT_MARKET', currentLocationId: PORT_NODE, credits: 500 }),
    expect: ['BUY_PROBE'],
  },
];

describe('charter S3-2: each verb plans the expected engine actions where the game accepts it', () => {
  it.each(LEGAL)('$verb $args plans $expect', ({ verb, args, state, expect: types }) => {
    const result = plan(verb, args, state);
    expect(messageOf(result)).toBe('');
    expect(actionsOf(result).map((action) => action.type)).toEqual(types);
  });
});

describe('charter S3-2: the planned payload comes from state, never from the script', () => {
  it('fills the first leg of a warp from the plotted route', () => {
    const result = plan('warp', [], hub({ activeRoute: [NODE_A] }));
    const [action] = actionsOf(result);
    expect(action?.type).toBe('ENGAGE_WARP');
    expect(action?.type === 'ENGAGE_WARP' ? action.payload.firstLegSeconds : 0).toBeGreaterThan(0);
  });

  it('sends the verb argument as the payload key the ledger expects', () => {
    const [action] = actionsOf(plan('skip_time', [3], transit()));
    expect(action).toMatchObject({ type: 'TIME_SKIP_CLICK', payload: { comboTier: 3 } });
  });

  it('fixes the trade direction from the verb: buy is BUY, sell is SELL', () => {
    const market = make({
      gamePhase: 'SPACEPORT_MARKET',
      currentLocationId: PORT_NODE,
      credits: 500,
      cargo: { [QUOTED]: 4 },
    });
    const [buy] = actionsOf(plan('buy', [QUOTED, 1], market));
    const [sell] = actionsOf(plan('sell', [QUOTED, 1], market));
    expect(buy?.type === 'EXECUTE_TRADE' ? buy.payload.direction : undefined).toBe('BUY');
    expect(sell?.type === 'EXECUTE_TRADE' ? sell.payload.direction : undefined).toBe('SELL');
  });
});

describe('charter S3-2: an illegal state gives a refusal that names the verb and says why', () => {
  const ILLEGAL: readonly {
    readonly verb: string;
    readonly args: readonly CommandArg[];
    readonly state: GameState;
  }[] = [
    { verb: 'warp', args: [], state: hub() },
    { verb: 'dock', args: [], state: hub({ currentLocationId: NO_PORT_NODE }) },
    { verb: 'skip_time', args: [3], state: hub() },
    { verb: 'clear_route', args: [], state: hub() },
    { verb: 'orbit', args: [SOL_BODY.body.id], state: PHASE_STATES.MINIGAME },
    { verb: 'land', args: [], state: hub() },
    { verb: 'take_off', args: [], state: hub() },
    { verb: 'buy', args: ['Fe', 1], state: hub() },
    { verb: 'payoff_loan', args: ['loan-1'], state: welcome() },
    { verb: 'launch_probe', args: ['recon_mk1', 'N'], state: hub() },
    { verb: 'dismiss_notice', args: [], state: hub() },
  ];

  it.each(ILLEGAL)('$verb $args is refused', ({ verb, args, state }) => {
    const result = plan(verb, args, state);
    expect(result.ok).toBe(false);
    expect(messageOf(result)).toMatch(
      new RegExp(`^${verb}\\(\\) (is not legal|would change nothing)`)
    );
  });
});

describe('charter S3-2: chart_edge scans only the system the ship is in', () => {
  const FLY_THERE_FIRST = 'chart_edge() can only scan the system the ship is in: fly there first';
  const neighbour = (): string => (NODE_A === 'sol' ? NO_PORT_NODE : 'sol');

  it('plans CHART_FRONTIER_EDGE for the own system of the ship', () => {
    const result = plan('chart_edge', [NODE_A], unscannedHubAt(NODE_A));
    expect(actionsOf(result)).toEqual([
      { type: 'CHART_FRONTIER_EDGE', payload: { frontierNodeId: NODE_A } },
    ]);
  });

  it('refuses a revealed neighbour and plans no action, so the engine never sees the request', () => {
    const state = unscannedHubAt(NODE_A);
    expect(state.revealedNodeIds).toContain(neighbour());
    const result = plan('chart_edge', [neighbour()], state);
    expect(result.ok).toBe(false);
    expect(messageOf(result)).toBe(FLY_THERE_FIRST);
    expect(actionsOf(result)).toEqual([]);
  });

  it('gives a hidden system and a system that does not exist the same refusal', () => {
    const state = unscannedHubAt(NODE_A);
    expect(messageOf(plan('chart_edge', [unrevealedNode()], state))).toBe(FLY_THERE_FIRST);
    expect(messageOf(plan('chart_edge', ['no-such-system'], state))).toBe(FLY_THERE_FIRST);
  });

  it('refuses the own system of the ship once it is scanned, as an illegal state', () => {
    const scanned = hub({ currentLocationId: NODE_A, scannedSystemIds: [NODE_A] });
    expect(messageOf(plan('chart_edge', [NODE_A], scanned))).toBe(
      'chart_edge() is not legal in this state'
    );
  });
});

describe('charter S3-2: hidden and nonexistent ids give byte-identical refusals (API.md, No hidden information)', () => {
  it('refuses an unrevealed system and a system that does not exist with the same text', () => {
    const state = hub({ revealedNodeIds: BASE.revealedNodeIds });
    const hidden = messageOf(plan('plot_route', [unrevealedNode()], state));
    const missing = messageOf(plan('plot_route', ['no-such-system'], state));
    expect(hidden).not.toBe('');
    expect(hidden).toBe(missing);
  });

  it('refuses a body the system does not have and a body that does not exist with the same text', () => {
    const state = hub({ currentLocationId: SOL_BODY.systemId });
    const elsewhere = messageOf(plan('orbit', ['no-such-body'], state));
    const absent = messageOf(plan('orbit', ['body-from-another-system'], state));
    expect(elsewhere).toBe(absent);
  });
});

describe('charter S3-2: a shadow reduce that changes nothing refuses the command (PB-032)', () => {
  it('reports "would change nothing" when the check says the actions change nothing', () => {
    const state = hub({ currentLocationId: SOL_BODY.systemId });
    const result = planCommand(
      { verb: 'orbit', args: [SOL_BODY.body.id] },
      { observation: observe(state, REGISTRY), changesGame: () => false, callable }
    );
    expect(messageOf(result)).toBe('orbit() would change nothing in this state');
  });
});

describe('charter S3-2: an action the registry does not name is refused (default deny, PB-100)', () => {
  it('refuses a verb whose action the injected rule does not allow', () => {
    const state = hub({ activeRoute: [NODE_A] });
    const result = planCommand(
      { verb: 'warp', args: [] },
      {
        observation: observe(state, REGISTRY),
        changesGame: shadowCheckOf(state, gameReducer),
        callable: () => false,
      }
    );
    expect(messageOf(result)).toBe('warp() is not available to PyBot');
  });
});
