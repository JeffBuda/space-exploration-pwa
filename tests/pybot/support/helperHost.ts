import { expect } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { getEdgeTravelMetrics, getKnownUniverseSubgraph } from '@/engine/starMapDiscovery';
import { observe } from '@/playkit/observe';
import { REGISTRY } from '@/test/oracles';
import type { KnownMap } from '../../../src/pybot/queries/knownMap';
import { hostOf, type HostInput } from '../../../src/pybot/host/hostScope';
import { emptyMemory } from '../../../src/pybot/vm/memory';
import { seededRandom } from '../../../src/pybot/vm/random/mersenne';
import { runProgram, type RunReport } from '../../../src/pybot/vm/run';
import type { Value } from '../../../src/pybot/vm/values';
import { assertAccepted } from './checkAssert';

/** The runner's clock for a run that is not a wake run (SPEC.md section 3). */
export const RUNNER = { offlineSeconds: 0, runCount: 0 };

/** The map a script may see, built with the engine's own fog rule and travel costs (S3-3; the caller's job from S4). */
export function knownMapOf(state: GameState): KnownMap {
  const { knownNodes, knownEdges } = getKnownUniverseSubgraph(
    state.universeNodes,
    state.universeEdges,
    state.revealedNodeIds,
    state.scannedSystemIds,
    state.probeChartedEdgeIds
  );
  return {
    systems: Object.values(knownNodes).map((node) => ({
      id: node.id,
      hasSpaceport: node.hasSpaceport,
    })),
    lanes: knownEdges.map((edge) => {
      const metrics = getEdgeTravelMetrics(edge.distanceLY);
      return {
        id: edge.id,
        sourceId: edge.sourceId,
        targetId: edge.targetId,
        energyCost: metrics.energyCost,
        durationSeconds: metrics.durationSeconds,
      };
    }),
  };
}

export function hostInputOf(state: GameState): HostInput {
  return { observation: observe(state, REGISTRY), runner: RUNNER, map: knownMapOf(state) };
}

/** Runs a checked script against a state's host, with a fresh memory and a seed-0 generator. */
export function runWithState(source: string, state: GameState): RunReport {
  return runProgram(
    assertAccepted(source),
    seededRandom(0),
    emptyMemory(),
    hostOf(hostInputOf(state))
  );
}

const ALL_HELPERS =
  'from pybot.helpers import sort_by, max_by, min_by, survey_step, mine_step, trade_step, travel_step, minigame_step';

/** A `main` that returns one helper call, behind explicit helper imports. */
export const returning = (expression: string): string =>
  `${ALL_HELPERS}\n\ndef main():\n    return ${expression}\n`;

/**
 * What a run returned, as a short text: `none`, or the verb and its arguments, such as `orbit(sol-b2)`. A run that
 * faulted fails the test, so a helper's refusal is never mistaken for a quiet None.
 */
export function returnedCommand(report: RunReport): string {
  expect(report.outcome.status, JSON.stringify(report.outcome)).toBe('returned');
  if (report.outcome.status !== 'returned') {
    throw new Error('unreachable: the assertion above failed');
  }
  return describeValue(report.outcome.value);
}

function describeValue(value: Value): string {
  if (value.type === 'None') return 'none';
  if (value.type !== 'command') return `not a command: ${value.type}`;
  const args = value.args.map((arg) => (typeof arg === 'number' ? String(arg) : arg));
  return `${value.verb}(${args.join(', ')})`;
}
