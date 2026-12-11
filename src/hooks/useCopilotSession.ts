import { useState } from 'react';
import type { GameDispatch, GameState } from '@/engine/gameStateMachine.types';
import {
  EMPTY_COPILOT_SESSION,
  cancelPending,
  confirmPending,
  formatCopilotTranscript,
  submitCopilotInput,
  type CopilotMessage,
  type CopilotSession,
  type CopilotStep,
} from '@/lib/copilotSession';
import { copilotLogFileName } from '@/lib/copilotInfoPlanner';
import { downloadTextFile } from '@/lib/downloadFile';
import { copyTextSyncSafe } from '@/lib/logStorage';
import { secureRandomUnit } from '@/lib/secureRandom';
import { COPILOT_ADVISOR } from '@/starbot';

/** What the Co-Pilot chat tab renders and calls. */
export interface CopilotChatView {
  readonly messages: readonly CopilotMessage[];
  /** The message whose `[Confirm]` / `[Cancel]` buttons are live, if any. */
  readonly pendingMessageId: number | null;
  readonly onSend: (text: string) => void;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

function runEffect(step: CopilotStep, seed: string): void {
  if (step.effect === null) return;
  const transcript = formatCopilotTranscript(step.session, { seed, exportedAtMs: Date.now() });
  if (step.effect === 'copy_transcript') copyTextSyncSafe(transcript);
  else downloadTextFile(copilotLogFileName(seed), transcript);
}

/**
 * Binds the pure Co-Pilot session to React: the history lives in ephemeral state (it
 * survives tab switches, never a reload) and is cleared when the run's seed changes
 * (`RESET_NEW_RUN`, importing a save). Confirmed commands are dispatched as engine actions.
 */
export function useCopilotSession(state: GameState, dispatch: GameDispatch): CopilotChatView {
  const [session, setSession] = useState<CopilotSession>(EMPTY_COPILOT_SESSION);
  const [seed, setSeed] = useState(state.originalSeed);
  if (seed !== state.originalSeed) {
    setSeed(state.originalSeed);
    setSession(EMPTY_COPILOT_SESSION);
  }

  // Effects run inside the tap handler so the clipboard write keeps its user gesture (iOS).
  const run = (step: CopilotStep): void => {
    setSession(step.session);
    step.actions.forEach(dispatch);
    runEffect(step, state.originalSeed);
  };

  return {
    messages: session.messages,
    pendingMessageId: session.pending?.messageId ?? null,
    onSend: (text) =>
      run(submitCopilotInput(session, text, state, Date.now(), secureRandomUnit, COPILOT_ADVISOR)),
    onConfirm: () => run(confirmPending(session, state, Date.now())),
    onCancel: () => run(cancelPending(session, state, Date.now())),
  };
}
