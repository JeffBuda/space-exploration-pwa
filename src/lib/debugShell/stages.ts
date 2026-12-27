/** The stages that reshape a result: head, tail, sort, reverse, count, fields, filters and paging. Pure. */
import type { GameState } from '@/engine/gameStateMachine.types';
import { applyFilter, canonicalField, valueOf } from './filters';
import { pageCount } from './render';
import type { DebugRow, DebugStage, DebugView, FieldValue, Parsed } from './types';

const numeric = (value: FieldValue | undefined): number | null => {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string' || value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? null : parsed;
};

function compareValues(a: FieldValue | undefined, b: FieldValue | undefined): number {
  if (a === undefined || b === undefined) return Number(a === undefined) - Number(b === undefined);
  const x = numeric(a);
  const y = numeric(b);
  if (x !== null && y !== null) return x - y;
  return String(a).localeCompare(String(b), 'en', { numeric: true });
}

function sortRows(
  rows: readonly DebugRow[],
  field: string | null,
  desc: boolean
): readonly DebugRow[] {
  const key = field ?? 'id';
  const sorted = [...rows].sort((a, b) => compareValues(valueOf(a, key), valueOf(b, key)));
  return desc ? sorted.reverse() : sorted;
}

const reshaped = (view: DebugView, rows: readonly DebugRow[]): DebugView => ({
  ...view,
  rows,
  page: 1,
});

function counted(view: DebugView): DebugView {
  const total = view.rows.length;
  const noun = total === 1 ? view.label.one : view.label.many;
  const row: DebugRow = { id: `${String(total)} ${noun}`, name: '', fields: {} };
  return { ...view, rows: [row], layout: 'list', columns: [], bare: true, page: 1 };
}

function moved(view: DebugView, delta: number): DebugView {
  const last = pageCount(view);
  return { ...view, page: Math.min(last, Math.max(1, view.page + delta)) };
}

function filtered(
  view: DebugView,
  stage: Extract<DebugStage, { op: 'filter' }>,
  state: GameState
): Parsed<DebugView> {
  const result = applyFilter(view.rows, stage.filter, state);
  return result.ok ? { ok: true, value: reshaped(view, result.value) } : result;
}

function paged(view: DebugView, page: number): Parsed<DebugView> {
  const last = pageCount(view);
  if (page < 1 || page > last) {
    return {
      ok: false,
      error: `There is no page ${String(page)}. This result has ${String(last)}.`,
    };
  }
  return { ok: true, value: { ...view, page } };
}

/** The view after a stage that only reshapes or pages it. Sinks and moves are the runner's job. */
export function reshapeStage(
  view: DebugView,
  stage: DebugStage,
  state: GameState
): Parsed<DebugView> | null {
  switch (stage.op) {
    case 'head':
      return { ok: true, value: reshaped(view, view.rows.slice(0, stage.n)) };
    case 'tail':
      return { ok: true, value: reshaped(view, stage.n === 0 ? [] : view.rows.slice(-stage.n)) };
    case 'sort':
      return { ok: true, value: reshaped(view, sortRows(view.rows, stage.field, stage.desc)) };
    case 'reverse':
      return { ok: true, value: reshaped(view, [...view.rows].reverse()) };
    case 'count':
      return { ok: true, value: counted(view) };
    case 'fields':
      return { ok: true, value: { ...view, columns: stage.fields.map(canonicalField), page: 1 } };
    case 'filter':
      return filtered(view, stage, state);
    case 'page':
      return paged(view, stage.page);
    case 'more':
      return { ok: true, value: moved(view, 1) };
    case 'prev':
      return { ok: true, value: moved(view, -1) };
    case 'cat':
      return { ok: true, value: { ...view, layout: 'record', page: 1 } };
    case 'note':
    case 'copy':
    case 'move':
    case 'dock':
    case 'rm':
      return null;
  }
}
