import { ELEMENTS, type PeriodicElement } from '@/lib/elements';
import { formatWholeNumberCeil } from './formatNumber';
import type { RouteSafetyTone } from '@/lib/routeSheetView';

export type CodexEntryStatus = 'discovered' | 'hinted' | 'unknown';

/** The nearest revealed system that hints at an undiscovered element. */
export interface CodexHint {
  readonly systemName: string;
  /** Energy to get there along the known lanes, or null when no known route reaches it. */
  readonly energyCost: number | null;
}

export interface CodexEntry {
  readonly element: PeriodicElement;
  readonly status: CodexEntryStatus;
  readonly hint: CodexHint | null;
}

/** One of the "Where next?" picks: a destination worth a trip, with its cost and risk. */
export interface WhereNextView {
  readonly nodeId: string;
  readonly name: string;
  readonly energyCost: number;
  readonly newSymbols: readonly string[];
  readonly safety: { readonly tone: RouteSafetyTone; readonly label: string };
}

/** All 118 elements with their status. A hint is only attached while the element is "hinted". */
export function codexEntries(
  discovered: readonly number[],
  hinted: readonly number[],
  hintSources: Readonly<Record<number, CodexHint>> = {}
): readonly CodexEntry[] {
  const found = new Set(discovered);
  const near = new Set(hinted);
  return ELEMENTS.map((element): CodexEntry => {
    if (found.has(element.atomicNumber)) return { element, status: 'discovered', hint: null };
    if (!near.has(element.atomicNumber)) return { element, status: 'unknown', hint: null };
    return { element, status: 'hinted', hint: hintSources[element.atomicNumber] ?? null };
  });
}

/** "Hinted in Kepler · 4 EN", "Not found yet", or "Discovered". */
export function codexStatusLine(entry: CodexEntry): string {
  if (entry.status === 'discovered') return 'Discovered';
  if (entry.status === 'unknown') return 'Not hinted by any system you have found yet';
  if (!entry.hint) return 'Hinted nearby';
  const cost =
    entry.hint.energyCost === null ? '' : ` · ${formatWholeNumberCeil(entry.hint.energyCost)} EN`;
  return `Hinted in ${entry.hint.systemName}${cost}`;
}
