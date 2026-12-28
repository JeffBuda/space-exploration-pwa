/**
 * Read-only probe reports built from the stored record of one probe, flying or lost: where it is,
 * its log, its launch facts and what it found, with every id resolved to a name. A lost probe is
 * answered here for every aspect. A system the player has not revealed reads as uncharted space.
 * Pure.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import {
  REASON_TEXT,
  buildProbeDetail,
  gameClock,
  knownSystemName,
  type ProbeDetailView,
} from '@/lib/probeFleetView';
import { rangeLeftLY } from '@/lib/probeView';
import { countdownText, plural, readOnlyPlan, systemNameOf } from './copilotPlanSupport';
import { isFaulted, probeSubject, type ProbeRecord } from './copilotProbePick';
import type { CopilotCardRow, CopilotPlan } from './copilotTypes';
import type { ProbeAspect } from './copilotProbeTypes';

const LOG_LINES_SHOWN = 8;
const NAMES_SHOWN = 10;

type DetailPlanner = (
  record: ProbeRecord,
  detail: ProbeDetailView,
  state: GameState
) => CopilotPlan;
type SharedAspect = 'where' | 'logs' | 'launch' | 'findings';
type LostAspect = Exclude<ProbeAspect, SharedAspect>;

function factOf(detail: ProbeDetailView, label: string): string {
  return detail.facts.find((fact) => fact.label === label)?.value ?? 'not recorded';
}

function nameList(names: readonly string[]): string {
  const more = names.length - NAMES_SHOWN;
  return more > 0
    ? `${names.slice(0, NAMES_SHOWN).join(', ')} and ${String(more)} more`
    : names.join(', ');
}

function inSentence(counts: string): string {
  return counts.split(' · ').join(', ');
}

function lostWhere(
  record: Extract<ProbeRecord, { kind: 'lost' }>,
  subject: string,
  state: GameState
) {
  const { probe } = record;
  const last = systemNameOf(state, probe.lastSystemId);
  const rows: CopilotCardRow[] = [
    { label: 'Status', value: 'Lost contact' },
    { label: 'Last system', value: last },
    { label: 'Reason', value: REASON_TEXT[probe.reason] },
    { label: 'Lost at', value: gameClock(probe.lostAtSeconds) },
  ];
  return readOnlyPlan(`Report where ${subject} is`, {
    text: `${subject} lost contact at ${last} (${REASON_TEXT[probe.reason]}). It no longer shows on the map.`,
    card: { title: subject, rows },
  });
}

const wherePlan: DetailPlanner = (record, _detail, state) => {
  const subject = probeSubject(record);
  if (record.kind === 'lost') return lostWhere(record, subject, state);
  const { probe } = record;
  const current = systemNameOf(state, probe.currentNodeId);
  const status: CopilotCardRow = {
    label: 'Status',
    value: isFaulted(probe) ? 'Faulted' : 'In flight',
  };
  if (isFaulted(probe)) {
    return readOnlyPlan(`Report where ${subject} is`, {
      text: `${subject} is faulted at ${current}.`,
      card: { title: subject, rows: [status, { label: 'Last system', value: current }] },
    });
  }
  const next = knownSystemName(state, probe.legToNodeId);
  const eta = countdownText(probe.legRemainingSeconds);
  return readOnlyPlan(`Report where ${subject} is`, {
    text: `${subject} left ${current} heading ${probe.resolvedDirection} and reaches ${next} in ${eta}.`,
    card: {
      title: subject,
      rows: [
        status,
        { label: 'Last system', value: current },
        { label: 'Next stop', value: `${next} in ${eta}` },
        { label: 'Heading', value: probe.resolvedDirection },
        {
          label: 'Range left',
          value: `${String(rangeLeftLY(probe))} of ${String(probe.maxRangeLY)} LY`,
        },
      ],
    },
  });
};

const logsPlan: DetailPlanner = (record, detail) => {
  const subject = probeSubject(record);
  const shown = detail.logs.slice(0, LOG_LINES_SHOWN);
  const newest = shown.at(0);
  if (newest === undefined) {
    return readOnlyPlan(`Report ${subject} log`, { text: `${subject} has no log lines yet.` });
  }
  const trimmed =
    detail.logs.length > shown.length ? ` (showing the newest ${String(shown.length)})` : '';
  const rows = shown.map((line) => ({
    label: line.time,
    value: line.level === 'info' ? line.message : `${line.level}: ${line.message}`,
  }));
  return readOnlyPlan(`Report ${subject} log`, {
    text: `${subject} has ${plural(detail.logs.length, 'log line')}${trimmed}. Newest: ${newest.time} ${newest.message}`,
    card: { title: `${subject} Log`, rows },
  });
};

const launchPlan: DetailPlanner = (record, detail) => {
  const subject = probeSubject(record);
  const from = factOf(detail, 'Launched from').split(' · ').join(' at ');
  const rows: CopilotCardRow[] = ['Class', 'Launched from', 'Heading'].map((label) => ({
    label,
    value: factOf(detail, label),
  }));
  return readOnlyPlan(`Report ${subject} launch facts`, {
    text: `${subject} is a ${factOf(detail, 'Class')}, launched from ${from}, heading ${factOf(detail, 'Heading')}.`,
    card: { title: `${subject} Launch`, rows },
  });
};

function nothingFoundText(record: ProbeRecord, subject: string, state: GameState): string {
  if (record.kind === 'active' && !isFaulted(record.probe) && record.probe.discoveredCount === 0) {
    const next = knownSystemName(state, record.probe.legToNodeId);
    return `${subject} has not reached a system yet. Flying to ${next}, arrives in ${countdownText(record.probe.legRemainingSeconds)}.`;
  }
  return `${subject} has not found anything yet.`;
}

const findingsPlan: DetailPlanner = (record, detail, state) => {
  const subject = probeSubject(record);
  const label = `Report what ${subject} found`;
  const found = detail.findings;
  if (found === null) {
    return readOnlyPlan(label, {
      text: `${subject} found ${inSentence(detail.counts)}. Which bodies and elements it found was not recorded before this save.`,
    });
  }
  const groups: readonly (readonly [string, readonly string[]])[] = [
    ['Systems', found.systems],
    ['Bodies', found.bodies],
    ['Elements', found.elements],
  ];
  const rows = groups
    .filter(([, names]) => names.length > 0)
    .map(([title, names]) => ({ label: title, value: nameList(names) }));
  if (rows.length === 0) {
    return readOnlyPlan(label, { text: nothingFoundText(record, subject, state) });
  }
  const detailText = rows.map((row) => `${row.label}: ${row.value}.`).join(' ');
  return readOnlyPlan(label, {
    text: `${subject} found ${inSentence(detail.counts)}. ${detailText}`,
    card: { title: subject, rows },
  });
};

const lostStatusPlan: DetailPlanner = (record, detail) => {
  const subject = probeSubject(record);
  const rows: CopilotCardRow[] = [
    { label: 'Status', value: 'Lost contact' },
    { label: 'Lost contact', value: factOf(detail, 'Lost contact') },
    ...['Class', 'Heading'].map((label) => ({ label, value: factOf(detail, label) })),
    { label: 'Discoveries', value: inSentence(detail.counts) },
  ];
  return readOnlyPlan(`Report ${subject} status`, {
    text: `${subject} has lost contact (${factOf(detail, 'Lost contact')}). It found ${inSentence(detail.counts)}.`,
    card: { title: subject, rows },
  });
};

const lostRangePlan: DetailPlanner = (record, detail) => {
  const subject = probeSubject(record);
  return readOnlyPlan(`Report ${subject} range`, {
    text: `${subject} has lost contact, so it has no range left. It had ${factOf(detail, 'Range left')} when contact was lost.`,
  });
};

const lostFaultPlan: DetailPlanner = (record) => {
  const subject = probeSubject(record);
  return readOnlyPlan(`Report ${subject} fault`, {
    text: `${subject} has lost contact. A lost probe keeps no fault record.`,
  });
};

const lostRoutePlan: DetailPlanner = (record, detail) => {
  const subject = probeSubject(record);
  const route = detail.route.join(' → ');
  return readOnlyPlan(`Report where ${subject} has been`, {
    text: `${subject} went ${route} before it lost contact.`,
    card: { title: subject, rows: [{ label: 'Route', value: route }] },
  });
};

const lostCatalogPlan: DetailPlanner = (record, detail) => {
  const subject = probeSubject(record);
  const rows: CopilotCardRow[] = [{ label: 'Cataloged', value: inSentence(detail.counts) }];
  return readOnlyPlan(`Report ${subject} catalog`, {
    text: `${subject} cataloged ${inSentence(detail.counts)}.`,
    card: { title: `${subject} Catalog`, rows },
  });
};

const SHARED_PLANNERS: Readonly<Record<SharedAspect, DetailPlanner>> = {
  where: wherePlan,
  logs: logsPlan,
  launch: launchPlan,
  findings: findingsPlan,
};

const LOST_PLANNERS: Readonly<Record<LostAspect, DetailPlanner>> = {
  status: lostStatusPlan,
  range: lostRangePlan,
  fault: lostFaultPlan,
  route: lostRoutePlan,
  catalog: lostCatalogPlan,
};

function isShared(aspect: ProbeAspect): aspect is SharedAspect {
  return aspect === 'where' || aspect === 'logs' || aspect === 'launch' || aspect === 'findings';
}

/**
 * The report on one probe from its stored record. A flying probe is answered here only for
 * where, logs, launch and findings; a lost probe for every aspect.
 */
export function planProbeFacts(
  aspect: ProbeAspect,
  record: ProbeRecord,
  state: GameState
): CopilotPlan {
  const detail = buildProbeDetail(state, record.probe.id);
  if (detail === null) {
    return readOnlyPlan('Report a probe', { text: `${probeSubject(record)} is not on record.` });
  }
  const planner = isShared(aspect) ? SHARED_PLANNERS[aspect] : LOST_PLANNERS[aspect];
  return planner(record, detail, state);
}
