/**
 * The debug shell is a separate chunk that the host loads the first time a debug line is typed.
 * Until it is plugged in, a debug line says so instead of running.
 */
import type { DebugShellPort } from './debugShell/types';

let plugged: DebugShellPort | null = null;

export function plugInDebugShell(shell: DebugShellPort): void {
  plugged = shell;
}

export const pluggedDebugShell = (): DebugShellPort | null => plugged;
