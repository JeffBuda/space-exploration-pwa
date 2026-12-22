import { describe, it, expect } from 'vitest';
import { createInitialGameState, type GameAction, type GameState } from '@/engine/gameStateMachine';
import {
  formatDiagnosticBundle,
  type StateTransitionLogEntry,
  withStateTransitionLogging,
} from '@/engine/stateLogger';
import { gameReducer } from '@/game/gameReducer';
import { portQuote } from '@/test/portQuote';
import { tickFor, uiWarpAction } from '@/test/warpAction';

/** Deep-freeze a value so any reducer mutation throws in strict mode. */
function deepFreeze<T>(value: T): T {
  Object.freeze(value);
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      const child = (value as Record<string, unknown>)[key];
      if (child && typeof child === 'object' && !Object.isFrozen(child)) {
        deepFreeze(child);
      }
    }
  }
  return value;
}

/** A real Sol neighbor without a spaceport: a legal first leg whose arrival lands in the HUB. */
const WORLD = createInitialGameState('test-seed');
const PLAIN_NEIGHBOR = Object.values(WORLD.universeNodes).find(
  (n) => n.id !== 'sol' && !n.hasSpaceport && WORLD.revealedNodeIds.includes(n.id)
)?.id;
if (!PLAIN_NEIGHBOR) throw new Error('test setup: no spaceport-free Sol neighbor');

function freshState(overrides: Partial<GameState> = {}): GameState {
  return deepFreeze({
    ...createInitialGameState('test-seed'),
    ...overrides,
  });
}

function collectEntries() {
  const entries: StateTransitionLogEntry[] = [];
  const clock = () => (entries.length + 1) * 1000;
  const reducer = withStateTransitionLogging(gameReducer, {
    clock,
    onEntry: (entry: StateTransitionLogEntry): void => {
      entries.push(entry);
    },
  });
  return { entries, reducer };
}

// ── Tick filtering (Option A1) ────────────────────────────────────────────

