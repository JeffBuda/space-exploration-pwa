import { useState } from 'react';
import type { GameDispatch, GameState } from '@/engine/gameStateMachine.types';
import {
  EMPTY_COPILOT_SESSION,
  appendCopilotReply,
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
import { copyTextToClipboard } from '@/lib/logStorage';
import { secureRandomUnit } from '@/lib/secureRandom';
import { COPILOT_ADVISOR } from '@/starbot';

const COPY_SUCCESS = 'Conversation copied to the clipboard.';
const COPY_FAILURE =
  "I couldn't copy the conversation — clipboard access didn't work. The transcript is shown below so you can select it and copy it manually.";

/** What the Co-Pilot chat tab renders and calls. */
export interface CopilotChatView {
  readonly messages: readonly CopilotMessage[];
  /** The message whose `[Confirm]` / `[Cancel]` buttons are live, if any. */
  readonly pendingMessageId: number | null;
  readonly onSend: (text: string) => void;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
  /** Copy the current conversation to the clipboard (the chat-log button). */
  readonly onCopyChatLog: () => void;
  /**
   * Plain-text transcript to show as selectable text when the clipboard write
   * failed, so the player can copy it by hand. Null when not needed.
   */
  readonly copyFallbackText: string | null;
  readonly onDismissCopyFallback: () => void;
}

/**
 * Binds the pure Co-Pilot session to React: the history lives in ephemeral state (it
 * survives tab switches, never a reload) and is cleared when the run's seed changes
 * (`RESET_NEW_RUN`, importing a save). Confirmed commands are dispatched as engine actions.
 */
export function useCopilotSession(state: GameState, dispatch: GameDispatch): CopilotChatView {
  const [session, setSession] = useState<CopilotSession>(EMPTY_COPILOT_SESSION);
  const [copyFallbackText, setCopyFallbackText] = useState<string | null>(null);
  const [seed, setSeed] = useState(state.originalSeed);
  if (seed !== state.originalSeed) {
    setSeed(state.originalSeed);
    setSession(EMPTY_COPILOT_SESSION);
    setCopyFallbackText(null);
  }

  const reportCopyOutcome = (transcript: string, copied: boolean): void => {
    setSession((current) =>
      appendCopilotReply(current, copied ? COPY_SUCCESS : COPY_FAILURE, state, Date.now())
    );
    if (!copied) setCopyFallbackText(transcript);
  };

  // The clipboard write is issued synchronously in the caller's tap handler
  // (iOS transient activation); only its outcome is awaited, then reported in chat.
  const copyTranscript = (snapshot: CopilotSession): void => {
    const transcript = formatCopilotTranscript(snapshot, {
      seed: state.originalSeed,
      exportedAtMs: Date.now(),
    });
    void copyTextToClipboard(transcript).then((copied) => reportCopyOutcome(transcript, copied));
  };

  const runEffect = (step: CopilotStep): void => {
    if (step.effect === null) return;
    if (step.effect === 'copy_transcript') copyTranscript(step.session);
    else {
      const transcript = formatCopilotTranscript(step.session, {
        seed: state.originalSeed,
        exportedAtMs: Date.now(),
      });
      downloadTextFile(copilotLogFileName(state.originalSeed), transcript);
    }
  };

  // Effects run inside the tap handler so the clipboard write keeps its user gesture (iOS).
  const run = (step: CopilotStep): void => {
    setSession(step.session);
    step.actions.forEach(dispatch);
    runEffect(step);
  };

  return {
    messages: session.messages,
    pendingMessageId: session.pending?.messageId ?? null,
    onSend: (text) =>
      run(submitCopilotInput(session, text, state, Date.now(), secureRandomUnit, COPILOT_ADVISOR)),
    onConfirm: () => run(confirmPending(session, state, Date.now())),
    onCancel: () => run(cancelPending(session, state, Date.now())),
    onCopyChatLog: () => {
      if (session.messages.length > 0) copyTranscript(session);
    },
    copyFallbackText,
    onDismissCopyFallback: () => setCopyFallbackText(null),
  };
}
