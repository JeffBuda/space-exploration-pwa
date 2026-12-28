import { useSyncExternalStore } from 'react';
import {
  getConsoleBuffer,
  subscribeConsoleBuffer,
  type ConsoleBufferEntry,
} from '@/lib/consoleBuffer';

/** Stable empty server snapshot: SSR never has captured entries (and the reference must not churn). */
const SERVER_SNAPSHOT: readonly ConsoleBufferEntry[] = [];

/** The captured `console.*`/runtime-error buffer, live as entries arrive. */
export function useConsoleBuffer(): readonly ConsoleBufferEntry[] {
  return useSyncExternalStore(subscribeConsoleBuffer, getConsoleBuffer, () => SERVER_SNAPSHOT);
}
