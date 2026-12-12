import { useSyncExternalStore } from 'react';
import { getDebugLog, subscribeDebugLog, type DebugLogEntry } from '@/lib/debugLog';

/** The in-app Debug log (Comms > Log > Debug), live as lines are appended. */
export function useDebugLog(): readonly DebugLogEntry[] {
  return useSyncExternalStore(subscribeDebugLog, getDebugLog);
}
