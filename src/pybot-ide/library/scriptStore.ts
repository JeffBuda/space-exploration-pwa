import type { GameState } from '@/engine/gameStateMachine.types';
import type { ScriptPatch, ScriptRecord } from './schema';

/** Where scripts are kept. The shell implements it; the core never touches storage. */
export interface ScriptStore {
  /** Stores a new script. */
  create(record: ScriptRecord): Promise<void>;
  /** Changes the named fields of one stored script. Writes are issued in order, so the last one for an id is kept. */
  update(id: string, patch: ScriptPatch): Promise<void>;
}

export interface OpenedLibrary {
  readonly store: ScriptStore;
  /** Every readable script, in the order storage returned them. Never empty: a new library starts with the starter. */
  readonly scripts: readonly ScriptRecord[];
  /** False when nothing survives a reload, and the IDE says so. */
  readonly persistent: boolean;
  /** Messages to show as the library opens: unreadable scripts, or no storage at all. */
  readonly notices: readonly string[];
}

/** The browser side of the IDE: files, clipboard, read-only game save access, and fresh ids. The shell provides it. */
export interface ScriptShell {
  readText(file: File): Promise<string>;
  download(fileName: string, text: string): void;
  newId(): string;
  copyText(text: string): Promise<void>;
  loadGameSave(): Promise<GameState | null>;
}
