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

describe('charter S3-2: an accepted command returns the engine actions it plans', () => {
  it('plans warp() into ENGAGE_WARP with the first leg filled in from the route', () => {
    const result = runScript(
      'from pybot.commands import warp\ndef main():\n    return warp()\n',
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
    'from pybot.state import memory\nfrom pybot.commands import warp\ndef main():\n    memory["seen"] = 1\n    return warp()\n';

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
      'from pybot.commands import warp\ndef main():\n    return warp()\n',
      withRoute(),
      () => false
    );
    expect(report.outcome.status === 'raised' ? report.outcome.error.message : '').toBe(
      'warp() is not available to PyBot'
    );
  });
});

describe('charter S3-2: the legal list a script reads matches the verbs the game accepts', () => {
  const readLegal = (state: GameState): readonly string[] =>
    entryNames(
      runScript(
        'from pybot.state import memory, legal\ndef main():\n    memory["legal"] = legal\n    return None\n',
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
