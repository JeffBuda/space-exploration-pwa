import { useEffect, useRef, useState } from 'react';
import type { GameDispatch, GameState } from '@/engine/gameStateMachine.types';
import {
  appendCopilotReply,
  cancelPending,
  confirmPending,
  formatCopilotTranscript,
  submitCopilotInput,
  type CopilotMessage,
  type CopilotSession,
  type CopilotStep,
} from '@/lib/copilotSession';
import { createInitialCopilotSession } from '@/lib/copilotGreeting';
import { getLocalTimeContext } from '@/lib/localTime';
import { copilotLogFileName } from '@/lib/copilotInfoPlanner';
import { createCopilotPrefsStore } from '@/lib/copilotPrefsStore';
import { downloadTextFile } from '@/lib/downloadFile';
import { copyTextToClipboard } from '@/lib/logStorage';
import { appendStarbotAuditEntries } from '@/lib/starbotDebugLog';
import { noop } from '@/lib/noop';
import { secureRandomUnit } from '@/lib/secureRandom';
import { spokenReplyText } from '@/lib/speechText';
import { COPILOT_ADVISOR } from '@/starbot';
import { isDebugLine } from '@/lib/debugLine';
import { loadDebugShell } from '@/lib/debugShellLoader';
import { plugInDebugHost } from '@/lib/debugHostSlot';
import { pluggedDebugShell } from '@/lib/debugShellSlot';
import { useDebugHost } from './useDebugHost';

const prefsStore = createCopilotPrefsStore();

const COPY_SUCCESS = 'Conversation copied to the clipboard.';
const DEBUG_LOAD_FAILURE = "I couldn't load the debug tools. Check the connection and try again.";
const DEBUG_COPY_SUCCESS = 'Copied to the clipboard.';
const DEBUG_COPY_FAILURE =
  "I couldn't copy that — clipboard access didn't work. The text is shown below so you can select it and copy it manually.";
/** A second copy of the same conversation inside this window is a double-fire, not a new copy. */
const COPY_DEDUPE_MS = 2_000;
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
  /**
   * The half-typed command. Owned here, above `Screen`, so chromeless play
   * (which unmounts the drawer) cannot silently destroy it.
   */
  readonly draft: string;
  readonly onDraftChange: (draft: string) => void;
  /** Live ship state, so the suggestion strip can offer only commands valid right now. */
  readonly state?: GameState;
}

/** A new chat, opened with StarBot's time-aware greeting from the player's local clock. */
function newInitialSession(state: GameState): CopilotSession {
  const nowMs = Date.now();
  return createInitialCopilotSession(state, nowMs, getLocalTimeContext(new Date(nowMs)));
}

/**
 * Binds the pure Co-Pilot session to React: the history lives in ephemeral state (it
 * survives tab switches, never a reload), opens with a time-aware greeting, and is
 * cleared — greeting included — when the run's seed changes (`RESET_NEW_RUN`, importing
 * a save); the half-typed draft is cleared with it. Confirmed commands are dispatched
 * as engine actions. The "disable
 * confirmation" switch is the one setting that outlives both: it is read from the chat's
 * own IndexedDB on mount, kept across a new run, and saved when the player flips it.
 */
export interface CopilotSessionOptions {
  /** Opens the PyBot drawer tab, for "autopylot edit" (the shell owns the drawer). */
  readonly onOpenPyBotTab?: () => void;
  /** Replaces the run with a saved one, for "debug snapshot load"; false when the save is not valid. */
  readonly onImportSave?: (json: string) => boolean;
  /** The replies a tap or spoken command just produced, so the shell can read them aloud. */
  readonly onReplies?: (replies: readonly string[]) => void;
}

/** The StarBot replies a step added to the chat. Debug-shell output is never read aloud. */
function newReplies(before: CopilotSession, step: CopilotStep, line: string): string[] {
  if (isDebugLine(line)) return [];
  return step.session.messages
    .slice(before.messages.length)
    .filter((message) => message.role === 'copilot')
    .map(spokenReplyText);
}

