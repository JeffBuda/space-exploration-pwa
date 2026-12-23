import type { CommandCall, Callable } from '../host/planCommand';
import type { PlannedAction } from '../host/plannedAction';
import { HEARTBEAT_SECONDS } from './fingerprint';
import type { PyBotState, RunnerGameState } from './state';

/** True while the game is inside a minigame or awaiting minigame result acknowledgement. */
export function isMinigamePhase(state: RunnerGameState): boolean {
  return (
    state.gamePhase === 'MINIGAME' ||
    state.minigames.active !== null ||
    Boolean(state.minigames.pendingResult)
  );
}

interface HostMinigamePlan {
  readonly action: PlannedAction;
  readonly command: CommandCall;
}

export function hostMinigamePlan(state: RunnerGameState): HostMinigamePlan | null {
  if (state.minigames.pendingResult) {
    return {
      action: { type: 'MINIGAME_ACKNOWLEDGE_RESULT' },
      command: { verb: 'acknowledge_result', args: [] },
    };
  }
  if (state.minigames.active !== null) {
    return {
      action: { type: 'MINIGAME_ASSIST' },
      command: { verb: 'assist', args: [] },
    };
  }
  return null;
}

export interface HostMinigameResolution {
  readonly pybot: PyBotState;
  readonly actions: readonly PlannedAction[];
  readonly command: CommandCall | null;
  readonly dirty: boolean;
  readonly logged: boolean;
}

/**
 * Resolves an active minigame directly in the host via the d100 assist roll without invoking the
 * Python script. Preserves `memory`, `rng`, and `counters.runs` (since the script was skipped).
 */
export function resolveHostMinigame(input: {
  readonly state: RunnerGameState;
  readonly pybot: PyBotState;
  readonly fp: string;
  readonly heartbeatOnly: boolean;
  readonly callable: Callable;
  readonly changesState: (action: PlannedAction) => boolean;
}): HostMinigameResolution {
  const { state, pybot, fp, heartbeatOnly, callable, changesState } = input;
  const plan = hostMinigamePlan(state);
  const canApply = plan !== null && callable(plan.action.type) && changesState(plan.action);
  const actions: readonly PlannedAction[] = canApply ? [plan.action] : [];
  const command: CommandCall | null = canApply ? plan.command : null;
  const acted = actions.length > 0;
  return {
    pybot: {
      ...pybot,
      lastFingerprint: fp,
      lastRunAtSeconds: state.elapsedSeconds,
      nextHeartbeatAtSeconds: state.elapsedSeconds + HEARTBEAT_SECONDS,
      offlineSeconds: 0,
      fault: null,
      counters: {
        runs: pybot.counters.runs,
        commandsSent: pybot.counters.commandsSent + (acted ? 1 : 0),
      },
    },
    actions,
    command,
    dirty: acted || !heartbeatOnly,
    logged: acted,
  };
}