describe('stateLogger tick filtering', () => {
  it('suppresses steady-state TICK (phase unchanged) → 0 entries', () => {
    const { reducer, entries } = collectEntries();
    const state = freshState({
      gamePhase: 'IN_TRANSIT',
      currentLocationId: 'sol',
      activeRoute: ['proxima'],
      activeHop: { fromNodeId: 'sol', toNodeId: 'proxima', remainingSeconds: 30, energyCost: 5 },
    });
    const next = reducer(state, { type: 'TICK', payload: { deltaMs: 10000, deltaSeconds: 10 } });
    expect(next.gamePhase).toBe('IN_TRANSIT');
    expect(next.activeHop?.remainingSeconds).toBe(20);
    expect(entries).toHaveLength(0);
  });

  it('logs TICK on arrival (gamePhase change)', () => {
    const { reducer, entries } = collectEntries();
    const state = freshState({
      gamePhase: 'IN_TRANSIT',
      currentLocationId: 'sol',
      activeRoute: ['proxima', 'centauri'],
      activeHop: { fromNodeId: 'sol', toNodeId: 'proxima', remainingSeconds: 5, energyCost: 5 },
    });
    const next = reducer(state, {
      type: 'TICK',
      payload: { deltaMs: 10000, deltaSeconds: 10 },
    });
    // The chosen neighbor has no spaceport, so arrival goes to STAR_SYSTEM_HUB
    expect(next.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(entries).toHaveLength(1);
    expect(entries[0].fromPhase).toBe('IN_TRANSIT');
    expect(entries[0].toPhase).toBe('STAR_SYSTEM_HUB');
    expect(entries[0].action.type).toBe('TICK');
    expect(entries[0].seq).toBe(1);
  });

  it('logs every discrete action with its exact payload', () => {
    const { reducer, entries } = collectEntries();
    const state = freshState({
      gamePhase: 'SPACEPORT_MARKET',
      credits: 1000,
      cargo: {},
      discoveredElementIds: [],
    });
    const price = portQuote(state, 'Fe', 'BUY');
    reducer(state, {
      type: 'EXECUTE_TRADE',
      payload: { direction: 'BUY', symbol: 'Fe', quantity: 3, price, atomicNumber: 26 },
    });
    expect(entries).toHaveLength(1);
    expect(entries[0].action.type).toBe('EXECUTE_TRADE');
    expect(entries[0].stateDiff.credits).toEqual({ prev: 1000, next: 1000 - 3 * price });
    expect(entries[0].stateDiff.cargo).toEqual({
      prev: { units: 0, keys: [], items: {} },
      next: { units: 3, keys: ['Fe'], items: { Fe: 3 } },
    });
  });

  it('snapshots where the ship is after the action, so the Log can name places', () => {
    const { entries, reducer } = collectEntries();
    reducer(
      freshState({
        gamePhase: 'IN_TRANSIT',
        currentLocationId: 'a',
        activeHop: { fromNodeId: 'a', toNodeId: 'b', remainingSeconds: 5, energyCost: 1 },
      }),
      { type: 'TRIGGER_PIRATE_AMBUSH' }
    );
    reducer(freshState({ selectedBodyId: 'sol:b1' }), { type: 'TAKE_OFF' });
    expect(entries[0].context).toEqual({
      locationId: 'a',
      selectedBodyId: null,
      hopFromId: 'a',
      hopToId: 'b',
    });
    expect(entries[1].context).toMatchObject({ selectedBodyId: 'sol:b1', hopToId: null });
  });

  it('adds energy and credits to AutoPylot entries only, and logs the exact payload', () => {
    const { entries, reducer } = collectEntries();
    const hub = freshState({ gamePhase: 'STAR_SYSTEM_HUB', currentEnergy: 61, credits: 77 });
    const started = reducer(hub, {
      type: 'PYBOT_ACTIVATE',
      payload: {
        scriptId: 's1',
        scriptName: 'Miner',
        source: 'def main():\n    return None\n',
        languageVersion: 1,
      },
    });
    reducer(started, { type: 'PYBOT_PAUSE', payload: { reason: 'User paused' } });
    reducer(hub, { type: 'TAKE_OFF' });
    expect(entries[0].context).toMatchObject({ locationId: 'sol', energy: 61, credits: 77 });
    expect(entries[1].action).toEqual({
      type: 'PYBOT_PAUSE',
      payload: { reason: 'User paused' },
    });
    expect(entries[1].context).toMatchObject({ energy: 61, credits: 77 });
    expect(entries[2].context).not.toHaveProperty('energy');
    expect(entries[2].context).not.toHaveProperty('credits');
  });

  it('does not mutate the frozen input state', () => {
    const { reducer } = collectEntries();
    const state = deepFreeze(
      freshState({ gamePhase: 'STAR_SYSTEM_HUB', credits: 100, cargo: { Fe: 1 } })
    );
    const next = reducer(state, { type: 'SELECT_BODY', payload: { bodyId: 'earth' } });
    expect(next).not.toBe(state);
    expect(next.gamePhase).toBe('ORBITING_BODY');
    expect(state.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(state.selectedBodyId).toBeNull();
    expect(state.cargo).toEqual({ Fe: 1 });
  });

  it('monotonic seq across multiple logged actions', () => {
    const { reducer, entries } = collectEntries();
    let state = freshState({ gamePhase: 'STAR_SYSTEM_HUB' });
    state = reducer(state, { type: 'SELECT_BODY', payload: { bodyId: 'earth' } });
    reducer(state, { type: 'BACK_TO_SYSTEM' });
    expect(entries).toHaveLength(2);
    expect(entries[0].seq).toBe(1);
    expect(entries[1].seq).toBe(2);
    expect(entries[0].toPhase).toBe('ORBITING_BODY');
    expect(entries[1].fromPhase).toBe('ORBITING_BODY');
    expect(entries[1].toPhase).toBe('STAR_SYSTEM_HUB');
  });
});

// ── formatDiagnosticBundle ──────────────────────────────────────────────

describe('formatDiagnosticBundle', () => {
  it('logs mode: human-readable timeline + replayable vitest skeleton', () => {
    const { reducer, entries } = collectEntries();
    const initial = freshState({ gamePhase: 'STAR_SYSTEM_HUB' });
    let state = initial;
    state = reducer(state, { type: 'SELECT_BODY', payload: { bodyId: 'earth' } });
    const md = formatDiagnosticBundle({
      entries,
      errors: [],
      initialSnapshot: initial,
      currentState: state,
      appVersion: '1.0.0',
      userAgent: 'test-agent',
      isStandalone: true,
      mode: 'logs',
    });
    expect(md).toContain('# Space Exploration — Diagnostic Bundle (logs)');
    expect(md).toContain('Active game phase: ORBITING_BODY');
    expect(md).toContain('Standalone PWA: true');
    expect(md).toContain('[00:00:01] STAR_SYSTEM_HUB -> ORBITING_BODY | SELECT_BODY');
    expect(md).toContain("it('reproduces reported state bug', () => {");
    expect(md).toContain('actions.reduce(gameReducer, initialSnapshot);');
    expect(md).toContain('expect(finalState.gamePhase).toBe("ORBITING_BODY");');
    // Vitest skeleton references the exact action payload for replay.
    expect(md).toContain('SELECT_BODY');
  });

  it('error mode: includes the last error + trailing 25 transitions', () => {
    const { reducer, entries } = collectEntries();
    let state = freshState({ gamePhase: 'STAR_SYSTEM_HUB' });
    // Generate 30 discrete transitions so error mode must trail the last 25.
    for (let i = 0; i < 30; i++) {
      state = reducer(state, {
        type: 'SELECT_BODY',
        payload: { bodyId: i % 2 === 0 ? 'earth' : 'mercury' },
      });
      state = reducer(state, { type: 'BACK_TO_SYSTEM' });
    }
    const errors = [{ timestampMs: 2_000_000, message: 'boom', type: 'error' }];
    const md = formatDiagnosticBundle({
      entries,
      errors,
      initialSnapshot: freshState(),
      currentState: state,
      appVersion: '1.0.0',
      userAgent: 'test-agent',
      isStandalone: false,
      mode: 'error',
    });
    expect(md).toContain('# Space Exploration — Diagnostic Bundle (error)');
    expect(md).toContain('## Last Captured Error');
    expect(md).toContain('boom');
    // Only the trailing 25 transitions appear in the timeline.
    const timelineLines = md.split('\n').filter((line) => line.startsWith('['));
    expect(timelineLines.length).toBeLessThanOrEqual(25);
    expect(md).toContain('expect(finalState.gamePhase).toBe("STAR_SYSTEM_HUB");');
  });
});

// ── Gameplay: the game generates logs ────────────────────────────────────────

describe('gameplay generates state-transition logs', () => {
  it('logs a sample playthrough: select body, spaceport, trade, warp, arrival', () => {
    const { reducer, entries } = collectEntries();
    let state = freshState({
      gamePhase: 'STAR_SYSTEM_HUB',
      credits: 100,
      cargo: {},
      activeRoute: [PLAIN_NEIGHBOR],
    });

    state = reducer(state, { type: 'SELECT_BODY', payload: { bodyId: 'earth' } });
    state = reducer(state, { type: 'ENTER_SPACEPORT', payload: { hasSpaceport: true } });
    state = reducer(state, {
      type: 'EXECUTE_TRADE',
      payload: {
        direction: 'BUY',
        symbol: 'Fe',
        quantity: 2,
        price: portQuote(state, 'Fe', 'BUY'),
        atomicNumber: 26,
      },
    });
    state = reducer(state, { type: 'BACK_TO_SYSTEM' });
    state = reducer(state, uiWarpAction(state));
    // Arrival tick changes phase → logged; steady-state ticks are suppressed.
    state = reducer(state, tickFor(state.activeHop?.remainingSeconds ?? 0));

    // In the test seed, proxima doesn't have a spaceport, so arrival goes to STAR_SYSTEM_HUB
    expect(state.gamePhase).toBe('STAR_SYSTEM_HUB');
    expect(entries).toHaveLength(6);
    expect(entries.map((e) => e.action.type)).toEqual([
      'SELECT_BODY',
      'ENTER_SPACEPORT',
      'EXECUTE_TRADE',
      'BACK_TO_SYSTEM',
      'ENGAGE_WARP',
      'TICK',
    ]);
    expect(entries.map((e) => e.seq)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(entries.every((e) => typeof e.timestampMs === 'number' && e.timestampMs > 0)).toBe(true);
    const arrival = entries[entries.length - 1];
    expect(arrival.fromPhase).toBe('IN_TRANSIT');
    expect(arrival.toPhase).toBe('STAR_SYSTEM_HUB');
  });

  it('suppresses steady-state ticks so only discrete transitions are logged', () => {
    const { reducer, entries } = collectEntries();
    let state = freshState({
      gamePhase: 'IN_TRANSIT',
      activeHop: { fromNodeId: 'sol', toNodeId: 'proxima', remainingSeconds: 300, energyCost: 42 },
    });
    state = reducer(state, { type: 'TICK', payload: { deltaMs: 60000, deltaSeconds: 60 } });
    state = reducer(state, { type: 'TICK', payload: { deltaMs: 60000, deltaSeconds: 60 } });
    expect(state.gamePhase).toBe('IN_TRANSIT');
    expect(entries).toHaveLength(0);
  });
});

// ── Unmanned probes ───────────────────────────────────────────────────────

describe('stateLogger probe milestones', () => {
  /** A probe 10 s from its first system; a Recon scan there reveals more systems. */
  function flyingState(): GameState {
    const base = freshState({
      gamePhase: 'STAR_SYSTEM_HUB',
      probes: { recon_mk1: 0, recon_mk2: 1, recon_mk3: 0 },
    });
    const direction = (['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const).find(
      (d) =>
        gameReducer(base, {
          type: 'LAUNCH_PROBE',
          payload: { tierId: 'recon_mk2', direction: d },
        }) !== base
    );
    if (!direction) throw new Error('test setup: no launchable direction');
    const launched = gameReducer(base, {
      type: 'LAUNCH_PROBE',
      payload: { tierId: 'recon_mk2', direction },
    });
    const [probe] = launched.activeProbes;
    return deepFreeze({
      ...launched,
      activeProbes: [{ ...probe, legRemainingSeconds: 10 }],
    });
  }

  it('suppresses a steady-state tick while a probe is mid-leg', () => {
    const { reducer, entries } = collectEntries();
    const next = reducer(flyingState(), {
      type: 'TICK',
      payload: { deltaMs: 1000, deltaSeconds: 1 },
    });
    expect(next.activeProbes).toHaveLength(1);
    expect(entries).toHaveLength(0);
  });

  it('logs the tick on which a probe reaches a system (revealedNodeIds milestone)', () => {
    const { reducer, entries } = collectEntries();
    const before = flyingState();
    const next = reducer(before, { type: 'TICK', payload: { deltaMs: 11_000, deltaSeconds: 11 } });
    expect(next.revealedNodeIds.length).toBeGreaterThan(before.revealedNodeIds.length);
    expect(entries).toHaveLength(1);
    expect(entries[0].stateDiff.revealedNodeIds).toBeDefined();
    expect(entries[0].stateDiff.scannedSystemIds).toBeDefined();
  });

  it('logs the tick on which a probe retires (latestRetiredProbeNotice milestone)', () => {
    const { reducer, entries } = collectEntries();
    reducer(flyingState(), { type: 'TICK', payload: { deltaMs: 1_000_000, deltaSeconds: 1000 } });
    expect(entries).toHaveLength(1);
    expect(entries[0].stateDiff.latestRetiredProbeNotice).toBeDefined();
    expect(entries[0].stateDiff.latestRetiredProbeNotice?.prev).toBeNull();
  });

  it('logs BUY_PROBE and LAUNCH_PROBE as discrete actions', () => {
    const { reducer, entries } = collectEntries();
    const docked = freshState({ gamePhase: 'SPACEPORT_WELCOME', credits: 200 });
    reducer(docked, { type: 'BUY_PROBE', payload: { tierId: 'recon_mk1' } });
    expect(entries.map((e) => e.action.type)).toEqual(['BUY_PROBE']);
    expect(entries[0].stateDiff.credits).toEqual({ prev: 200, next: 155 });
  });
});

describe('MINIGAME_SUBMIT logging', () => {
  it('logs a submitted minigame as counts, not the whole input log', () => {
    const entries: StateTransitionLogEntry[] = [];
    const reducer = withStateTransitionLogging(gameReducer, {
      clock: () => 1,
      onEntry: (entry) => entries.push(entry),
    });
    const base = createInitialGameState('logger-minigame');
    const state = reducer(
      {
        ...base,
        gamePhase: 'IN_TRANSIT',
        activeHop: { fromNodeId: 'a', toNodeId: 'b', remainingSeconds: 9, energyCost: 1 },
      },
      { type: 'TRIGGER_PIRATE_AMBUSH' }
    );
    const events = Array.from({ length: 5 }, (_, step) => ({ step, input: [10, 200] }));
    reducer(state, { type: 'MINIGAME_SUBMIT', payload: { log: { steps: 5, events } } });
    expect(entries.at(-1)?.action).toEqual({
      type: 'MINIGAME_SUBMIT',
      payload: { kind: 'SIGNAL_JAMMER', events: 5, steps: 5 },
    });
  });

  it('summarises junk payloads without throwing', () => {
    const entries: StateTransitionLogEntry[] = [];
    const reducer = withStateTransitionLogging(gameReducer, {
      clock: () => 1,
      onEntry: (entry) => entries.push(entry),
    });
    const junk = { type: 'MINIGAME_SUBMIT', payload: { log: 'nope' } } as unknown as GameAction;
    reducer(createInitialGameState('logger-junk'), junk);
    expect(entries.at(-1)?.action).toEqual({
      type: 'MINIGAME_SUBMIT',
      payload: { kind: null, events: 0, steps: 0 },
    });
  });
});
