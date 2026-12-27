/**
 * What the chat needs to know about a debug line before the debug shell chunk is loaded: whether a
 * line is one, and whether a bare "more" continues one. Pure and small, so it stays in the entry bundle.
 */
import type { DebugView } from './debugShell/types';

/** A line is claimed only when `debug` or `dbg` is its first word, so no other sentence reads differently. */
export const DEBUG_LEAD = /^\s*(?:debug|dbg)(?=\s|$)/i;

export const isDebugLine = (text: string): boolean => DEBUG_LEAD.test(text);

const PAGER = /^\s*(more|prev|previous|(?:go\s+)?to\s+page\s+\d+|page\s+\d+)\s*$/i;

/** While a result is open, the bare words `more`, `prev` and `page 2` page through it. Any other line is not a pager line. */
export function pagerLine(input: string, view: DebugView | null | undefined): string | null {
  if (view === null || view === undefined) return null;
  const match = PAGER.exec(input);
  if (match === null) return null;
  return `debug ${match[1].replace(/^(go\s+)?to\s+/i, '').toLowerCase()}`;
}
