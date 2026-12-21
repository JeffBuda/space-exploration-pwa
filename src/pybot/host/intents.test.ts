import { describe, expect, it } from 'vitest';
import type { GameAction } from '@/engine/gameStateMachine.types';
import type { Observation } from '@/playkit/types';
import { REGISTRY } from '@/test/oracles';
import { SAVED_COURSE_SLOT_ID } from '@/engine/constants';
import { make, mining, NODE_A } from '@/test/phaseStates';
import { observe } from '@/playkit/observe';
import { intentFor, isActionLegal, legalVerbNames } from './intents';
import { VERB_SPECS } from '../verbs/table';

/** Charter: intentFor exposes the ledger's Intent for every callable action and `undefined` for
 * every 'internal' engine-owned entry; isActionLegal delegates with `intentFor(...)?.legal(...) === true`;
 * legalVerbNames lists the legal verbs in VERB_SPECS order. Oracle: INTENT_LEDGER itself plus real
 * observations built by the engine's observe(). */

const INTERNAL_ACTIONS: readonly GameAction['type'][] = [
  'TICK',
  'TRIGGER_PIRATE_AMBUSH',
  'MINIGAME_SUBMIT',
  'MINIGAME_ACKNOWLEDGE_RESULT',
  'TOGGLE_SYSTEM_MENU',
  'TOGGLE_DEBUG_CONSOLE',
  'DEBUG_SET_CREDITS',
  'DEBUG_SET_BANKRUPTCY_LIMIT',
  'DISMISS_FINANCIAL_ALERT',
  'DEBUG_SET_ENERGY',
  'DEBUG_SET_MINIGAME_PARAM',
  'DEBUG_RESET_MINIGAME_PARAMS',
  'DEBUG_START_MINIGAME',
  'START_MINIGAME',
  'MINIGAME_ABORT',
  'ABORT_LANDING',
  'START_AUTOBOT_CHARTER',
  'UPDATE_AUTOBOT_ORDERS',
  'SET_AUTOBOT_MODE',
  'RECORD_AUTOBOT_STEP',
  'SET_TUTORIAL_ENABLED',
  'RESET_TUTORIAL',
  'SET_TUTORIAL_SCREEN_UNDERSTOOD',
];

const hub = (): Observation =>
  observe(
    make({ gamePhase: 'STAR_SYSTEM_HUB', activeRoute: [NODE_A], currentEnergy: 999 }),
    REGISTRY
  );

const hubWithoutRoute = (): Observation =>
  observe(make({ gamePhase: 'STAR_SYSTEM_HUB', activeRoute: [], currentEnergy: 999 }), REGISTRY);

const landed = (): Observation => observe(mining({ currentEnergy: 999 }), REGISTRY);

describe('intentFor: the ledger decides what PyBot may call', () => {
  it('resolves every verb candidate to its ledger intent', () => {
    for (const spec of VERB_SPECS) {
      for (const candidate of spec.candidates) {
        expect(intentFor(candidate.action)).toBeDefined();
      }
    }
  });

  it('keeps every engine-owned action internal except MINIGAME_ACKNOWLEDGE_RESULT (OQ-10)', () => {
    for (const action of INTERNAL_ACTIONS) {
      if (action === 'MINIGAME_ACKNOWLEDGE_RESULT') {
        expect(intentFor(action)).toBeDefined();
      } else {
        expect(intentFor(action)).toBeUndefined();
      }
    }
  });

  it('returns an action rule for a callable action', () => {
    const intent = intentFor('ENGAGE_WARP');
    expect(intent).toBeDefined();
    expect(typeof intent?.legal).toBe('function');
    expect(typeof intent?.plan).toBe('function');
  });
});

describe('isActionLegal delegates to intentFor?.legal === true', () => {
  it('mirrors the ledger for every verb candidate and every internal action, in two phases', () => {
    const observations = [hub(), hubWithoutRoute(), landed()];
    const actions = [
      ...VERB_SPECS.flatMap((spec) => spec.candidates.map((candidate) => candidate.action)),
      ...INTERNAL_ACTIONS,
    ];
    for (const obs of observations) {
      for (const action of actions) {
        const intent = intentFor(action);
        expect(isActionLegal(action, obs)).toBe(intent?.legal(obs) === true);
      }
    }
  });

  it('warp is legal exactly with a plotted route the ship can afford', () => {
    expect(isActionLegal('ENGAGE_WARP', hub())).toBe(true);
    expect(isActionLegal('ENGAGE_WARP', hubWithoutRoute())).toBe(false);
  });

  it('skip time is legal while landed, not in the hub', () => {
    expect(isActionLegal('TIME_SKIP_CLICK', landed())).toBe(true);
    expect(isActionLegal('TIME_SKIP_CLICK', hub())).toBe(false);
  });

  it('plot route is legal in free flight', () => {
    expect(isActionLegal('PLOT_ROUTE_NODE', hub())).toBe(true);
  });
});

describe('legalVerbNames lists legal verbs in VERB_SPECS order', () => {
  const verbOrder = new Map(VERB_SPECS.map((spec, index) => [spec.name, index]));

  it('never repeats a name and keeps verb-table order', () => {
    const names = legalVerbNames(hub());
    expect(new Set(names).size).toBe(names.length);
    const indices = names.map((name) => {
      const index = verbOrder.get(name);
      expect(index).not.toBeUndefined();
      return index ?? -1;
    });
    expect(indices).toEqual([...indices].sort((a, b) => a - b));
  });

  it('includes warp when a route is plotted and drops it without one', () => {
    expect(legalVerbNames(hub())).toContain('warp');
    expect(legalVerbNames(hubWithoutRoute())).not.toContain('warp');
  });

  it('includes skip_time while landed and not in the hub', () => {
    expect(legalVerbNames(landed())).toContain('skip_time');
    expect(legalVerbNames(hub())).not.toContain('skip_time');
  });

  it('lists load_route only when a saved course exists', () => {
    const withCourse = observe(
      make({
        gamePhase: 'STAR_SYSTEM_HUB',
        routeSlots: { [SAVED_COURSE_SLOT_ID]: [NODE_A] },
        currentEnergy: 999,
      }),
      REGISTRY
    );
    const without = observe(make({ gamePhase: 'STAR_SYSTEM_HUB', currentEnergy: 999 }), REGISTRY);
    expect(legalVerbNames(withCourse)).toContain('load_route');
    expect(legalVerbNames(without)).not.toContain('load_route');
  });
});
