/**
 * Read-only probe reports: the summary of every probe, and the drill-down into one active probe
 * (status, cataloged discoveries, fault diagnostics, findings, route, and range left). Every
 * figure comes from stored probe state. A field the game does not keep is said to be untracked,
 * never guessed. Pure.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import type { ActiveProbe } from '@/engine/probe.types';
import {
  PROBE_SPECS,
  PROBE_TIER_IDS,
  formatProbeNotice,
  probeName,
  rangeLeftLY,
} from '@/lib/probeView';
import { knownSystemName } from '@/lib/probeFleetView';
import { countdownText, plural, readOnlyPlan, systemNameOf } from './copilotPlanSupport';
import { planProbeFacts } from './copilotProbeFactsPlanner';
import { pickProbeRecord } from './copilotProbePick';
import type { CopilotCardRow, CopilotPlan } from './copilotTypes';
import type { ProbeAspect, ProbeDetailCommand } from './copilotProbeTypes';

const NOT_TRACKED = 'Not tracked by the game';

function ownedLine(state: GameState): string {
  return PROBE_TIER_IDS.map(
    (tierId) => `${PROBE_SPECS[tierId].name} × ${state.probes[tierId]}`
  ).join(', ');
}

/** "Recon Probe Mk I × 2, Recon Probe Mk II × 0, Recon Probe Mk III × 0 (1 in flight)". */
export function probeLine(state: GameState): string {
  return `${ownedLine(state)} (${state.activeProbes.length} in flight)`;
}

function nextSystemOf(state: GameState, probe: ActiveProbe): string {
  return knownSystemName(state, probe.legToNodeId);
}

function statusLabel(probe: ActiveProbe): string {
  if (probe.status === 'faulted' || probe.fault !== null) return 'Faulted';
  return probe.status === 'traveling' ? 'In flight' : 'Active';
}

/** "Aldrin-1, probe-1-recon_mk1-N": the name (when the probe has one) and the id, for a reply's parenthesis. */
function nameAndId(probe: ActiveProbe): string {
  return probe.name === undefined ? probe.id : `${probe.name}, ${probe.id}`;
}

function nextTaskValue(state: GameState, probe: ActiveProbe): string {
  if (probe.status === 'faulted' || probe.fault !== null) {
    return probe.fault
      ? `Paused on ${probe.fault.kind} (line ${probe.fault.line})`
      : 'Paused on fault';
  }
  return `Flying to ${nextSystemOf(state, probe)}, arrives in ${countdownText(probe.legRemainingSeconds)}`;
}

function rangeValue(probe: ActiveProbe): string {
  return `${rangeLeftLY(probe)} of ${PROBE_SPECS[probe.tierId].maxRangeLY} LY`;
}

function headingValue(probe: ActiveProbe): string {
  return probe.resolvedDirection !== probe.direction
    ? `${probe.direction} (fallback ${probe.resolvedDirection})`
    : probe.direction;
}

function flightRow(state: GameState, probe: ActiveProbe, index: number): CopilotCardRow {
  const detail =
    probe.status === 'faulted' || probe.fault !== null
      ? `faulted at ${systemNameOf(state, probe.currentNodeId)}`
      : `flying to ${nextSystemOf(state, probe)} (${countdownText(probe.legRemainingSeconds)})`;
  return {
    label:
      probe.name === undefined
        ? `Probe ${String(index + 1)} (${nameAndId(probe)})`
        : `${probe.name} (probe ${String(index + 1)})`,
    value: `${probeName(probe.tierId)} ${probe.direction}, ${detail}`,
  };
}

function summaryText(state: GameState): string {
  const flying = state.activeProbes.length;
  if (flying > 0) {
    const example = state.activeProbes.at(0)?.name;
    const ask = example === undefined ? '"probe 1 status"' : `"where is ${example}"`;
    return `Probes: ${probeLine(state)}. Ask about one by number or name, for example ${ask} or "probe 1 catalog".`;
  }
  return `Probes: ${probeLine(state)}. Buy more in the spaceport market; launch with "probe recon NE".`;
}

