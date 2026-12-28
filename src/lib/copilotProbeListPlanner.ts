/**
 * Read-only probe lists: the probes in one state ("list lost probes", "how many probes are
 * flying?") or the probes that cataloged one element ("which probes found iron?"). Names and
 * counts come from the stored probe records. Pure.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { ELEMENTS } from '@/lib/elements';
import { buildProbeRows, type ProbeRowView } from '@/lib/probeFleetView';
import { plural, readOnlyPlan } from './copilotPlanSupport';
import { allProbeRecords } from './copilotProbePick';
import type { CopilotCardRow, CopilotPlan } from './copilotTypes';
import type { ProbeListCommand, ProbeListFilter } from './copilotProbeTypes';

const ROWS_SHOWN = 12;

/** What none of a filter's probes reads as, and what follows "2 probes" when some match. */
const FILTER_WORDS: Readonly<Record<ProbeListFilter, { none: string; some: string }>> = {
  all: { none: 'You have not launched a probe yet.', some: 'launched' },
  active: { none: 'No probe is out right now.', some: 'out' },
  flying: { none: 'No probe is in flight right now.', some: 'in flight' },
  faulted: { none: 'No probe is faulted.', some: 'faulted' },
  lost: { none: 'No probe has lost contact.', some: 'lost contact' },
};

function matchesFilter(row: ProbeRowView, filter: ProbeListFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'active') return row.status !== 'lost';
  return row.status === filter;
}

function rowValue(row: ProbeRowView): string {
  return row.status === 'lost' ? row.progress : `${row.statusLabel} · ${row.progress}`;
}

function namesText(rows: readonly ProbeRowView[]): string {
  const names = rows.slice(0, ROWS_SHOWN).map((row) => row.name);
  const more = rows.length - names.length;
  return more > 0 ? `${names.join(', ')} and ${String(more)} more` : names.join(', ');
}

function cardOf(rows: readonly ProbeRowView[]): CopilotPlan['reply']['card'] {
  const shown: CopilotCardRow[] = rows
    .slice(0, ROWS_SHOWN)
    .map((row) => ({ label: row.name, value: rowValue(row) }));
  return { title: 'Probes', rows: shown };
}

function planByState(filter: ProbeListFilter, state: GameState): CopilotPlan {
  const { active, lost } = buildProbeRows(state);
  const rows = [...active, ...lost].filter((row) => matchesFilter(row, filter));
  const words = FILTER_WORDS[filter];
  if (rows.length === 0) return readOnlyPlan('List probes', { text: words.none });
  return readOnlyPlan('List probes', {
    text: `${plural(rows.length, 'probe')} ${words.some}: ${namesText(rows)}.`,
    card: cardOf(rows),
  });
}

function planByElement(atomicNumber: number, state: GameState): CopilotPlan {
  const element = ELEMENTS.at(atomicNumber - 1)?.name ?? `element ${String(atomicNumber)}`;
  const finders = new Set(
    allProbeRecords(state)
      .filter((record) => record.probe.findings?.elementIds.includes(atomicNumber) === true)
      .map((record) => record.probe.id)
  );
  const { active, lost } = buildProbeRows(state);
  const rows = [...active, ...lost].filter((row) => finders.has(row.id));
  if (rows.length === 0) {
    return readOnlyPlan(`List probes that found ${element}`, {
      text: `No probe has cataloged ${element} yet.`,
    });
  }
  return readOnlyPlan(`List probes that found ${element}`, {
    text: `${plural(rows.length, 'probe')} cataloged ${element}: ${namesText(rows)}.`,
    card: cardOf(rows),
  });
}

/** The list a command asks for. */
export function planProbeList(command: ProbeListCommand, state: GameState): CopilotPlan {
  return command.elementNumber === undefined
    ? planByState(command.filter, state)
    : planByElement(command.elementNumber, state);
}
