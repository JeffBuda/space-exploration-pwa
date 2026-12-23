import type { Dispatch } from 'react';
import { importSave } from '@/lib/persistence';
import type { ScriptShell } from '../library/scriptStore';
import {
  buildFaultDump,
  createSeedGameState,
  DEFAULT_SEED,
  runTrial,
  stepSession,
} from '../sim/session';
import { activeScript, type IdeAction, type IdeState } from './ideState';

const READ_FAILED = 'That file could not be read.';
const INVALID_SAVE = 'That is not a valid game save JSON.';
const NO_LOCAL_SAVE = 'No saved game was found in this browser.';
const DUMP_COPIED = 'Fault dump copied to clipboard.';
const DUMP_FAILED = 'Could not copy fault dump to clipboard.';
const LOG_COPIED = 'Log copied to clipboard.';
const LOG_FAILED = 'Could not copy the log to clipboard.';

export interface SimSession {
  readonly state: IdeState;
  readonly dispatch: Dispatch<IdeAction>;
  readonly shell: ScriptShell;
}

export interface ForkCommands {
  readonly draftSeed: (draft: string) => void;
  readonly applyNewSeed: () => void;
  readonly openForkSave: () => void;
  readonly forkSaveFile: (file: File) => void;
  readonly forkSavePaste: (json: string) => void;
  readonly forkLocalSave: () => void;
}

export interface RunCommands {
  readonly checkNow: () => void;
  readonly trialRun: () => void;
  readonly stepRun: () => void;
  readonly resetSession: () => void;
  readonly copyFaultDump: () => void;
  readonly copyLog: (text: string) => void;
}

function forkJsonText(dispatch: Dispatch<IdeAction>, json: string): void {
  const restored = importSave(json);
  if (restored === null) {
    dispatch({ type: 'forkSaveProblem', message: INVALID_SAVE });
    return;
  }
  dispatch({
    type: 'sessionForked',
    seed: restored.state.originalSeed,
    gameState: restored.state,
    origin: 'save',
  });
}

function loadLocalSave(dispatch: Dispatch<IdeAction>, shell: ScriptShell): void {
  shell.loadGameSave().then(
    (saved) => {
      if (saved === null) dispatch({ type: 'forkSaveProblem', message: NO_LOCAL_SAVE });
      else {
        dispatch({
          type: 'sessionForked',
          seed: saved.originalSeed,
          gameState: saved,
          origin: 'save',
        });
      }
    },
    () => {
      dispatch({ type: 'forkSaveProblem', message: NO_LOCAL_SAVE });
    }
  );
}

export function forkCommands({ state, dispatch, shell }: SimSession): ForkCommands {
  const forkJson = (json: string): void => {
    forkJsonText(dispatch, json);
  };
  return {
    draftSeed: (draft) => {
      dispatch({ type: 'seedDrafted', draft });
    },
    applyNewSeed: () => {
      const seed = state.seedDraft.trim() || DEFAULT_SEED;
      dispatch({
        type: 'sessionForked',
        seed,
        gameState: createSeedGameState(seed),
        origin: 'seed',
      });
    },
    openForkSave: () => {
      dispatch({ type: 'dialogOpened', kind: 'forkSave' });
    },
    forkSaveFile: (file) => {
      shell.readText(file).then(forkJson, () => {
        dispatch({ type: 'forkSaveProblem', message: READ_FAILED });
      });
    },
    forkSavePaste: forkJson,
    forkLocalSave: () => {
      loadLocalSave(dispatch, shell);
    },
  };
}

function copyDump({ state, dispatch, shell }: SimSession, source: string): void {
  const fault = state.lastRunSummary?.fault ?? state.pybot.fault;
  if (fault === null) return;
  const dump = buildFaultDump({
    source,
    fault,
    memory: state.pybot.memory,
    lastCommands: state.lastCommands,
    seed: state.seed,
    phase: state.gameState.gamePhase,
  });
  shell.copyText(dump).then(
    () => {
      dispatch({ type: 'noticed', message: DUMP_COPIED });
    },
    () => {
      dispatch({ type: 'noticed', message: DUMP_FAILED });
    }
  );
}

function copyLogText({ dispatch, shell }: SimSession, text: string): void {
  shell.copyText(text).then(
    () => {
      dispatch({ type: 'noticed', message: LOG_COPIED });
    },
    () => {
      dispatch({ type: 'noticed', message: LOG_FAILED });
    }
  );
}

export function runCommands(session: SimSession): RunCommands {
  const { state, dispatch } = session;
  const activeSource = (): string => activeScript(state)?.record.source ?? '';
  return {
    checkNow: () => {
      dispatch({ type: 'checkedNow' });
    },
    trialRun: () => {
      dispatch({
        type: 'trialCompleted',
        outcome: runTrial(activeSource(), state.gameState, state.pybot),
      });
    },
    stepRun: () => {
      dispatch({
        type: 'stepCompleted',
        result: stepSession(activeSource(), state.gameState, state.pybot, state.lastCommands),
      });
    },
    resetSession: () => {
      dispatch({
        type: 'sessionForked',
        seed: state.seed,
        gameState: state.baseState,
        origin: state.origin,
      });
    },
    copyFaultDump: () => {
      copyDump(session, activeSource());
    },
    copyLog: (text) => {
      copyLogText(session, text);
    },
  };
}
