import type { GameState } from '@/engine/gameStateMachine.types';
import { getSuggestedActions, type CopilotSuggestion } from '@/lib/copilotSuggestions';
import {
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
} from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { useKeyboardOpen } from '@/hooks/useKeyboardOpen';
import { usePlaceholderSelection } from '@/hooks/usePlaceholderSelection';
import { useRisingEdgeSignal } from '@/hooks/useRisingEdgeSignal';
import { appendVoiceDebugLog } from '@/lib/voiceDebugLog';
import type { SpeechRecognitionControl } from '@/hooks/useSpeechRecognition';
import type { VoiceOutputToggle } from '@/lib/voiceOutputControl';
import { KeyboardBar } from './ChatKeyboardBar';
import { VoiceBar } from './ChatVoiceBar';

/**
 * Speech errors that leave voice unusable until the player chooses to retry:
 * no permission, no service, no microphone, or a declined model download. These expand the text fallback
 * automatically; transient ones (`no-speech`, `network`) keep voice primary
 * and just show a note the player can retry from.
 */
const BLOCKING_SPEECH_ERRORS: ReadonlySet<string> = new Set([
  'not-allowed',
  'service-not-allowed',
  'audio-capture',
  'start-failed',
  'download-declined',
]);

export const VOICE_UNAVAILABLE_NOTE =
  'Voice isn’t available in this browser — type a command instead.';

/** One-tap starters (`yes`/`no` while a proposal is pending) and typed-prefix completions. */
function SuggestionStrip({
  draft,
  pending,
  hidden,
  gameState,
  onApply,
}: {
  draft: string;
  pending: boolean;
  hidden: boolean;
  gameState?: GameState;
  onApply: (suggestion: CopilotSuggestion) => void;
}) {
  const suggestions = hidden ? [] : getSuggestedActions(gameState, { draft, pending });
  if (suggestions.length === 0) return null;
  // Chips swallow `mousedown` so tapping one never blurs a focused input.
  const keepFocus = (event: MouseEvent) => event.preventDefault();
  return (
    <div
      aria-label="Suggested commands"
      className="flex gap-2 overflow-x-auto border-t border-border px-2 xl:gap-1.5"
    >
      {suggestions.map((suggestion) => (
        <ActionButton
          key={suggestion.text}
          size="sm"
          variant="outline"
          className="min-h-[44px] shrink-0"
          onMouseDown={keepFocus}
          onClick={() => onApply(suggestion)}
        >
          {suggestion.text}
        </ActionButton>
      ))}
    </div>
  );
}

/**
 * Composer: voice-first where the browser supports Web Speech (the text field
 * is not even mounted until the player asks for it, so voice use can never pop
 * the soft keyboard), and the plain text bar everywhere else. A spoken final
 * transcript goes through `onSend` — the exact handler typed input uses — so
 * parser, planner, fog-of-war and `[Confirm]`/`[Cancel]` gates apply to voice
 * exactly as they do to typing.
 */
export function ChatInputBar({
  speech,
  voiceStatusNode,
  keyboardNoteNode,
  onSend,
  onCopyChatLog,
  copyDisabled,
  pending,
  controlledDraft,
  onDraftChange,
  gameState,
  voiceOutput,
}: {
  speech: SpeechRecognitionControl;
  /** Live-region node for the listening state, rendered inside the voice bar. */
  voiceStatusNode: ReactNode;
  /** Live-region node for the text-bar note (unsupported browser / blocking error). */
  keyboardNoteNode: ReactNode;
  onSend: (text: string) => void;
  onCopyChatLog: () => void;
  copyDisabled: boolean;
  pending: boolean;
  /** Shell-owned draft (from `useCopilotSession`); absent in standalone stories/tests, which keep a local one. */
  controlledDraft?: string;
  onDraftChange?: (draft: string) => void;
  /** Live ship state for phase-valid suggestions; absent in standalone stories/tests. */
  gameState?: GameState;
  /** The speaker button's state; absent where the shell offers no spoken replies. */
  voiceOutput?: VoiceOutputToggle;
}) {
  const [localDraft, setLocalDraft] = useState('');
  const draft = controlledDraft ?? localDraft;
  const setDraft = (next: string): void => {
    if (onDraftChange) onDraftChange(next);
    else setLocalDraft(next);
  };
  const formRef = useRef<HTMLFormElement>(null);
  const keyboardOpen = useKeyboardOpen();
  const [modeOverride, setModeOverride] = useState<'voice' | 'keyboard' | null>(null);
  const [manualFocusSignal, setManualFocusSignal] = useState(0);
  const keyboardForced = !speech.isSupported || BLOCKING_SPEECH_ERRORS.has(speech.errorCode ?? '');
  const mode = keyboardForced ? 'keyboard' : (modeOverride ?? 'voice');
  const openKeyboard = (): void => {
    appendVoiceDebugLog(
      `ui openKeyboard tap isSupported=${String(speech.isSupported)} isListening=${String(speech.isListening)} phase=${speech.speechState} errorCode=${speech.errorCode ?? 'null'} action=stopListening+clearError`
    );
    speech.stopListening();
    speech.clearError();
    setModeOverride('keyboard');
    setManualFocusSignal((signal) => signal + 1);
  };
  const openVoice = (): void => {
    appendVoiceDebugLog(
      `ui openVoice tap isSupported=${String(speech.isSupported)} isListening=${String(speech.isListening)} phase=${speech.speechState} errorCode=${speech.errorCode ?? 'null'} action=clearError`
    );
    speech.clearError();
    setModeOverride('voice');
  };
  const submitDraft = (): void => {
    if (draft.trim() === '') return;
    onSend(draft);
    setDraft('');
  };
  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    submitDraft();
  };
  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    submitDraft();
  };
  const queuePlaceholderSelection = usePlaceholderSelection(formRef, draft);
  const applySuggestion = (suggestion: CopilotSuggestion) => {
    if (!suggestion.completion) {
      onSend(suggestion.text);
      return;
    }
    setDraft(suggestion.text);
    const open = suggestion.text.indexOf('<');
    const close = suggestion.text.indexOf('>');
    if (open >= 0 && close > open) queuePlaceholderSelection(open, close + 1);
  };
  // A blocking speech error also asks for the field: its rising edge bumps the signal.
  const blockingError = BLOCKING_SPEECH_ERRORS.has(speech.errorCode ?? '');
  const focusSignal = manualFocusSignal + useRisingEdgeSignal(blockingError);
  return (
    <div data-testid="chat-composer" className="shrink-0">
      <SuggestionStrip
        draft={draft}
        pending={pending}
        hidden={keyboardOpen}
        gameState={gameState}
        onApply={applySuggestion}
      />
      {mode === 'voice' ? (
        <VoiceBar
          speech={speech}
          statusNode={voiceStatusNode}
          keyboardOpen={keyboardOpen}
          copyDisabled={copyDisabled}
          onCopyChatLog={onCopyChatLog}
          onOpenKeyboard={openKeyboard}
          voiceOutput={voiceOutput}
        />
      ) : (
        <KeyboardBar
          formRef={formRef}
          draft={draft}
          onDraftChange={setDraft}
          pending={pending}
          keyboardOpen={keyboardOpen}
          focusSignal={focusSignal}
          noteNode={keyboardNoteNode}
          onOpenVoice={speech.isSupported ? openVoice : undefined}
          copyDisabled={copyDisabled}
          onCopyChatLog={onCopyChatLog}
          voiceOutput={voiceOutput}
          onSubmit={submit}
          onInputKeyDown={handleInputKeyDown}
        />
      )}
    </div>
  );
}
