/**
 * What the app around the chat gives the debug shell (logs, device, snapshot slots, the last change).
 * The shell is pure, so the host plugs in a reader and the chat step calls it only for a debug line.
 */
import type { DebugHostData } from './debugShell/hostTypes';

type HostReader = () => DebugHostData;

let reader: HostReader | null = null;

export function plugInDebugHost(next: HostReader | null): void {
  reader = next;
}

/** The host's data right now, or null where no app is plugged in (tests, stories). */
export const readDebugHost = (): DebugHostData | null => (reader === null ? null : reader());
