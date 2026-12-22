/**
 * Language-blind PyBot state types stored on `GameState` (SPEC.md section 7).
 * Leaf type module: imports nothing from `src/pybot/` so the engine stays completely
 * decoupled from the Python VM and parser.
 */

export type PyBotMode = 'IDLE' | 'ACTIVE' | 'PAUSED' | 'FAULT' | 'ENDED';

export type PyBotJsonPrimitive = null | boolean | number | string;

export type PyBotJsonValue = PyBotJsonPrimitive | readonly PyBotJsonValue[] | PyBotJsonObject;

export interface PyBotJsonObject {
  readonly [key: string]: PyBotJsonValue;
}

export interface PyBotRngState {
  readonly words: readonly number[];
  readonly index: number;
}

export interface PyBotMemoryKeySize {
  readonly key: string;
  readonly bytes: number;
}

export interface PyBotStackFrame {
  readonly name: string;
  readonly line: number;
  readonly col: number;
}

export interface PyBotFaultSlice {
  readonly kind: string;
  readonly message: string;
  readonly line: number;
  readonly col: number;
  readonly stack: readonly PyBotStackFrame[];
  readonly memoryKeys: readonly PyBotMemoryKeySize[];
}

export interface PyBotCountersSlice {
  readonly runs: number;
  readonly commandsSent: number;
}

/** Persistent AutoPylot (`pybot`) slice on `GameState` (plain JSON, mirrors `PyBotState`). */
export interface PyBotSlice {
  readonly mode: PyBotMode;
  readonly scriptId: string;
  readonly scriptName: string;
  readonly source: string;
  /** Snapshot of the source text at the most recent verified activation (used for drift diff). */
  readonly lastVerifiedSnapshot: string;
  readonly languageVersion: number;
  readonly memory: PyBotJsonObject;
  readonly rng: PyBotRngState;
  readonly lastFingerprint: string;
  readonly lastRunAtSeconds: number | null;
  readonly nextHeartbeatAtSeconds: number;
  readonly offlineSeconds: number;
  readonly wakeAtSeconds: number | null;
  readonly fault: PyBotFaultSlice | null;
  readonly counters: PyBotCountersSlice;
}

export interface PyBotActivatePayload {
  readonly scriptId: string;
  readonly scriptName: string;
  readonly source: string;
  readonly languageVersion: number;
  readonly resetMemory?: boolean;
  /** Optional JSON keys merged into persistent `memory` on activation (e.g. charter/orders). */
  readonly initialMemory?: PyBotJsonObject;
  readonly rng?: PyBotRngState;
}

export interface PyBotPatchMemoryPayload {
  readonly patch: PyBotJsonObject;
  /** When true, replaces `memory` outright instead of shallow-merging keys. */
  readonly replace?: boolean;
}
