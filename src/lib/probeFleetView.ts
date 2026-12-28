/**
 * View models for Comms ▸ Probes: one row per probe (flying first, then lost contact) and the
 * detail screen of one probe. Pure functions over engine state: every name a player reads is
 * resolved here from the ids the engine stores.
 */
import { ELEMENTS } from '@/lib/elements';
import { formatDuration } from '@/lib/game';
import {
  buildProbeMarkers,
  plural,
  probeLabel,
  probeName,
  rangeLeftLY,
  type ProbeLaunchView,
} from '@/lib/probeView';
import {
  probeCanvasPoint,
  systemCanvasPoint,
  type CanvasPoint,
  type MapFocusRequest,
} from '@/lib/probeMapPoint';
import { lookup } from '@/lib/records';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { StarNode } from '@/engine/mapTypes';
import type {
  ActiveProbe,
  LostProbe,
  ProbeDirection,
  ProbeFindings,
  ProbeLogLevel,
  ProbeRetireReason,
} from '@/engine/probe.types';

/** Where a probe is in its life, as the list and badges show it. */
export type ProbeRowStatus = 'flying' | 'faulted' | 'lost';

export interface ProbeRowView {
  readonly id: string;
  readonly name: string;
  readonly status: ProbeRowStatus;
  readonly statusLabel: string;
  /** "→ Vega in 2m 10s", "Faulted at Vega" or "Lost at Vega · out of range". */
  readonly progress: string;
  /** "2 systems · 5 bodies · 3 elements". */
  readonly counts: string;
}

export interface ProbeFleetRows {
  readonly active: readonly ProbeRowView[];
  readonly lost: readonly ProbeRowView[];
}

export interface ProbeFact {
  readonly label: string;
  readonly value: string;
}

/** What a probe was first to find, by name; systems are the stops of its route. */
export interface ProbeFindingsView {
  readonly systems: readonly string[];
  readonly bodies: readonly string[];
  readonly elements: readonly string[];
}

export interface ProbeLogLine {
  readonly time: string;
  readonly level: ProbeLogLevel;
  readonly message: string;
}

export interface ProbeDetailView {
  readonly id: string;
  readonly name: string;
  readonly status: ProbeRowStatus;
  readonly statusLabel: string;
  readonly facts: readonly ProbeFact[];
  readonly counts: string;
  /** Null for a probe launched before findings were recorded: only the counts are known. */
  readonly findings: ProbeFindingsView | null;
  /** System names in the order the probe reached them, origin first. */
  readonly route: readonly string[];
  /** Newest first. */
  readonly logs: readonly ProbeLogLine[];
  readonly jumpLabel: string;
}

export const REASON_TEXT: Readonly<Record<ProbeRetireReason, string>> = {
  out_of_range: 'out of range',
  dead_end: 'no lane left to fly',
};

function systemName(state: GameState, systemId: string): string {
  return lookup(state.universeNodes, systemId)?.name ?? systemId;
}

/** The name of a system the player has revealed; any other reads as uncharted space. */
export function knownSystemName(state: GameState, systemId: string): string {
  return state.revealedNodeIds.includes(systemId) ? systemName(state, systemId) : 'uncharted space';
}

function countsText(systems: number, bodies: number, elements: number): string {
  return [
    plural(systems, 'system'),
    plural(bodies, 'body', 'bodies'),
    plural(elements, 'element'),
  ].join(' · ');
}

function isFaulted(probe: ActiveProbe): boolean {
  return probe.status === 'faulted' || probe.fault !== null;
}

function activeProgress(state: GameState, probe: ActiveProbe): string {
  if (isFaulted(probe)) return `Faulted at ${systemName(state, probe.currentNodeId)}`;
  return `→ ${knownSystemName(state, probe.legToNodeId)} in ${formatDuration(probe.legRemainingSeconds)}`;
}

function lostProgress(state: GameState, lost: LostProbe): string {
  return `Lost at ${systemName(state, lost.lastSystemId)} · ${REASON_TEXT[lost.reason]}`;
}

function activeRow(state: GameState, probe: ActiveProbe): ProbeRowView {
  const faulted = isFaulted(probe);
  return {
    id: probe.id,
    name: probeLabel(probe),
    status: faulted ? 'faulted' : 'flying',
    statusLabel: faulted ? 'Faulted' : 'In flight',
    progress: activeProgress(state, probe),
    counts: countsText(
      probe.discoveredCount,
      probe.bodiesScannedCount,
      probe.elementsCatalogedCount
    ),
  };
}

function lostRow(state: GameState, lost: LostProbe): ProbeRowView {
  return {
    id: lost.id,
    name: probeLabel(lost),
    status: 'lost',
    statusLabel: 'Lost contact',
    progress: lostProgress(state, lost),
    counts: countsText(lost.discoveredCount, lost.bodiesScannedCount, lost.elementsCatalogedCount),
  };
}

/** Every probe as a row: flying and faulted newest launch first, then lost newest loss first. */
export function buildProbeRows(state: GameState): ProbeFleetRows {
  return {
    active: [...state.activeProbes]
      .sort((a, b) => b.seqId - a.seqId)
      .map((probe) => activeRow(state, probe)),
    lost: [...(state.lostProbes ?? [])].reverse().map((lost) => lostRow(state, lost)),
  };
}

function bodyNamesById(state: GameState): ReadonlyMap<string, string> {
  return new Map(
    Object.values(state.universeBodies).flatMap((bodies) =>
      bodies.map((body): [string, string] => [body.id, body.name])
    )
  );
}

function elementLabel(atomicNumber: number): string {
  const element = ELEMENTS.at(atomicNumber - 1);
  return element ? `${element.name} (${element.symbol})` : `Element ${String(atomicNumber)}`;
}

