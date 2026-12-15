import { useSyncExternalStore } from 'react';
import { getDebugLog, subscribeDebugLog, type DebugLogEntry } from '@/lib/debugLog';

/** Stable empty server snapshot: SSR never has in-memory lines (and the reference must not churn). */
const SERVER_SNAPSHOT: readonly DebugLogEntry[] = [];

/** The in-app Debug log (Comms > Log > Debug), live as lines are appended. */
export function useDebugLog(): readonly DebugLogEntry[] {
  return useSyncExternalStore(subscribeDebugLog, getDebugLog, () => SERVER_SNAPSHOT);
}
