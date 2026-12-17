import { CONFIRMATION_POLICY_TEXT } from '@/lib/copilotConfirmationText';
import { noop } from '@/lib/noop';
import { useRef } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import type { CopilotChatView } from '@/hooks/useCopilotSession';
import { useScrollToBottom } from '@/hooks/useScrollToBottom';
import { useSpeechRecognition, type SpeechRecognitionControl } from '@/hooks/useSpeechRecognition';
import { ChatBubble } from './ChatBubble';
import { ChatInputBar, VOICE_UNAVAILABLE_NOTE } from './ChatInputBar';

export type ChatTabProps = CopilotChatView;

const EMPTY_CHAT: ChatTabProps = {
  messages: [],
  pendingMessageId: null,
  onSend: noop,
  onConfirm: noop,
  onCancel: noop,
  onCopyChatLog: noop,
  copyFallbackText: null,
  onDismissCopyFallback: noop,
  draft: '',
  onDraftChange: noop,
};

/**
 * Live region for the voice bar: listening state, interim transcript, or the
 * last speech error. This file is on the announcer-ownership allow list (the
 * feed's `role="log"` alike), so the composer bars receive this as a node.
 */
/** Status copy with no interim transcript to show: the phase word for the current wait. */
function voicePhaseText(speech: SpeechRecognitionControl): string {
  if (speech.isStopping) return 'Stopping…';
  if (speech.isStarting) return 'Starting…';
  return 'Listening…';
}

function VoiceStatus({ speech }: { speech: SpeechRecognitionControl }) {
  const { error, interimTranscript, isListening, isStopping } = speech;
  if (!isListening && !isStopping && interimTranscript === '' && error === null) return null;
  const text =
    error ??
    (interimTranscript === '' ? voicePhaseText(speech) : `Listening… “${interimTranscript}”`);
  return (
    <p role="status" aria-live="polite" className="pb-2 text-sm text-muted-foreground xl:text-xs">
      {isListening && error === null ? (
        <span
          aria-hidden="true"
          className="mr-1.5 inline-block h-2 w-2 animate-pulse rounded-full bg-primary align-middle"
        />
      ) : null}
      {text}
    </p>
  );
}

/** Live region note above the text field (unsupported browser / blocking speech error). */
function KeyboardNote({ text }: { text: string | null }) {
  if (text === null) return null;
  return (
    <p
      role="status"
      aria-live="polite"
      className="border-t border-border px-2 pt-2 text-sm text-muted-foreground xl:text-xs"
    >
      {text}
    </p>
  );
}

/**
 * Quick prompts are valid only for the state their reply described, so only the newest message
 * offers them, and none while a proposal waits for Confirm or Cancel.
 */
function isLatestOffer(chat: ChatTabProps, index: number): boolean {
  return index === chat.messages.length - 1 && chat.pendingMessageId === null;
}

function ChatFeed({ chat, voiceSupported }: { chat: ChatTabProps; voiceSupported: boolean }) {
  const feedRef = useRef<HTMLDivElement>(null);
  useScrollToBottom(feedRef, chat.messages.length);
  return (
    <div
      ref={feedRef}
      role="log"
      aria-label="StarBot conversation"
      data-testid="chat-feed"
      className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-2 xl:space-y-1.5"
    >
      {chat.messages.length === 0 ? (
        <p className="text-sm text-muted-foreground xl:text-xs">
          {voiceSupported
            ? 'StarBot online. Tap “Tap to Speak” and say a command — “help” lists what I understand.'
            : 'StarBot online. Type a command — “help” lists what I understand.'}{' '}
          {CONFIRMATION_POLICY_TEXT}
        </p>
      ) : null}
      {chat.messages.map((message, index) => (
        <ChatBubble
          key={message.id}
          message={message}
          pending={message.id === chat.pendingMessageId}
          onConfirm={chat.onConfirm}
          onCancel={chat.onCancel}
          onQuickPrompt={isLatestOffer(chat, index) ? chat.onSend : undefined}
        />
      ))}
    </div>
  );
}

/** Selectable transcript shown when the clipboard write failed, so the player can copy by hand. */
function CopyFallback({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  return (
    <div className="shrink-0 space-y-2 border-t border-border p-2 xl:px-3">
      <p className="text-sm text-muted-foreground xl:text-xs">
        Copying didn’t work automatically — select this transcript and copy it manually:
      </p>
      <InputControls.TextArea
        value={text}
        readOnly
        rows={5}
        ariaLabel="Chat transcript. Select all text to copy it."
      />
      <ActionButton size="sm" variant="outline" className="min-h-[44px]" onClick={onDismiss}>
        Done
      </ActionButton>
    </div>
  );
}

/**
 * ChatTab — the Ship StarBot: a scroll-isolated history of alternating bubbles and a
 * voice-first composer pinned to the bottom (see `ChatInputBar`). Presentational only:
 * the session (history, pending proposal, half-typed draft) lives in the shell and is
 * passed in, so the draft survives the drawer unmounting for chromeless play. Standalone
 * renders without a supplied draft keep a local one.
 */
export function ChatTab(props: Partial<ChatTabProps> = {}) {
  const chat: ChatTabProps = { ...EMPTY_CHAT, ...props };
  // Voice lives here (with the live regions) so a spoken final transcript enters
  // through the exact same `onSend` as typed input — confirmation gates included.
  const speech = useSpeechRecognition({ onFinalTranscript: chat.onSend });
  const keyboardNote = !speech.isSupported ? VOICE_UNAVAILABLE_NOTE : speech.error;
  return (
    <div data-testid="chat-tab" className="flex h-full min-h-0 flex-col overflow-hidden">
      <ChatFeed chat={chat} voiceSupported={speech.isSupported} />
      {chat.copyFallbackText !== null ? (
        <CopyFallback text={chat.copyFallbackText} onDismiss={chat.onDismissCopyFallback} />
      ) : null}
      <ChatInputBar
        speech={speech}
        voiceStatusNode={<VoiceStatus speech={speech} />}
        keyboardNoteNode={<KeyboardNote text={keyboardNote} />}
        onSend={chat.onSend}
        onCopyChatLog={chat.onCopyChatLog}
        copyDisabled={chat.messages.length === 0}
        pending={chat.pendingMessageId !== null}
        controlledDraft={props.draft}
        onDraftChange={props.onDraftChange}
        gameState={chat.state}
      />
    </div>
  );
}
