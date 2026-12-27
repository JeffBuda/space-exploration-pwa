import { useRef } from 'react';
import { applyActions } from '@/lib/copilotPlanSupport';
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { APP_VERSION } from '@/lib/appVersion';
import { readDebugDevice } from '@/lib/debugDevice';
import { changeOf, buildDebugHost } from '@/lib/debugHostData';
import { getDebugLog } from '@/lib/debugLog';
import type { DebugHostData, DebugHostEffect, LastChange } from '@/lib/debugShell/hostTypes';
import { logStorage } from '@/lib/logStorage';
import { noop } from '@/lib/noop';
import { createSnapshotStore, type SnapshotStore } from '@/lib/snapshotStore';
import { KEYBOARD_OPEN_DATA_ATTR } from './useKeyboardTracker';

/** The snapshot lines say what happened to the player; the host answers in the chat. */
export interface DebugHostOptions {
  /** Replaces the run with a saved one; false when the save is not valid. */
  readonly onImportSave: (json: string) => boolean;
  readonly say: (text: string) => void;
}

export interface DebugHost {
  readonly read: () => DebugHostData;
  /** Reads what the app keeps for the shell (snapshot slots, storage persistence); the shell waits for it before its first line. */
  readonly warm: () => Promise<void>;
  readonly isWarm: () => boolean;
  readonly record: (line: string, before: GameState, actions: readonly GameAction[]) => void;
  readonly run: (effect: DebugHostEffect, state: GameState) => void;
}

const NO_STORAGE = 'Snapshots need browser storage, which this browser does not give the app.';

function readPersisted(): Promise<boolean | null> {
  if (typeof navigator === 'undefined' || !('storage' in navigator)) return Promise.resolve(null);
  return navigator.storage.persisted().catch(() => null);
}

/** What the debug shell reads from the app (logs, device, snapshot slots, the last change) and the snapshot effects it asks for. Refs only: nothing here renders. */
export function useDebugHost(options: DebugHostOptions): DebugHost {
  const storeRef = useRef<SnapshotStore | null>(null);
  const lastChange = useRef<LastChange | null>(null);
  const persisted = useRef<boolean | null>(null);
  const warm = useRef(false);
  const store = (): SnapshotStore => {
    storeRef.current ??= createSnapshotStore(
      typeof indexedDB === 'undefined' ? undefined : indexedDB
    );
    return storeRef.current;
  };
  const read = (): DebugHostData =>
    buildDebugHost({
      appVersion: APP_VERSION,
      device: readDebugDevice(window, {
        keyboardOpen: document.documentElement.hasAttribute(KEYBOARD_OPEN_DATA_ATTR),
        storagePersisted: persisted.current,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      }),
      debugLog: getDebugLog(),
      actionLog: logStorage.getLogSnapshotSync().entries,
      snapshots: store().infos(),
      lastChange: lastChange.current,
    });
  const save = (name: string, state: GameState): void => {
    void store()
      .save(name, state, Date.now())
      .then((saved) => {
        if (!saved) options.say(NO_STORAGE);
      })
      .catch(() => {
        options.say(NO_STORAGE);
      });
  };
  const load = (name: string): void => {
    void store()
      .read(name, Date.now())
      .then((json) => {
        if (json === null || !options.onImportSave(json)) {
          options.say(`I could not restore snapshot “${name}”. The game was left unchanged.`);
        }
      })
      .catch(() => {
        options.say(`I could not read snapshot “${name}”. The game was left unchanged.`);
      });
  };
  return {
    read,
    warm: async () => {
      const [, keeps] = await Promise.all([store().refresh().catch(noop), readPersisted()]);
      persisted.current = keeps;
      warm.current = true;
    },
    isWarm: () => warm.current,
    record: (line, before, actions) => {
      if (actions.length > 0)
        lastChange.current = changeOf(line, before, applyActions(before, actions), actions);
    },
    run: (effect, state) => {
      if (effect.kind === 'snapshot_save') save(effect.name, state);
      else if (effect.kind === 'snapshot_load') load(effect.name);
      else void store().remove(effect.name).catch(noop);
    },
  };
}
