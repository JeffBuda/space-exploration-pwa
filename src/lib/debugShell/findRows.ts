/** The sources that are not a plain list: one record by name (`cat`), and a search across every kind of piece (`find`). */
import type { GameState } from '@/engine/gameStateMachine.types';
import { matchTarget, normalizeKey } from '../copilotMatch';
import { elementCandidates, listNames } from '../copilotTargetScope';
import { getElementBySymbol } from '../game';
import { sourceOf, type NounSource } from './sources';
import type { DebugRow, DebugView, NounId, Parsed } from './types';

const SEARCH_ORDER: readonly NounId[] = [
  'systems',
  'bodies',
  'colonies',
  'freighters',
  'probes',
  'elements',
  'notes',
  'goals',
  'loans',
  'contracts',
];

/** The digits an id ends with ("sys-012" gives "012"), or the whole id when it ends with none. */
function trailingNumber(id: string): string {
  let start = id.length;
  while (start > 0 && /\d/.test(id.charAt(start - 1))) start--;
  return start === id.length ? id : id.slice(start);
}

function candidatesOf(rows: readonly DebugRow[]) {
  return rows.map((row) => ({
    value: row.id,
    keys: [row.id, row.name, trailingNumber(row.id)],
  }));
}

export function viewOf(
  source: NounSource,
  rows: readonly DebugRow[],
  line: string,
  header: string | null = null
): DebugView {
  return {
    label: { one: source.singular, many: source.plural },
    noun: source.id,
    layout: 'list',
    rows,
    columns: source.columns,
    header,
    page: 1,
    source: line,
  };
}

/** One row by id, name or number. A typo counts as a match only when `allowTypo` is set, which reads do and writes do not. */
export function recordIn(
  source: NounSource,
  ref: string,
  state: GameState,
  allowTypo = true
): Parsed<DebugRow | null> {
  const rows = source.rows(state);
  const found = matchTarget(ref, candidatesOf(rows));
  if (found.status === 'none' || (found.status === 'match' && found.via === 'typo' && !allowTypo))
    return { ok: true, value: null };
  if (found.status === 'ambiguous') {
    return {
      ok: false,
      error: `“${ref}” matches several ${source.plural}: ${listNames(found.values)}. Say one of those ids.`,
    };
  }
  return { ok: true, value: rows.find((row) => row.id === found.value) ?? null };
}

/** One record, by id, name or number, in the named kind of piece or in the first kind that has it. */
export function catView(
  noun: NounId | null,
  ref: string,
  state: GameState,
  line: string
): Parsed<DebugView> {
  const searched = noun === null ? SEARCH_ORDER : [noun];
  for (const id of searched) {
    const source = sourceOf(id);
    const found = recordIn(source, ref, state);
    if (!found.ok) return found;
    if (found.value !== null)
      return { ok: true, value: { ...viewOf(source, [found.value], line), layout: 'record' } };
  }
  const kind = noun === null ? 'piece' : sourceOf(noun).singular;
  return { ok: false, error: `No ${kind} matches “${ref}”. Try "debug find ${ref}".` };
}

function bodiesWith(symbol: string, state: GameState, line: string): DebugView {
  const element = getElementBySymbol(symbol);
  const title = element === undefined ? symbol : `${element.name} (${symbol})`;
  const source = sourceOf('bodies');
  const rows = source.rows(state).filter((row) => row.elements?.includes(symbol) === true);
  return {
    ...viewOf(source, rows, line),
    label: { one: `body holding ${title}`, many: `bodies holding ${title}` },
    columns: ['system', 'kind', 'minables', 'scanned'],
  };
}

function searchRows(query: string, state: GameState): readonly DebugRow[] {
  const needle = normalizeKey(query);
  return SEARCH_ORDER.flatMap((id) => {
    const source = sourceOf(id);
    return source
      .rows(state)
      .filter((row) => normalizeKey(`${row.id} ${row.name}`).includes(needle))
      .map((row) => ({
        ...row,
        fields: { type: source.singular, in: row.systems?.at(0) ?? 'none' },
      }));
  });
}

/** An element finds the bodies that hold it; anything else is searched by name across every kind of piece. */
export function findView(query: string, state: GameState, line: string): DebugView {
  const element = matchTarget(query, elementCandidates());
  if (element.status === 'match' && element.via !== 'typo')
    return bodiesWith(element.value, state, line);
  const rows = searchRows(query, state);
  if (rows.length === 0 && element.status === 'match')
    return bodiesWith(element.value, state, line);
  return {
    label: { one: 'match', many: 'matches' },
    layout: 'list',
    rows,
    columns: ['type', 'in'],
    header: null,
    page: 1,
    source: line,
  };
}
