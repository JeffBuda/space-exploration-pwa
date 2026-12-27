/** Applying one filter to a list of rows. Pure. */
import type { GameState } from '@/engine/gameStateMachine.types';
import { lookup } from '../records';
import type { CompareOp, DebugFilter, DebugRow, FieldValue, FlagTest, Parsed } from './types';
import { FIELD_ALIASES } from './vocabulary';

export const canonicalField = (name: string): string => lookup(FIELD_ALIASES, name) ?? name;

export function valueOf(row: DebugRow, field: string): FieldValue | undefined {
  if (field === 'id') return row.id;
  if (field === 'name') return row.name;
  return lookup(row.fields, canonicalField(field));
}

const asNumber = (value: FieldValue): number | null => {
  if (typeof value === 'number') return value;
  if (typeof value === 'boolean' || value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? null : parsed;
};

function compare(actual: FieldValue, op: CompareOp, expected: string): boolean {
  const left = asNumber(actual);
  const right = asNumber(expected);
  if (left !== null && right !== null) return compareNumbers(left, op, right);
  const a = String(actual).toLowerCase();
  const b = expected.toLowerCase();
  if (op === '~') return a.includes(b);
  if (op === '=') return a === b;
  if (op === '!=') return a !== b;
  return compareNumbers(a.localeCompare(b), op, 0);
}

function compareNumbers(left: number, op: CompareOp, right: number): boolean {
  switch (op) {
    case '=':
      return left === right;
    case '!=':
      return left !== right;
    case '>':
      return left > right;
    case '<':
      return left < right;
    case '>=':
      return left >= right;
    case '<=':
      return left <= right;
    case '~':
      return String(left).includes(String(right));
  }
}

const rowText = (row: DebugRow): string =>
  [row.id, row.name, ...Object.values(row.fields).map(String)].join(' ').toLowerCase();

/** Systems within `hops` lanes of `start`, counting every lane of the sector. */
export function systemsWithin(state: GameState, start: string, hops: number): ReadonlySet<string> {
  const near = new Map<string, string[]>();
  for (const edge of state.universeEdges) {
    near.set(edge.sourceId, [...(near.get(edge.sourceId) ?? []), edge.targetId]);
    near.set(edge.targetId, [...(near.get(edge.targetId) ?? []), edge.sourceId]);
  }
  const depth = new Map([[start, 0]]);
  const queue = [start];
  for (const current of queue) {
    const here = depth.get(current) ?? 0;
    if (here >= hops) continue;
    for (const next of near.get(current) ?? []) {
      if (depth.has(next)) continue;
      depth.set(next, here + 1);
      queue.push(next);
    }
  }
  return new Set(depth.keys());
}

function chosenTest(rows: readonly DebugRow[], tests: readonly FlagTest[]): FlagTest | null {
  return tests.find((test) => rows.some((row) => test.field in row.fields)) ?? null;
}

function applyFlag(
  rows: readonly DebugRow[],
  word: string,
  tests: readonly FlagTest[]
): Parsed<readonly DebugRow[]> {
  if (rows.length === 0) return { ok: true, value: rows };
  const test = chosenTest(rows, tests);
  if (test === null) return { ok: false, error: `“${word}” does not apply to these rows.` };
  return {
    ok: true,
    value: rows.filter((row) => String(row.fields[test.field]) === String(test.value)),
  };
}

function applyWhere(
  rows: readonly DebugRow[],
  clause: Extract<DebugFilter, { kind: 'where' }>
): Parsed<readonly DebugRow[]> {
  const known = rows.some((row) => valueOf(row, clause.field) !== undefined);
  if (rows.length > 0 && !known) {
    const fields = Object.keys(rows[0].fields).join(', ');
    return { ok: false, error: `These rows have no field “${clause.field}”. Fields: ${fields}.` };
  }
  return {
    ok: true,
    value: rows.filter((row) => {
      const actual = valueOf(row, clause.field);
      return actual !== undefined && compare(actual, clause.op, clause.value);
    }),
  };
}

export function applyFilter(
  rows: readonly DebugRow[],
  filter: DebugFilter,
  state: GameState
): Parsed<readonly DebugRow[]> {
  switch (filter.kind) {
    case 'flag':
      return applyFlag(rows, filter.word, filter.tests);
    case 'where':
      return applyWhere(rows, filter);
    case 'place':
      return {
        ok: true,
        value: rows.filter(
          (row) =>
            row.id === filter.id ||
            row.place === filter.id ||
            row.systems?.includes(filter.id) === true
        ),
      };
    case 'with':
      return {
        ok: true,
        value: rows.filter((row) => row.elements?.includes(filter.symbol) === true),
      };
    case 'within': {
      const near = systemsWithin(state, filter.systemId, filter.hops);
      return {
        ok: true,
        value: rows.filter((row) => row.systems?.some((id) => near.has(id)) === true),
      };
    }
    case 'text': {
      const needle = filter.text.toLowerCase();
      return { ok: true, value: rows.filter((row) => rowText(row).includes(needle)) };
    }
  }
}
