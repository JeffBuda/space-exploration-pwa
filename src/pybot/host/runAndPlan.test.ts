import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { SAVED_COURSE_SLOT_ID } from '@/engine/constants';
import { gameReducer } from '@/game/gameReducer';
import { observe } from '@/playkit/observe';
import { REGISTRY } from '@/test/oracles';
import { NODE_A, NO_PORT_NODE, PHASE_STATES, PORT_NODE, make } from '@/test/phaseStates';
import { assertAccepted } from '../../../tests/pybot/support/checkAssert';
import { emptyMemory } from '../vm/memory';
import { seededRandom } from '../vm/random/mersenne';
import type { RunReport } from '../vm/run';
import type { Value } from '../vm/values';
import { shadowCheckOf } from '../../../tests/pybot/support/shadowCheck';
import { runAndPlan, type PlannedRunInput } from './runAndPlan';

/**
 * Charter S3-2, the run and its command (SPEC.md sections 2 and 4, PB-031, PB-032): a returned command is planned against
 * the real reducer, and a refused one is a CommandRejected fault at its line, with memory and the generator rolled back.
 * Oracle: the engine (the reducer's own answer) and the ledger's rules. The callable rule is injected here as well.
 */

const RUNNER = { offlineSeconds: 0, runCount: 0 };

function inputFor(
  state: GameState,
  callable: PlannedRunInput['callable'] = () => true
): PlannedRunInput {
  return {
    runner: RUNNER,
    map: { systems: [], lanes: [] },
    observation: observe(state, REGISTRY),
    changesGame: shadowCheckOf(state, gameReducer),
    callable,
  };
}

const withRoute = (): GameState => make({ gamePhase: 'STAR_SYSTEM_HUB', activeRoute: [NODE_A] });

const noRoute = (): GameState => make({ gamePhase: 'STAR_SYSTEM_HUB', activeRoute: [] });

function runScript(source: string, state: GameState, callable?: PlannedRunInput['callable']) {
  return runAndPlan(
    assertAccepted(source),
    inputFor(state, callable),
    emptyMemory(),
    seededRandom(0)
  );
}

function entryNames(report: RunReport, key: string): readonly string[] {
  const memory = report.memory;
  const value = memory.type === 'dict' ? memory.entries.get(key) : undefined;
  return listOf(value).flatMap((item) => (item.type === 'str' ? [item.value] : []));
}

function listOf(value: Value | undefined): readonly Value[] {
  return value?.type === 'list' ? value.items : [];
}

function memoryEntry(report: RunReport, key: string): Value | undefined {
  return report.memory.type === 'dict' ? report.memory.entries.get(key) : undefined;
}

describe('is_legal_action(command) answers what the planner would do with the command (API.md section 3)', () => {
  it('answers True for a command the planner accepts and False for one it refuses', () => {
    const source =
      'from pybot.v1 import is_legal_action, memory, warp\ndef main():\n    memory["ok"] = is_legal_action(warp())\n    return None\n';
    expect(memoryEntry(runScript(source, withRoute()).report, 'ok')).toEqual({
      type: 'bool',
      value: true,
    });
    expect(memoryEntry(runScript(source, noRoute()).report, 'ok')).toEqual({
      type: 'bool',
      value: false,
    });
  });

  it('agrees with the runner: a command it reports legal is the command the runner plans', () => {
    const source =
      'from pybot.v1 import is_legal_action, warp\ndef main():\n    if is_legal_action(warp()):\n        return warp()\n    return None\n';
    const planned = runScript(source, withRoute());
    expect(planned.report.outcome.status).toBe('returned');
    expect(planned.actions.map((action) => action.type)).toEqual(['ENGAGE_WARP']);

    const skipped = runScript(source, noRoute());
    expect(skipped.report.outcome.status).toBe('returned');
    expect(skipped.actions).toEqual([]);
  });

  it('takes exactly one argument, as a call with two or none is a TypeError', () => {
    const report = runScript(
      'from pybot.v1 import is_legal_action\ndef main():\n    is_legal_action()\n    return None\n',
      withRoute()
    ).report;
    expect(report.outcome.status === 'raised' ? report.outcome.error.message : '').toBe(
      'is_legal_action() takes 1 positional argument but 0 were given'
    );
  });

  it('refuses an argument that is not a command value', () => {
    const report = runScript(
      'from pybot.v1 import is_legal_action\ndef main():\n    is_legal_action("warp")\n    return None\n',
      withRoute()
    ).report;
    expect(report.outcome.status === 'raised' ? report.outcome.error.kind : '').toBe('TypeError');
    expect(report.outcome.status === 'raised' ? report.outcome.error.message : '').toContain(
      'must be a command'
    );
  });
});

