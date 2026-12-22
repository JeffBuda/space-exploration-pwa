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
import { countdownText, plural, readOnlyPlan, systemNameOf } from './copilotPlanSupport';
import type { CopilotCardRow, CopilotPlan, ProbeAspect, ProbeDetailCommand } from './copilotTypes';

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
  return systemNameOf(state, probe.legToNodeId);
}

function statusLabel(probe: ActiveProbe): string {
  if (probe.status === 'faulted' || probe.fault !== null) return 'Faulted';
  return probe.status === 'traveling' ? 'In flight' : 'Active';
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
    label: `Probe ${index + 1} (${probe.id})`,
    value: `${probeName(probe.tierId)} ${probe.direction}, ${detail}`,
  };
}

function summaryText(state: GameState): string {
  const flying = state.activeProbes.length;
  if (flying > 0) {
    return `Probes: ${probeLine(state)}. Ask about one by number or id, for example "probe 1 status" or "probe 1 catalog".`;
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
    text: `Probe ${index} is ${label.toLowerCase()} (${probe.id}) at ${systemNameOf(state, probe.currentNodeId)} (turn ${probe.turnIndex}, ${rangeValue(probe)} left).`,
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
    text: `Probe ${index} (${probe.id}) cataloged ${discoveriesSummary(probe)}${suffix}.`,
    card: { title: `Probe ${index} Catalog`, rows },
  });
}

function faultPlan(probe: ActiveProbe, index: number): CopilotPlan {
  if (probe.fault === null) {
    return readOnlyPlan(`Report probe ${index} fault`, {
      text: `Probe ${index} (${probe.id}) has no fault.`,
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
    text: `Probe ${index} (${probe.id}) faulted: ${kind} at line ${line} — ${message}.`,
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

const ASPECT_PLANS: Readonly<
  Record<ProbeAspect, (probe: ActiveProbe, index: number, state: GameState) => CopilotPlan>
> = {
  status: statusPlan,
  findings: findingsPlan,
  route: routePlan,
  range: rangePlan,
  catalog: catalogPlan,
  fault: (probe, index) => faultPlan(probe, index),
};

/** The flying probe a command names, or the reply that explains why none can be named. */
type ProbePick =
  { readonly probe: ActiveProbe; readonly index: number } | { readonly reply: string };

const NONE_FLYING =
  'No probe is flying right now. Buy one at a spaceport, then launch it with "probe recon NE".';

/** "Probes in flight: 1 (Recon Probe Mk I E), 2 (Recon Probe Mk II E)": the numbers a question can use. */
function flyingList(state: GameState): string {
  const items = state.activeProbes.map(
    (probe, index) => `${index + 1} (${probeName(probe.tierId)} ${probe.direction})`
  );
  return `Probes in flight: ${items.join(', ')}`;
}

/** Match by string `probeId`, 1-based `index`, or lone flying probe ("this probe"). */
function pickProbe(index: number | null, probeId: string | undefined, state: GameState): ProbePick {
  const flying = state.activeProbes;
  if (flying.length === 0) return { reply: NONE_FLYING };
  if (probeId !== undefined) {
    const lower = probeId.toLowerCase();
    const matchIndex = flying.findIndex((probe) => probe.id.toLowerCase() === lower);
    if (matchIndex < 0) {
      return { reply: `There is no probe "${probeId}" in flight. ${flyingList(state)}.` };
    }
    return { probe: flying[matchIndex], index: matchIndex + 1 };
  }
  if (index === null && flying.length > 1) {
    return {
      reply: `Which probe? ${flyingList(state)}. Say its number, for example "status of probe 1".`,
    };
  }
  const named = index ?? 1;
  const probe = named >= 1 ? flying.at(named - 1) : undefined;
  if (!probe) return { reply: `There is no probe ${named} in flight. ${flyingList(state)}.` };
  return { probe, index: named };
}

/** One active probe's report. A question that names no active probe gets the reason instead. */
export function planProbeDetail(command: ProbeDetailCommand, state: GameState): CopilotPlan {
  const pick = pickProbe(command.index, command.probeId, state);
  if ('reply' in pick) {
    return readOnlyPlan(`Report probe ${command.probeId ?? command.index ?? 'this one'}`, {
      text: pick.reply,
    });
  }
  return ASPECT_PLANS[command.aspect](pick.probe, pick.index, state);
}
