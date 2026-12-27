/** The playtest lines that replace the run or touch a snapshot slot: what they ask first and what they do. */
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { applyActions } from '../copilotPlanSupport';
import { MAX_SNAPSHOTS, NO_APP, type DebugHostData, type SnapshotInfo } from './hostTypes';
import { isoStamp } from './stamp';
import { marked } from './writeMark';
import type { Parsed, WriteCommand, WriteDone } from './types';

export type ToolWrite = Extract<WriteCommand, { readonly cmd: 'newRun' | 'snapshot' }>;
type SnapshotWrite = Extract<ToolWrite, { readonly cmd: 'snapshot' }>;

export interface Confirmation {
  readonly line: string;
  readonly summary: string;
}

const ok = <T>(value: T): Parsed<T> => ({ ok: true, value });
const err = (error: string): Parsed<never> => ({ ok: false, error });

export const isToolWrite = (write: WriteCommand): write is ToolWrite =>
  write.cmd === 'newRun' || write.cmd === 'snapshot';

const slotText = (info: SnapshotInfo): string =>
  `“${info.name}” (seed ${info.seed}, saved ${isoStamp(info.savedAtMs)})`;

/** The slot a name points at: an exact name, else the one slot whose name starts with it. */
function findSlot(host: DebugHostData, name: string): Parsed<SnapshotInfo> {
  const exact = host.snapshots.find((info) => info.name === name);
  if (exact !== undefined) return ok(exact);
  const near = host.snapshots.filter((info) => info.name.startsWith(name));
  if (near.length === 1) return ok(near[0]);
  const names = host.snapshots.map((info) => info.name).join(', ');
  const have = names === '' ? 'There are no snapshots yet.' : `The snapshots are: ${names}.`;
  return err(
    near.length > 1
      ? `“${name}” could be ${near.map((info) => info.name).join(' or ')}. Be more exact.`
      : `There is no snapshot called “${name}”. ${have}`
  );
}

const slotConfirm = (write: SnapshotWrite, info: SnapshotInfo): Confirmation => {
  const line = `debug snapshot ${write.op} ${info.name}`;
  if (write.op === 'load') {
    return {
      line,
      summary: `Restoring ${slotText(info)} replaces the whole run, including notes made since`,
    };
  }
  return { line, summary: `This deletes snapshot ${slotText(info)}` };
};

function snapshotConfirm(write: SnapshotWrite, host: DebugHostData | null): Confirmation | null {
  if (host === null) return null;
  if (write.op === 'save') {
    const held = host.snapshots.find((info) => info.name === write.name);
    return held === undefined
      ? null
      : {
          line: `debug snapshot save ${write.name}`,
          summary: `Snapshot ${slotText(held)} already exists, and saving replaces it`,
        };
  }
  const slot = findSlot(host, write.name);
  return slot.ok ? slotConfirm(write, slot.value) : null;
}

/** What the player must agree to before this line runs, or null when it can run at once. */
export function confirmationFor(write: ToolWrite, host: DebugHostData | null): Confirmation | null {
  if (write.cmd === 'newRun') {
    return {
      line: `debug new run seed ${write.seed}`,
      summary: `This ends the current run and starts a new one from seed “${write.seed}”`,
    };
  }
  return snapshotConfirm(write, host);
}

function newRun(
  write: Extract<ToolWrite, { readonly cmd: 'newRun' }>,
  state: GameState
): Parsed<WriteDone> {
  const actions: readonly GameAction[] = [{ type: 'DEBUG_NEW_RUN', payload: { seed: write.seed } }];
  const next = applyActions(state, actions);
  if (next.originalSeed !== write.seed)
    return err('The game rejected that seed. Nothing was changed.');
  return ok({
    actions,
    next,
    text: `Started a new run from seed “${write.seed}”.${marked(state)}`,
    view: null,
  });
}

function saveSlot(write: SnapshotWrite, state: GameState, host: DebugHostData): Parsed<WriteDone> {
  const held = host.snapshots.some((info) => info.name === write.name);
  if (!held && host.snapshots.length >= MAX_SNAPSHOTS) {
    return err(
      `All ${String(MAX_SNAPSHOTS)} snapshot slots are used. Free one first: "debug snapshot rm <name>".`
    );
  }
  return ok({
    actions: [],
    next: state,
    text: `${held ? 'Replacing' : 'Saving'} snapshot “${write.name}” (seed ${state.originalSeed}).`,
    view: null,
    effect: { kind: 'snapshot_save', name: write.name },
  });
}

function restoreOrDelete(
  write: SnapshotWrite,
  state: GameState,
  host: DebugHostData
): Parsed<WriteDone> {
  const slot = findSlot(host, write.name);
  if (!slot.ok) return slot;
  const loading = write.op === 'load';
  return ok({
    actions: [],
    next: state,
    text: loading
      ? `Restoring snapshot ${slotText(slot.value)}.`
      : `Deleting snapshot “${slot.value.name}”.`,
    view: null,
    effect: { kind: loading ? 'snapshot_load' : 'snapshot_remove', name: slot.value.name },
  });
}

/** Runs one confirmed line. A snapshot line needs the app around the chat, because the slots live there. */
export function runToolWrite(
  write: ToolWrite,
  state: GameState,
  host: DebugHostData | null
): Parsed<WriteDone> {
  if (write.cmd === 'newRun') return newRun(write, state);
  if (host === null) return err(NO_APP);
  return write.op === 'save' ? saveSlot(write, state, host) : restoreOrDelete(write, state, host);
}
