/**
 * Glue bridging the pure Python probe VM (`src/pybot/host/probeHost.ts`) to
 * the language-blind engine `ProbeTurnEvaluator` contract (`src/engine/probe.types.ts`).
 *
 * Lives under `src/lib/pybot*` so `.dependency-cruiser.cjs` and `eslint.config.js`
 * keep `src/engine/` completely language-blind while both live ticks and offline
 * catch-up can evaluate programmable probe Python scripts deterministically.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { entityTurnRngScope } from '@/engine/npcEngine';
import { nearestCompassDirection, nodeAt, PROBE_DIRECTIONS } from '@/engine/probeBearing';
import type {
  ActiveProbe,
  ProbeDirection,
  ProbeLogEntry,
  ProbeLogLevel,
  ProbeTurnDecision,
  ProbeTurnEvaluator,
} from '@/engine/probe.types';
import { ELEMENTS } from '@/lib/elements';
import { seedPyBotRng } from '@/lib/pybotRng';
import { formatDebugVmLogs } from '@/lib/pybotRuntime';
import { appendPyBotVmLog } from '@/lib/pybotVmLog';
import { lookup } from '@/lib/records';
import {
  runProbeScript,
  type ProbeBodySnapshot,
  type ProbeEdgeSnapshot,
  type ProbeHostContext,
} from '@/pybot/host/probeHost';
import type { ProbeLogLine } from '@/pybot/vm/debugTypes';

const SYMBOL_TO_ATOMIC: Readonly<Record<string, number>> = Object.fromEntries(
  ELEMENTS.map((element) => [element.symbol, element.atomicNumber])
);

function isProbeDirection(value: string): value is ProbeDirection {
  return PROBE_DIRECTIONS.some((direction) => direction === value);
}

function toEngineLogLevel(level: ProbeLogLine['level']): ProbeLogLevel {
  if (level === 'warn' || level === 'error') return level;
  return 'info';
}

/** Build a strictly fog-safe `ProbeHostContext` for one probe at its current system. */
export function buildProbeHostContext(state: GameState, probe: ActiveProbe): ProbeHostContext {
  const systemId = probe.currentNodeId;
  const scannedSystems = new Set(state.scannedSystemIds);
  const scannedBodies = new Set(state.scannedBodyIds);
  const discovered = new Set(state.discoveredElementIds);
  const revealedNodes = new Set(state.revealedNodeIds);
  const chartedEdges = new Set(state.probeChartedEdgeIds);
  const currentSystemScanned = scannedSystems.has(systemId);

  const bodies = state.universeBodies[systemId] ?? [];
  const currentSystemBodies: readonly ProbeBodySnapshot[] = bodies.map((body) => {
    const scanned = scannedBodies.has(body.id);
    if (!scanned) {
      return {
        id: body.id,
        name: body.name,
        kind: body.kind,
        scanned: false,
      };
    }
    const elementsCataloged =
      body.minableElements.length > 0 &&
      body.minableElements.every((symbol) => {
        const atomic = lookup(SYMBOL_TO_ATOMIC, symbol);
        return atomic !== undefined && discovered.has(atomic);
      });
    return {
      id: body.id,
      name: body.name,
      kind: body.kind,
      scanned: true,
      safety: body.safety,
      elements: body.minableElements,
      elementsCataloged,
    };
  });

  const from = nodeAt(state.universeNodes, systemId);
  const outgoingEdges: readonly ProbeEdgeSnapshot[] = from
    ? state.universeEdges.flatMap((edge): ProbeEdgeSnapshot[] => {
        const toNodeId =
          edge.sourceId === systemId
            ? edge.targetId
            : edge.targetId === systemId
              ? edge.sourceId
              : null;
        if (toNodeId === null) return [];
        const to = nodeAt(state.universeNodes, toNodeId);
        if (!to) return [];
        const bearing = nearestCompassDirection(to.x - from.x, to.y - from.y);
        const revealed =
          revealedNodes.has(toNodeId) &&
          (currentSystemScanned || scannedSystems.has(toNodeId) || chartedEdges.has(edge.id));
        return [{ edgeId: edge.id, toNodeId, bearing, distanceLY: edge.distanceLY, revealed }];
      })
    : [];

  return {
    probeId: probe.id,
    tierId: probe.tierId,
    status: probe.status,
    direction: probe.direction,
    resolvedDirection: probe.resolvedDirection,
    currentNodeId: systemId,
    currentSystemScanned,
    remainingRangeLY: probe.remainingRangeLY,
    maxRangeLY: probe.maxRangeLY,
    visitedNodeIds: probe.visitedNodeIds,
    turnIndex: probe.turnIndex,
    currentSystemBodies,
    outgoingEdges,
  };
}

/**
 * Create a `ProbeTurnEvaluator` backed by the explicit-import Python VM (`debugMode: 'noop'`).
 * Safe for both live ticks and deterministic offline catch-up; logs VM metrics and in-game
 * `pybot.v1.debug` no-op calls to the `PythonVM` observability store.
 */
export function createPyBotProbeTurnEvaluator(
  state: GameState,
  nowMs: () => number = () => 0
): ProbeTurnEvaluator {
  return (probe: ActiveProbe, atSeconds: number): ProbeTurnDecision | null => {
    const source = probe.source.trim();
    if (source === '') return null;

    const context = buildProbeHostContext(state, probe);
    const rng =
      probe.rng.words.length === 624
        ? probe.rng
        : seedPyBotRng(entityTurnRngScope(state.originalSeed, probe.id, probe.turnIndex));
    const startedAt = nowMs();
    const result = runProbeScript(
      context,
      source,
      { memory: probe.memory, rng },
      { debugMode: 'noop', trace: true }
    );
    const finishedAt = nowMs();
    const elapsedMs = Math.max(0, Math.round((finishedAt - startedAt) * 100) / 100);
    const debugLogEntries = formatDebugVmLogs(
      result.debugEvents,
      atSeconds,
      'probe',
      probe.id,
      result.usage.memoryBytes
    );
    appendPyBotVmLog(
      [
        ...debugLogEntries,
        {
          elapsedSeconds: atSeconds,
          entityKind: 'probe',
          entityId: probe.id,
          instructions: result.usage.instructions,
          peakStack: result.usage.peakStack,
          allocations: result.usage.allocations,
          memoryBytes: result.usage.memoryBytes,
          elapsedMs,
          faultKind: result.fault?.kind,
          trace: result.trace,
          message: result.fault
            ? `Probe ${probe.id} fault ${result.fault.kind} L${result.fault.line} (${result.usage.instructions} ops, ${elapsedMs}ms)`
            : `Probe ${probe.id} turn #${probe.turnIndex} (${result.usage.instructions} ops, stack ${result.usage.peakStack}, ${elapsedMs}ms, ${result.usage.memoryBytes} B)`,
        },
      ],
      finishedAt
    );

    const logs: readonly ProbeLogEntry[] = result.logs.map((line) => ({
      atSeconds,
      level: toEngineLogLevel(line.level),
      message: line.message,
    }));

    if (!result.ok || result.fault !== null) {
      return {
        memory: result.memory,
        rng: result.rng,
        fault: result.fault,
        logs,
      };
    }

    const nextDirection =
      result.command?.kind === 'next_hop_toward' && isProbeDirection(result.command.bearing)
        ? result.command.bearing
        : undefined;

    return {
      nextDirection,
      memory: result.memory,
      rng: result.rng,
      fault: null,
      logs,
    };
  };
}
