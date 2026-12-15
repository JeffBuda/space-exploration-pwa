import { Suspense, lazy } from 'react';
import type { DebugLogFilter } from '@/lib/debugLog';

const DebugLogSection = lazy(async () => {
  const { DebugLogSection: Section } = await import('./DebugLogPanel');
  return { default: Section };
});

export interface LazyDebugLogSectionProps {
  /** Subtype filter owned by the Log tab, whose row renders the subtype select + copy. */
  readonly filter?: DebugLogFilter;
  readonly onFilterChange?: (filter: DebugLogFilter) => void;
}

/**
 * The Debug view loads on first use: a diagnostics screen most players never open stays out of
 * the entry bundle (the PWA precache holds the chunk, so it also loads offline).
 */
export function LazyDebugLogSection(props: LazyDebugLogSectionProps) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading Debug log…</p>}>
      <DebugLogSection filter={props.filter} onFilterChange={props.onFilterChange} />
    </Suspense>
  );
}
