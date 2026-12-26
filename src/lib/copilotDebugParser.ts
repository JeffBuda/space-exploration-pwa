/**
 * `debug` lines for the Ship Co-Pilot. A line is claimed only when `debug` or `dbg` is its first
 * word, so no other sentence reads differently. The debug shell, loaded on demand, reads the line
 * when the chat runs it; this only wraps the line as a command. Pure.
 */
import type { Resolved } from './copilotResolution';
import { isDebugLine } from './debugLine';

/** The command a `debug …` line names, or `null` when the line is not a debug line. */
export function resolveDebugLine(clause: string): Resolved | null {
  return isDebugLine(clause)
    ? { command: { kind: 'debug', line: clause.trim() }, note: null }
    : null;
}
