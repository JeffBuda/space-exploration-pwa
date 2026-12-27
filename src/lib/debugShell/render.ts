/** Turning a result into the lines the chat shows, and into the text an export saves. Pure. */
import { canonicalField } from './filters';
import type { DebugRow, DebugView } from './types';
import { PAGE_SIZE } from './vocabulary';

function fieldText(row: DebugRow, columns: readonly string[]): string {
  const names = columns.length === 0 ? Object.keys(row.fields) : columns.map(canonicalField);
  return names
    .filter((name) => name in row.fields)
    .map((name) => `${name}=${String(row.fields[name])}`)
    .join(' ');
}

export function rowLine(row: DebugRow, columns: readonly string[]): string {
  const parts = [row.id];
  if (row.name !== '' && row.name !== row.id) parts.push(row.name);
  const fields = fieldText(row, columns);
  if (fields !== '') parts.push(fields);
  return parts.join(' · ');
}

function recordLines(row: DebugRow): readonly string[] {
  const head = row.name === '' || row.name === row.id ? row.id : `${row.id} · ${row.name}`;
  const fields = Object.entries(row.fields).map(([key, value]) => `  ${key}: ${String(value)}`);
  const detail = (row.detail ?? []).map((line) => `  ${line}`);
  return [head, ...fields, ...detail];
}

/** Every line of the result, before paging. A record view expands each row to its fields. */
export function viewLines(view: DebugView): readonly string[] {
  if (view.layout === 'tree') return view.rows.map((row) => row.name);
  if (view.layout === 'list') return view.rows.map((row) => rowLine(row, view.columns));
  return view.rows.flatMap((row, index) =>
    index === 0 ? recordLines(row) : ['', ...recordLines(row)]
  );
}

export const pageCount = (view: DebugView): number =>
  Math.max(1, Math.ceil(viewLines(view).length / PAGE_SIZE));

function headerText(view: DebugView): string {
  const count = view.rows.length;
  if (count === 0) return `No ${view.label.many} found.`;
  return `${String(count)} ${count === 1 ? view.label.one : view.label.many}:`;
}

function footerText(page: number, last: number, total: number): string {
  const from = (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(total, page * PAGE_SIZE);
  const next = page < last ? ' Say "more" for the next page.' : ' That is the end.';
  const back = page > 1 ? ' "prev" goes back.' : '';
  return `Rows ${String(from)} to ${String(to)} of ${String(total)}.${next}${back}`;
}

/** The reply for the page the view is on: header, that page's lines, and a footer when there is more than one page. */
export function renderView(view: DebugView): string {
  const lines = viewLines(view);
  if (view.bare === true) return lines.join('\n');
  const last = pageCount(view);
  const page = Math.min(view.page, last);
  const shown = lines.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const head = [view.header, headerText(view)].filter((line): line is string => line !== null);
  const foot = last > 1 ? [footerText(page, last, lines.length)] : [];
  return [...head, ...(view.rows.length === 0 ? [] : shown), ...foot].join('\n');
}

/** Everything the result holds, whatever page is showing, under a header that says where it came from. */
export function exportText(
  view: DebugView,
  meta: { readonly seed: string; readonly stamp: string }
): string {
  const lines = viewLines(view);
  const head = `# ${view.source} · seed ${meta.seed} · ${meta.stamp} · ${String(view.rows.length)} rows`;
  return [head, ...lines].join('\n');
}