function findingsView(
  state: GameState,
  route: readonly string[],
  findings: ProbeFindings | undefined
): ProbeFindingsView | null {
  if (findings === undefined) return null;
  const bodyNames = bodyNamesById(state);
  return {
    systems: route.slice(1),
    bodies: findings.bodyIds.map((id) => bodyNames.get(id) ?? id),
    elements: findings.elementIds.map(elementLabel),
  };
}

/** Game seconds as the Log shows them: `T+1m 30s`. */
export function gameClock(atSeconds: number): string {
  return `T+${formatDuration(atSeconds)}`;
}

function logLines(logs: ActiveProbe['logs']): readonly ProbeLogLine[] {
  return [...logs].reverse().map((entry) => ({
    time: gameClock(entry.atSeconds),
    level: entry.level,
    message: entry.message,
  }));
}

function headingText(direction: ProbeDirection, resolved: ProbeDirection): string {
  return resolved === direction ? direction : `${direction} (flew ${resolved})`;
}

/** The facts both a flying and a lost probe have. */
function sharedFacts(
  state: GameState,
  probe: Pick<
    ActiveProbe,
    | 'tierId'
    | 'originNodeId'
    | 'direction'
    | 'resolvedDirection'
    | 'maxRangeLY'
    | 'launchedAtSeconds'
  >,
  rangeLeft: number
): readonly ProbeFact[] {
  const launched = probe.launchedAtSeconds;
  return [
    { label: 'Class', value: probeName(probe.tierId) },
    {
      label: 'Launched from',
      value:
        launched === undefined
          ? systemName(state, probe.originNodeId)
          : `${systemName(state, probe.originNodeId)} · ${gameClock(launched)}`,
    },
    { label: 'Heading', value: headingText(probe.direction, probe.resolvedDirection) },
    { label: 'Range left', value: `${String(rangeLeft)} of ${String(probe.maxRangeLY)} LY` },
  ];
}

function activeStateFact(state: GameState, probe: ActiveProbe): ProbeFact {
  if (probe.fault !== null) {
    return { label: 'Fault', value: `${probe.fault.kind} at line ${String(probe.fault.line)}` };
  }
  return { label: 'Next stop', value: activeProgress(state, probe) };
}

function activeDetail(state: GameState, probe: ActiveProbe): ProbeDetailView {
  const route = probe.visitedNodeIds.map((id) => systemName(state, id));
  const row = activeRow(state, probe);
  return {
    id: probe.id,
    name: row.name,
    status: row.status,
    statusLabel: row.statusLabel,
    facts: [...sharedFacts(state, probe, rangeLeftLY(probe)), activeStateFact(state, probe)],
    counts: row.counts,
    findings: findingsView(state, route, probe.findings),
    route,
    logs: logLines(probe.logs),
    jumpLabel: 'Show on star map',
  };
}

function lostDetail(state: GameState, lost: LostProbe): ProbeDetailView {
  const route = lost.visitedNodeIds.map((id) => systemName(state, id));
  const row = lostRow(state, lost);
  return {
    id: lost.id,
    name: row.name,
    status: 'lost',
    statusLabel: row.statusLabel,
    facts: [
      ...sharedFacts(state, lost, lost.remainingRangeLY),
      {
        label: 'Lost contact',
        value: `${row.progress.replace('Lost at ', '')} · ${gameClock(lost.lostAtSeconds)}`,
      },
    ],
    counts: row.counts,
    findings: findingsView(state, route, lost.findings),
    route,
    logs: logLines(lost.logs),
    jumpLabel: 'Show last system on star map',
  };
}

/** The detail screen of the probe `probeId`, flying or lost; null when no such probe exists. */
export function buildProbeDetail(state: GameState, probeId: string): ProbeDetailView | null {
  const probe = state.activeProbes.find((candidate) => candidate.id === probeId);
  if (probe) return activeDetail(state, probe);
  const lost = (state.lostProbes ?? []).find((candidate) => candidate.id === probeId);
  return lost ? lostDetail(state, lost) : null;
}

/** Where the map should centre to show a probe: its marker, or a lost probe's last system. */
export function probeFocusPoint(
  state: GameState,
  probeId: string,
  nodes: Readonly<Record<string, StarNode>>
): CanvasPoint | null {
  const marker = buildProbeMarkers(state.activeProbes).find(
    (candidate) => candidate.id === probeId
  );
  if (marker) return probeCanvasPoint(marker, nodes);
  const lost = (state.lostProbes ?? []).find((candidate) => candidate.id === probeId);
  return lost ? systemCanvasPoint(nodes, lost.lastSystemId) : null;
}

/** The Probes tab's own UI state (never saved) and how it reaches the map. */
export interface ProbeUiControl {
  /** The probe opened from the list; null shows the list. */
  readonly selectedId: string | null;
  readonly select: (probeId: string | null) => void;
  /** The latest "show on map" request; the map centres on it once. */
  readonly focusRequest: MapFocusRequest | null;
  readonly jump: (probeId: string) => void;
}

/** Everything Comms ▸ Probes renders, resolved once per render from engine state. */
export interface ProbesTabView {
  readonly launch: ProbeLaunchView;
  readonly rows: ProbeFleetRows;
  /** The selected probe in full; null shows the list. */
  readonly detail: ProbeDetailView | null;
  readonly onSelect: (probeId: string | null) => void;
  readonly onJump: (probeId: string) => void;
}

export function buildProbesTabView(
  state: GameState,
  launch: ProbeLaunchView,
  ui: ProbeUiControl
): ProbesTabView {
  return {
    launch,
    rows: buildProbeRows(state),
    detail: ui.selectedId === null ? null : buildProbeDetail(state, ui.selectedId),
    onSelect: ui.select,
    onJump: ui.jump,
  };
}
