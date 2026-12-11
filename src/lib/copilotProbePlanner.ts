/**
 * Read-only probe reports: the summary of every probe, and the drill-down into one flying probe
 * (its status, the systems it has reached, its route and its range left). Every figure comes from
 * stored probe state. A field the game does not keep is said to be untracked, never guessed. Pure.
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

/** "Recon Probe × 2, Survey Probe × 0 (1 in flight)": what is on board and what is flying. */
export function probeLine(state: GameState): string {
  return `${ownedLine(state)} (${state.activeProbes.length} in flight)`;
}

function nextSystemOf(state: GameState, probe: ActiveProbe): string {
  return systemNameOf(state, probe.legToNodeId);
}

function nextTaskValue(state: GameState, probe: ActiveProbe): string {
  return `Flying to ${nextSystemOf(state, probe)}, arrives in ${countdownText(probe.legRemainingSeconds)}`;
}

function rangeValue(probe: ActiveProbe): string {
  return `${rangeLeftLY(probe)} of ${PROBE_SPECS[probe.tierId].maxRangeLY} LY`;
}

function flightRow(state: GameState, probe: ActiveProbe, index: number): CopilotCardRow {
  return {
    label: `Probe ${index + 1}`,
    value: `${probeName(probe.tierId)} ${probe.direction}, flying to ${nextSystemOf(state, probe)} (${countdownText(probe.legRemainingSeconds)})`,
  };
}

function summaryText(state: GameState): string {
  const flying = state.activeProbes.length;
  if (flying > 0) {
    return `Probes: ${probeLine(state)}. Ask about one by number, for example "what has probe 1 found?".`;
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

function statusPlan(probe: ActiveProbe, index: number, state: GameState): CopilotPlan {
  const rows: CopilotCardRow[] = [
    { label: 'Status', value: 'In flight' },
    { label: 'Probe', value: `${probeName(probe.tierId)}, heading ${probe.direction}` },
    { label: 'Last system', value: systemNameOf(state, probe.currentNodeId) },
    { label: 'Current task', value: nextTaskValue(state, probe) },
    { label: 'Range left', value: rangeValue(probe) },
    { label: 'Operation time', value: NOT_TRACKED },
  ];
  return readOnlyPlan(`Report probe ${index} status`, {
    text: `Probe ${index} is in flight.`,
    card: { title: `Probe ${index}`, rows },
  });
}

/** Lanes and scan results are not kept per probe; a Survey probe also scans what it reaches. */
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
};

/** The flying probe a command names, or the reply that explains why none can be named. */
type ProbePick =
  { readonly probe: ActiveProbe; readonly index: number } | { readonly reply: string };

const NONE_FLYING =
  'No probe is flying right now. Buy one at a spaceport, then launch it with "probe recon NE".';

/** "Probes in flight: 1 (Recon Probe NE), 2 (Survey Probe E)": the numbers a question can use. */
function flyingList(state: GameState): string {
  const items = state.activeProbes.map(
    (probe, index) => `${index + 1} (${probeName(probe.tierId)} ${probe.direction})`
  );
  return `Probes in flight: ${items.join(', ')}`;
}

/** "this probe" (null) is the one probe in flight; with several in flight the player must say which. */
function pickProbe(index: number | null, state: GameState): ProbePick {
  const flying = state.activeProbes;
  if (flying.length === 0) return { reply: NONE_FLYING };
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

/** One flying probe's report. A question that names no flying probe gets the reason instead. */
export function planProbeDetail(command: ProbeDetailCommand, state: GameState): CopilotPlan {
  const pick = pickProbe(command.index, state);
  if ('reply' in pick) {
    return readOnlyPlan(`Report probe ${command.index ?? 'this one'}`, { text: pick.reply });
  }
  return ASPECT_PLANS[command.aspect](pick.probe, pick.index, state);
}