/** Every probe on board and in flight, numbered in flight order, plus the last one that lost contact. */
export function planProbeSummary(state: GameState): CopilotPlan {
  const rows: CopilotCardRow[] = [
    { label: 'Owned', value: ownedLine(state) },
    ...state.activeProbes.map((probe, index) => flightRow(state, probe, index)),
  ];
  if (state.latestRetiredProbeNotice) {
    rows.push({ label: 'Lost contact', value: formatProbeNotice(state.latestRetiredProbeNotice) });
  }
  return readOnlyPlan('Report probe status', {
    text: summaryText(state),
    card: { title: 'Probes', rows },
  });
}

function pluralBodies(count: number): string {
  return count === 1 ? '1 body' : `${count} bodies`;
}

function discoveriesSummary(probe: ActiveProbe): string {
  return `${plural(probe.discoveredCount, 'system')}, ${pluralBodies(probe.bodiesScannedCount)}, ${plural(probe.elementsCatalogedCount, 'element')}`;
}

function statusPlan(probe: ActiveProbe, index: number, state: GameState): CopilotPlan {
  const label = statusLabel(probe);
  const rows: CopilotCardRow[] = [
    { label: 'Status', value: label },
    { label: 'Probe', value: `${probeName(probe.tierId)}, heading ${headingValue(probe)}` },
    { label: 'Last system', value: systemNameOf(state, probe.currentNodeId) },
    { label: 'Current task', value: nextTaskValue(state, probe) },
    { label: 'Range left', value: rangeValue(probe) },
    { label: 'Turn index', value: String(probe.turnIndex) },
    { label: 'Discoveries', value: discoveriesSummary(probe) },
    { label: 'Operation time', value: NOT_TRACKED },
  ];
  return readOnlyPlan(`Report probe ${index} status`, {
    text: `Probe ${index} is ${label.toLowerCase()} (${nameAndId(probe)}) at ${systemNameOf(state, probe.currentNodeId)} (turn ${probe.turnIndex}, ${rangeValue(probe)} left).`,
    card: { title: `Probe ${index}`, rows },
  });
}

function catalogPlan(probe: ActiveProbe, index: number, state: GameState): CopilotPlan {
  const reached = probe.visitedNodeIds.slice(1).map((id) => systemNameOf(state, id));
  const rows: CopilotCardRow[] = [
    { label: 'Systems revealed', value: String(probe.discoveredCount) },
    { label: 'Bodies scanned', value: String(probe.bodiesScannedCount) },
    { label: 'Elements cataloged', value: String(probe.elementsCatalogedCount) },
  ];
  if (reached.length > 0) {
    rows.push({ label: 'Systems', value: reached.join(', ') });
  }
  const suffix = reached.length > 0 ? ` (${reached.join(', ')})` : '';
  return readOnlyPlan(`Report probe ${index} catalog`, {
    text: `Probe ${index} (${nameAndId(probe)}) cataloged ${discoveriesSummary(probe)}${suffix}.`,
    card: { title: `Probe ${index} Catalog`, rows },
  });
}

function faultPlan(probe: ActiveProbe, index: number): CopilotPlan {
  if (probe.fault === null) {
    return readOnlyPlan(`Report probe ${index} fault`, {
      text: `Probe ${index} (${nameAndId(probe)}) has no fault.`,
      card: {
        title: `Probe ${index} Fault`,
        rows: [
          { label: 'Status', value: statusLabel(probe) },
          { label: 'Fault', value: 'None' },
        ],
      },
    });
  }
  const { kind, line, col, message, stack } = probe.fault;
  const rows: CopilotCardRow[] = [
    { label: 'Status', value: 'Faulted' },
    { label: 'Fault', value: `${kind} at line ${line}, col ${col}` },
    { label: 'Message', value: message },
    { label: 'Script', value: probe.scriptName || 'default' },
  ];
  if (stack.length > 0) {
    rows.push({
      label: 'Call stack',
      value: stack.map((frame) => `${frame.name}:${frame.line}`).join(' → '),
    });
  }
  return readOnlyPlan(`Report probe ${index} fault`, {
    text: `Probe ${index} (${nameAndId(probe)}) faulted: ${kind} at line ${line} — ${message}.`,
    card: { title: `Probe ${index} Fault`, rows },
  });
}