export function useCopilotSession(
  state: GameState,
  dispatch: GameDispatch,
  options: CopilotSessionOptions = {}
): CopilotChatView {
  const [session, setSession] = useState<CopilotSession>(() => newInitialSession(state));
  const [copyFallbackText, setCopyFallbackText] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const copyInFlight = useRef(false);
  const lastCopy = useRef<{ readonly key: string; readonly atMs: number } | null>(null);
  const [seed, setSeed] = useState(state.originalSeed);
  if (seed !== state.originalSeed) {
    setSeed(state.originalSeed);
    setSession((current) => ({
      ...newInitialSession(state),
      confirmations: current.confirmations,
    }));
    setCopyFallbackText(null);
    setDraft('');
  }

  const debugHost = useDebugHost({
    onImportSave: options.onImportSave ?? (() => false),
    say: (text) => {
      setSession((current) => appendCopilotReply(current, text, state, Date.now()));
    },
  });

  useEffect(() => {
    void prefsStore
      .readConfirmations()
      .then((confirmations) => {
        setSession((current) => ({ ...current, confirmations }));
      })
      .catch(noop);
  }, []);

  const reportCopyOutcome = (transcript: string, copied: boolean): void => {
    const nowMs = Date.now();
    setSession((current) => {
      // A rapid second fire of the same copy must not post a second confirmation.
      const last = [...current.messages].reverse().find((m) => m.role === 'copilot');
      if (copied && last?.text === COPY_SUCCESS && nowMs - last.timestampMs < COPY_DEDUPE_MS) {
        return current;
      }
      return appendCopilotReply(current, copied ? COPY_SUCCESS : COPY_FAILURE, state, nowMs);
    });
    if (!copied) setCopyFallbackText(transcript);
  };

  // The clipboard write is issued synchronously in the caller's tap handler
  // (iOS transient activation); only its outcome is awaited, then reported in chat.
  const copyTranscript = (snapshot: CopilotSession): void => {
    if (copyInFlight.current) return;
    const lastMessage = snapshot.messages.at(-1);
    const key = `${snapshot.messages.length}:${lastMessage?.id ?? -1}:${lastMessage?.text ?? ''}`;
    const nowMs = Date.now();
    const last = lastCopy.current;
    if (last !== null && last.key === key && nowMs - last.atMs < COPY_DEDUPE_MS) return;
    lastCopy.current = { key, atMs: nowMs };
    const transcript = formatCopilotTranscript(snapshot, {
      seed: state.originalSeed,
      exportedAtMs: nowMs,
    });
    copyInFlight.current = true;
    void copyTextToClipboard(transcript)
      .then((copied) => reportCopyOutcome(transcript, copied))
      .finally(() => {
        copyInFlight.current = false;
      });
  };

  // Like the transcript copy, the write is issued inside the tap handler and its outcome reported after.
  const copyDebugText = (text: string): void => {
    void copyTextToClipboard(text).then((copied) => {
      const nowMs = Date.now();
      setSession((current) =>
        appendCopilotReply(current, copied ? DEBUG_COPY_SUCCESS : DEBUG_COPY_FAILURE, state, nowMs)
      );
      if (!copied) setCopyFallbackText(text);
    });
  };

  const runEffect = (step: CopilotStep): void => {
    if (step.copyText !== undefined) copyDebugText(step.copyText);
    if (step.hostEffect !== undefined) debugHost.run(step.hostEffect, state);
    if (step.effect === null) return;
    if (step.effect === 'copy_transcript') copyTranscript(step.session);
    else if (step.effect === 'open_pybot_tab') options.onOpenPyBotTab?.();
    else {
      const transcript = formatCopilotTranscript(step.session, {
        seed: state.originalSeed,
        exportedAtMs: Date.now(),
      });
      downloadTextFile(copilotLogFileName(state.originalSeed), transcript);
    }
  };

  // Effects run inside the tap handler so the clipboard write keeps its user gesture (iOS).
  const run = (step: CopilotStep, line: string): void => {
    appendStarbotAuditEntries(step.auditEntries);
    debugHost.record(line, state, step.actions);
    setSession(step.session);
    if (step.session.confirmations !== session.confirmations) {
      void prefsStore.saveConfirmations(step.session.confirmations).catch(noop);
    }
    step.actions.forEach(dispatch);
    runEffect(step);
    // Still inside the tap handler: iPhone Safari only starts speech from a user gesture.
    options.onReplies?.(newReplies(session, step, line));
  };

  const send = (text: string): void => {
    const nowMs = Date.now();
    plugInDebugHost(debugHost.read);
    if (isDebugLine(text) && !debugHost.isWarm()) void debugHost.warm();
    run(
      submitCopilotInput(
        session,
        text,
        state,
        nowMs,
        secureRandomUnit,
        COPILOT_ADVISOR,
        getLocalTimeContext(new Date(nowMs))
      ),
      text
    );
  };

  const confirmedLine = (): string => {
    const command = session.pending?.command;
    return command?.kind === 'debug' ? command.line : (session.pending?.summary ?? 'confirmed');
  };

  // The debug shell is its own chunk; typing "debug" starts the fetch, so this only waits on a very fast send.
  const loadThenSend = (text: string): void => {
    void Promise.all([loadDebugShell(), debugHost.warm()]).then(([loaded]) => {
      if (loaded) send(text);
      else
        setSession((current) => appendCopilotReply(current, DEBUG_LOAD_FAILURE, state, Date.now()));
    });
  };

  return {
    messages: session.messages,
    pendingMessageId: session.pending?.messageId ?? null,
    onSend: (text) => {
      if (isDebugLine(text) && pluggedDebugShell() === null) loadThenSend(text);
      else send(text);
    },
    onConfirm: () => {
      plugInDebugHost(debugHost.read);
      run(confirmPending(session, state, Date.now()), confirmedLine());
    },
    onCancel: () => run(cancelPending(session, state, Date.now()), 'cancelled'),
    onCopyChatLog: () => {
      if (session.messages.length > 0) copyTranscript(session);
    },
    copyFallbackText,
    onDismissCopyFallback: () => setCopyFallbackText(null),
    draft,
    onDraftChange: (value) => {
      setDraft(value);
      if (isDebugLine(value)) {
        void loadDebugShell();
        if (!debugHost.isWarm()) void debugHost.warm();
      }
    },
    state,
  };
}
