import { useSyncExternalStore } from 'react';
import {
  getConsoleBuffer,
  subscribeConsoleBuffer,
  type ConsoleBufferEntry,
} from '@/lib/consoleBuffer';

/** The captured `console.*`/runtime-error buffer, live as entries arrive. */
export function useConsoleBuffer(): readonly ConsoleBufferEntry[] {
  return useSyncExternalStore(subscribeConsoleBuffer, getConsoleBuffer);
}