/** Lanes and scan results are not kept per probe; Recon probes also scan what they reach. */
function untrackedNote(probe: ActiveProbe): string {
  return PROBE_SPECS[probe.tierId].scansSystems
    ? 'Lanes it charted and the systems its scans revealed are not recorded per probe.'
    : 'Lanes it charted are not recorded per probe.';
}

/** The systems the probe reached, which are the only ones it could have revealed. */
function findingsPlan(probe: ActiveProbe, index: number, state: GameState): CopilotPlan {
  const label = `Report what probe ${index} found`;
  const count = probe.discoveredCount;
  if (count === 0) {
    return readOnlyPlan(label, {
      text: `Probe ${index} has not reached a system yet. ${nextTaskValue(state, probe)}.`,
      card: { title: `Probe ${index}`, rows: [{ label: 'Systems reached', value: '0' }] },
    });
  }
  const names = probe.visitedNodeIds
    .slice(1)
    .map((id) => systemNameOf(state, id))
    .join(', ');
  return readOnlyPlan(label, {
    text: `Probe ${index} has reached ${plural(count, 'system')}: ${names}. ${untrackedNote(probe)}`,
    card: {
      title: `Probe ${index}`,
      rows: [
        { label: 'Systems reached', value: String(count) },
        { label: 'Systems', value: names },
      ],
    },
  });
}

function routePlan(probe: ActiveProbe, index: number, state: GameState): CopilotPlan {
  const route = probe.visitedNodeIds.map((id) => systemNameOf(state, id)).join(' → ');
  const rows: CopilotCardRow[] = [
    { label: 'Route', value: route },
    { label: 'Current task', value: nextTaskValue(state, probe) },
  ];
  return readOnlyPlan(`Report where probe ${index} has been`, {
    text: `Probe ${index} has been to ${route}. It is flying to ${nextSystemOf(state, probe)}.`,
    card: { title: `Probe ${index}`, rows },
  });
}

function rangePlan(probe: ActiveProbe, index: number): CopilotPlan {
  const rows: CopilotCardRow[] = [
    { label: 'Range left', value: rangeValue(probe) },
    { label: 'Operation time', value: NOT_TRACKED },
  ];
  return readOnlyPlan(`Report probe ${index} range`, {
    text: `Probe ${index} has ${rangeValue(probe)} of range left. Probes have no fuel gauge: range is the light-years of hyperlane they can still cover.`,
    card: { title: `Probe ${index}`, rows },
  });
}

type ActiveAspect = 'status' | 'route' | 'range' | 'catalog' | 'fault';

const ACTIVE_PLANS: Readonly<
  Record<ActiveAspect, (probe: ActiveProbe, index: number, state: GameState) => CopilotPlan>
> = {
  status: statusPlan,
  route: routePlan,
  range: rangePlan,
  catalog: catalogPlan,
  fault: (probe, index) => faultPlan(probe, index),
};

function isActiveAspect(aspect: ProbeAspect): aspect is ActiveAspect {
  return (
    aspect === 'status' ||
    aspect === 'route' ||
    aspect === 'range' ||
    aspect === 'catalog' ||
    aspect === 'fault'
  );
}

/**
 * One probe's report. A flying probe keeps its detailed status, route, range, catalog and fault
 * cards; where, log, launch facts and what it found (and every question about a lost probe) come
 * from its stored record. A question that names no probe gets the reason instead.
 */
export function planProbeDetail(command: ProbeDetailCommand, state: GameState): CopilotPlan {
  const pick = pickProbeRecord(command, state);
  if ('reply' in pick) {
    const named = command.probeName ?? command.probeId ?? command.index ?? 'this one';
    return readOnlyPlan(`Report probe ${String(named)}`, { text: pick.reply });
  }
  const { record } = pick;
  if (record.kind === 'active') {
    const { probe, index } = record;
    if (isActiveAspect(command.aspect)) return ACTIVE_PLANS[command.aspect](probe, index, state);
    if (command.aspect === 'findings' && probe.findings === undefined) {
      return findingsPlan(probe, index, state);
    }
  }
  return planProbeFacts(command.aspect, record, state);
}
