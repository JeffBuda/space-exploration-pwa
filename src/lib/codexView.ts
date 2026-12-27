import { ELEMENTS, type PeriodicElement } from '@/lib/elements';

export type CodexEntryStatus = 'discovered' | 'unknown';

export interface CodexEntry {
  readonly element: PeriodicElement;
  readonly status: CodexEntryStatus;
}

/** All 118 elements with their status. */
export function codexEntries(discovered: readonly number[]): readonly CodexEntry[] {
  const found = new Set(discovered);
  return ELEMENTS.map((element): CodexEntry => ({
    element,
    status: found.has(element.atomicNumber) ? 'discovered' : 'unknown',
  }));
}

/** "Discovered" or "Not found yet". */
export function codexStatusLine(entry: CodexEntry): string {
  return entry.status === 'discovered' ? 'Discovered' : 'Not found yet';
}