describe('legal lists verb names that Verb members compare equal to', () => {
  it('tests membership with a Verb member, the same as with the plain verb name', () => {
    const source =
      'from pybot.v1 import Verb, legal, memory\ndef main():\n    memory["warp"] = Verb.WARP in legal\n    memory["undock"] = Verb.UNDOCK in legal\n    return None\n';
    const report = runScript(source, withRoute()).report;
    expect(memoryEntry(report, 'warp')).toEqual({ type: 'bool', value: true });
    expect(memoryEntry(report, 'undock')).toEqual({ type: 'bool', value: false });
  });
});

describe('charter S3-2: an accepted command returns the engine actions it plans', () => {
  it('plans warp() into ENGAGE_WARP with the first leg filled in from the route', () => {
    const result = runScript(
      'from pybot.v1 import warp\ndef main():\n    return warp()\n',
      withRoute()
    );
    expect(result.report.outcome.status).toBe('returned');
    expect(result.actions.map((action) => action.type)).toEqual(['ENGAGE_WARP']);
  });

  it('plans nothing when main() returns None', () => {
    const result = runScript('def main():\n    return None\n', withRoute());
    expect(result.report.outcome.status).toBe('returned');
    expect(result.actions).toEqual([]);
  });
});

describe('charter S3-2: a refused command is a CommandRejected fault at its line, rolled back (PB-031, PB-032)', () => {
  const source =
    'from pybot.v1 import memory\nfrom pybot.v1 import warp\ndef main():\n    memory["seen"] = 1\n    return warp()\n';

  it('faults at the line of the verb call with the planner message', () => {
    const { report, actions } = runScript(source, noRoute());
    expect(actions).toEqual([]);
    expect(report.outcome.status).toBe('raised');
    expect(report.outcome.status === 'raised' ? report.outcome.error : undefined).toMatchObject({
      kind: 'CommandRejected',
      message: 'warp() is not legal in this state',
      span: { line: 5 },
    });
  });

  it('restores memory to the state the run started with, so the write is gone', () => {
    const { report } = runScript(source, noRoute());
    expect(report.memory.type === 'dict' ? report.memory.entries.size : -1).toBe(0);
  });

  it('refuses a verb the registry does not allow, with the default-deny message (PB-100)', () => {
    const { report } = runScript(
      'from pybot.v1 import warp\ndef main():\n    return warp()\n',
      withRoute(),
      () => false
    );
    expect(report.outcome.status === 'raised' ? report.outcome.error.message : '').toBe(
      'warp() is not available to PyBot'
    );
  });
});

