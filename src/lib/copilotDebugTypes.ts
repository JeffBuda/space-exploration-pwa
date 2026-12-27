import type { HackCommand } from './copilotHackTypes';
import type { DebugHostEffect } from './debugShell/hostTypes';
import type { DebugView } from './debugShell/types';

/** What a chat session keeps for the debug shell: the last result, whole, so `more`, `note` and `copy` need no second run. */
export interface DebugSessionSlot {
  readonly debugView?: DebugView | null;
}

/** What a debug step or plan hands the host besides actions: text for the clipboard, or a snapshot job only the host can do. */
export interface DebugStepOutput {
  readonly copyText?: string;
  readonly hostEffect?: DebugHostEffect;
}

/**
 * Tester commands of the Ship Co-Pilot. A line that opens with `debug` or `dbg` is read whole by
 * the debug shell (`src/lib/debugShell`), which is loaded on demand. `line` is the text as typed.
 * Whether it only reads or also moves, docks or saves a note is for the shell to say when it runs.
 */
export interface DebugCommand {
  readonly kind: 'debug';
  readonly line: string;
  /** Set only on the line a player agreed to: the shell then runs the removal it asked about. */
  readonly confirmed?: true;
}

/** The commands the core tables do not hold: the freighter hacks and the debug tools. */
export type ToolCommand = HackCommand | DebugCommand;
