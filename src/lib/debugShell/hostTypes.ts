/**
 * What the app around the chat gives the debug shell: the device, the logs, the snapshot slots and the
 * last change. The shell is pure and cannot read any of these, so the host reads them and hands them in.
 */
import type { GameState } from '@/engine/gameStateMachine.types';

/** One line of the Debug log, with its time already written out. */
export interface HostLogLine {
  readonly id: number;
  readonly at: string;
  readonly label: string;
  readonly category: string;
  readonly text: string;
}

/** One entry of the engine's action log, summarised to a line. */
export interface HostActionLine {
  readonly seq: number;
  readonly at: string;
  readonly type: string;
  readonly detail: string;
  readonly phases: string;
}

/** What a snapshot slot says about the game it holds. */
export interface SnapshotInfo {
  readonly name: string;
  readonly savedAtMs: number;
  readonly seed: string;
  readonly elapsedSeconds: number;
  readonly credits: number;
  readonly bytes: number;
}

/** The state a chat command left behind and the state it started from. */
export interface LastChange {
  readonly line: string;
  readonly before: GameState;
  readonly after: GameState;
  readonly actions: readonly string[];
}

export interface DeviceInfo {
  readonly viewport: { readonly width: number; readonly height: number };
  readonly visualViewport: {
    readonly width: number;
    readonly height: number;
    readonly offsetTop: number;
    readonly offsetLeft: number;
    readonly scale: number;
  } | null;
  readonly screen: { readonly width: number; readonly height: number; readonly pixelRatio: number };
  readonly safeArea: {
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
    readonly left: number;
  };
  readonly keyboardOpen: boolean;
  readonly displayMode: string;
  readonly storagePersisted: boolean | null;
  readonly serviceWorker: 'controlled' | 'not controlled' | 'unsupported';
  readonly online: boolean;
  readonly language: string;
  readonly timeZone: string;
  readonly userAgent: string;
}

export interface DebugHostData {
  readonly appVersion: string;
  readonly device: DeviceInfo | null;
  readonly log: readonly HostLogLine[];
  readonly actions: readonly HostActionLine[];
  readonly snapshots: readonly SnapshotInfo[];
  readonly lastChange: LastChange | null;
}

/** Something only the host can do after a line: write or read a snapshot slot. */
export type DebugHostEffect =
  | { readonly kind: 'snapshot_save'; readonly name: string }
  | { readonly kind: 'snapshot_load'; readonly name: string }
  | { readonly kind: 'snapshot_remove'; readonly name: string };

export const MAX_SNAPSHOTS = 5;

export const NO_APP = 'That needs the app around the chat, which is not available here.';