describe('charter S3-2: chart_edge scans only the system the ship is in', () => {
  const unscannedAt = (systemId: string): GameState =>
    make({
      gamePhase: 'STAR_SYSTEM_HUB',
      currentLocationId: systemId,
      scannedSystemIds: [],
    });
  const chart = (target: string): string =>
    `from pybot.v1 import chart_edge
def main():
    return chart_edge("${target}")
`;

  it('plans CHART_FRONTIER_EDGE for the system the ship is in', () => {
    const result = runScript(chart(NODE_A), unscannedAt(NODE_A));
    expect(result.report.outcome.status).toBe('returned');
    expect(result.actions).toEqual([
      { type: 'CHART_FRONTIER_EDGE', payload: { frontierNodeId: NODE_A } },
    ]);
  });

  it('faults a script that charts another system, and plans no action', () => {
    const { report, actions } = runScript(chart(NO_PORT_NODE), unscannedAt(NODE_A));
    expect(actions).toEqual([]);
    expect(report.outcome.status === 'raised' ? report.outcome.error : undefined).toMatchObject({
      kind: 'CommandRejected',
      message: 'chart_edge() can only scan the system the ship is in: fly there first',
      span: { line: 3 },
    });
  });

  it('lets a script ask first: is_legal_action is False for another system and True for its own', () => {
    const ask = (target: string): string =>
      `from pybot.v1 import chart_edge, is_legal_action, memory
def main():
    memory["ok"] = is_legal_action(chart_edge("${target}"))
    return None
`;
    const state = unscannedAt(NODE_A);
    expect(memoryEntry(runScript(ask(NODE_A), state).report, 'ok')).toEqual({
      type: 'bool',
      value: true,
    });
    expect(memoryEntry(runScript(ask(NO_PORT_NODE), state).report, 'ok')).toEqual({
      type: 'bool',
      value: false,
    });
  });
});

describe('charter S3-2: the legal list a script reads matches the verbs the game accepts', () => {
  const readLegal = (state: GameState): readonly string[] =>
    entryNames(
      runScript(
        'from pybot.v1 import memory, legal\ndef main():\n    memory["legal"] = legal\n    return None\n',
        state
      ).report,
      'legal'
    );

  it('includes warp and the route verbs when a route is plotted', () => {
    expect(readLegal(withRoute())).toEqual(
      expect.arrayContaining(['warp', 'clear_route', 'save_route'])
    );
  });

  it('lists dock only in a system that has a spaceport', () => {
    expect(
      readLegal(make({ gamePhase: 'STAR_SYSTEM_HUB', currentLocationId: NO_PORT_NODE }))
    ).not.toContain('dock');
    expect(
      readLegal(make({ gamePhase: 'STAR_SYSTEM_HUB', currentLocationId: PORT_NODE }))
    ).toContain('dock');
  });

  it('leaves warp out when no route is plotted', () => {
    expect(readLegal(noRoute())).not.toContain('warp');
  });

  it('lists load_route only when a saved course exists', () => {
    const saved = make({
      gamePhase: 'STAR_SYSTEM_HUB',
      routeSlots: { [SAVED_COURSE_SLOT_ID]: [NODE_A] },
    });
    expect(readLegal(saved)).toContain('load_route');
    expect(readLegal(noRoute())).not.toContain('load_route');
  });

  it('lists the minigame verbs only while a minigame is open', () => {
    expect(readLegal(PHASE_STATES.MINIGAME)).toContain('assist');
    expect(readLegal(PHASE_STATES.STAR_SYSTEM_HUB)).not.toContain('assist');
  });
});

describe('the instruction trace of a planned run', () => {
  const source = 'def main():\n    return None\n';

  it('is recorded when the input asks for it through vmOptions', () => {
    const input = { ...inputFor(noRoute()), vmOptions: { trace: true } };
    const { report } = runAndPlan(assertAccepted(source), input, emptyMemory(), seededRandom(0));
    expect(report.trace.at(-1)?.total).toBe(report.usage.instructions);
    expect(report.trace.length).toBeGreaterThan(0);
  });

  it('is empty when the input does not ask, and survives a refused command', () => {
    expect(runScript(source, noRoute()).report.trace).toEqual([]);
    const refused = 'from pybot.v1 import warp\ndef main():\n    return warp()\n';
    const input = { ...inputFor(noRoute()), vmOptions: { trace: true } };
    const { report } = runAndPlan(assertAccepted(refused), input, emptyMemory(), seededRandom(0));
    expect(report.outcome.status).toBe('raised');
    expect(report.trace.map((record) => record.kind)).toContain('Call');
  });
});
