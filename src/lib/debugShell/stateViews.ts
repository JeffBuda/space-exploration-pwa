/** `debug state <path>` and `debug diff`: any part of the live game as rows, and what the last command changed. */
import type { GameState } from '@/engine/gameStateMachine.types';
import { viewOfRows } from './mapViews';
import {
  childKeys,
  childOf,
  describe,
  formatPath,
  isContainer,
  walk,
  type Segment,
} from './statePath';
import type { LastChange } from './hostTypes';
import type { DebugRow, DebugView, Parsed } from './types';

const MAX_DETAIL_LINES = 200;

function rowOf(path: readonly Segment[], value: unknown): DebugRow {
  const { type, size, text } = describe(value);
  const detail =
    typeof value === 'string' ? value.split('\n').slice(0, MAX_DETAIL_LINES) : undefined;
  return {
    id: formatPath(path),
    name: text,
    fields: size === null ? { type } : { type, size },
    ...(detail === undefined ? {} : { detail }),
  };
}

/** The pieces of one part of the state: its fields or items, or the one value when it has none. */
export function stateView(state: GameState, path: readonly Segment[], line: string): DebugView {
  const value = walk(state, path);
  const here = formatPath(path);
  const rows = isContainer(value)
    ? childKeys(value).map((key) =>
        rowOf([...path, Array.isArray(value) ? Number(key) : key], childOf(value, key))
      )
    : [rowOf(path, value)];
  const { type, size } = describe(value);
  const header =
    type === 'list'
      ? `${here} is a list of ${String(size)}:`
      : `${here} has ${String(size)} fields:`;
  return viewOfRows(
    {
      one: 'field',
      many: 'fields',
      columns: ['type', 'size'],
      header: isContainer(value) ? header : null,
    },
    rows,
    line
  );
}

const MAX_DIFF_ROWS = 300;
const MAX_DIFF_DEPTH = 8;

interface Change {
  readonly path: readonly Segment[];
  readonly before: unknown;
  readonly after: unknown;
}

function sameJson(before: unknown, after: unknown): boolean {
  return JSON.stringify(before) === JSON.stringify(after);
}

function diffValues(
  before: unknown,
  after: unknown,
  path: readonly Segment[],
  depth: number
): readonly Change[] {
  if (before === after) return [];
  const list = Array.isArray(before) && Array.isArray(after);
  const both =
    isContainer(before) && isContainer(after) && Array.isArray(before) === Array.isArray(after);
  if (!both || depth >= MAX_DIFF_DEPTH)
    return sameJson(before, after) ? [] : [{ path, before, after }];
  const keys = [...new Set([...childKeys(before), ...childKeys(after)])];
  return keys.flatMap((key) =>
    diffValues(
      childOf(before, key),
      childOf(after, key),
      [...path, list ? Number(key) : key],
      depth + 1
    )
  );
}

function changeRow(change: Change): DebugRow {
  return {
    id: formatPath(change.path),
    name: '',
    fields: { before: describe(change.before).text, after: describe(change.after).text },
  };
}

/** What a command changed in the game, field by field. */
export function diffView(last: LastChange | null, line: string): Parsed<DebugView> {
  if (last === null) {
    return {
      ok: false,
      error: 'No command has changed the game in this chat yet, so there is nothing to compare.',
    };
  }
  const found = diffValues(last.before, last.after, [], 0);
  const shown = found.slice(0, MAX_DIFF_ROWS);
  const capped = found.length > shown.length ? `, the first ${String(shown.length)} shown` : '';
  const actions = last.actions.length === 0 ? '' : ` (${last.actions.join(', ')})`;
  const header =
    found.length === 0
      ? `“${last.line}”${actions} changed nothing in the game.`
      : `“${last.line}”${actions} changed ${String(found.length)} ${found.length === 1 ? 'field' : 'fields'}${capped}:`;
  return {
    ok: true,
    value: viewOfRows(
      { one: 'change', many: 'changes', columns: ['before', 'after'], header },
      shown.map((change) => changeRow(change)),
      line
    ),
  };
}
