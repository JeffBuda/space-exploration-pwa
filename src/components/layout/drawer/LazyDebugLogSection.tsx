import { Suspense, lazy } from 'react';

const DebugLogSection = lazy(async () => {
  const { DebugLogSection: Section } = await import('./DebugLogPanel');
  return { default: Section };
});

/**
 * The Debug view loads on first use: a diagnostics screen most players never open stays out of
 * the entry bundle (the PWA precache holds the chunk, so it also loads offline).
 */
export function LazyDebugLogSection() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading Debug log…</p>}>
      <DebugLogSection />
    </Suspense>
  );
}
