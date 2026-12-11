import { CONFIRMATION_POLICY_TEXT } from '@/lib/copilotConfirmationText';
import { noop } from '@/lib/noop';
import { useRef, useState, type SyntheticEvent } from 'react';
import { Copy, Send } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import type { CopilotChatView } from '@/hooks/useCopilotSession';
import { useScrollToBottom } from '@/hooks/useScrollToBottom';
import { useViewportResetOnKeyboardDismiss } from '@/hooks/useViewportResetOnKeyboardDismiss';
import { ChatBubble } from './ChatBubble';

/** Chips that send a command straight to the StarBot (it still asks to confirm). */
const DEFAULT_QUICK_COMMANDS: readonly string[] = ['status', 'where', 'cargo', 'help'];

export interface ChatTabProps extends CopilotChatView {
  /** `[View on Map]` chip: slide the Nav tab (star chart) open. */
  readonly onViewOnMap: () => void;
  readonly quickCommands?: readonly string[];
}

const EMPTY_CHAT: ChatTabProps = {
  messages: [],
  pendingMessageId: null,
  onSend: noop,
  onConfirm: noop,
  onCancel: noop,
  onCopyChatLog: noop,
  copyFallbackText: null,
  onDismissCopyFallback: noop,
  onViewOnMap: noop,
};

function QuickCommands({
  commands,
  onSend,
}: {
  commands: readonly string[];
  onSend: (text: string) => void;
}) {
  return (
    <div
      aria-label="Quick commands"
      className="flex shrink-0 flex-wrap gap-2 px-2 py-2 xl:flex-nowrap xl:gap-1 xl:py-0 xl:pr-0"
    >
      {commands.map((command) => (
        <ActionButton
          key={command}
          size="sm"
          variant="outline"
          className="min-h-[44px] shrink-0"
          onClick={() => onSend(command)}
        >
          {command}
        </ActionButton>
      ))}
    </div>
  );
}

/**
 * Free-text input: Enter (or Send) submits the line and clears the field. The text is 16px
 * (`text-base`): iOS Safari auto-zooms any smaller focused input and can stay zoomed after the
 * keyboard closes. Blur / keyboard dismissal resets any stray scroll offset.
 */
function ChatInputBar({
  onSend,
  onCopyChatLog,
  copyDisabled,
}: {
  onSend: (text: string) => void;
  onCopyChatLog: () => void;
  copyDisabled: boolean;
}) {
  const [draft, setDraft] = useState('');
  const formRef = useRef<HTMLFormElement>(null);
  const scheduleViewportReset = useViewportResetOnKeyboardDismiss(formRef);
  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    if (draft.trim() === '') return;
    onSend(draft);
    setDraft('');
  };
  return (
    <form
      ref={formRef}
      onSubmit={submit}
      className="flex shrink-0 items-center gap-2 border-t border-border p-2 xl:min-w-0 xl:flex-1 xl:gap-1.5 xl:border-t-0 xl:px-2 xl:py-1.5"
    >
      <InputControls.SearchField
        value={draft}
        onChange={setDraft}
        type="text"
        clearable={false}
        ariaLabel="Message to StarBot"
        placeholder="Type a command…"
        className="flex-1"
        inputClassName="min-h-[44px] text-base xl:h-[30px] xl:min-h-0 xl:py-0 xl:text-[13px]"
        onBlur={scheduleViewportReset}
      />
      <ActionButton type="submit" iconOnly aria-label="Send message">
        <Send className="h-5 w-5 xl:h-4 xl:w-4" aria-hidden="true" />
      </ActionButton>
      <ActionButton
        type="button"
        variant="outline"
        iconOnly
        aria-label="Copy chat log"
        disabled={copyDisabled}
        onClick={onCopyChatLog}
      >
        <Copy className="h-5 w-5 xl:h-4 xl:w-4" aria-hidden="true" />
      </ActionButton>
    </form>
  );
}

function ChatFeed({ chat }: { chat: ChatTabProps }) {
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
          StarBot online. Type a command, or tap “help” to see what I understand.{' '}
          {CONFIRMATION_POLICY_TEXT}
        </p>
      ) : null}
      {chat.messages.map((message) => (
        <ChatBubble
          key={message.id}
          message={message}
          pending={message.id === chat.pendingMessageId}
          onConfirm={chat.onConfirm}
          onCancel={chat.onCancel}
          onViewOnMap={chat.onViewOnMap}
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
 * ChatTab — the Ship StarBot: a scroll-isolated history of alternating bubbles, quick
 * command chips and a free-text bar pinned to the bottom. Presentational only: the
 * session (history, pending proposal) lives in the shell and is passed in.
 */
export function ChatTab(props: Partial<ChatTabProps> = {}) {
  const chat: ChatTabProps = { ...EMPTY_CHAT, ...props };
  return (
    <div data-testid="chat-tab" className="flex h-full min-h-0 flex-col overflow-hidden">
      <ChatFeed chat={chat} />
      {chat.copyFallbackText !== null ? (
        <CopyFallback text={chat.copyFallbackText} onDismiss={chat.onDismissCopyFallback} />
      ) : null}
      <div className="flex shrink-0 flex-col xl:flex-row xl:items-center xl:border-t xl:border-border">
        <QuickCommands
          commands={chat.quickCommands ?? DEFAULT_QUICK_COMMANDS}
          onSend={chat.onSend}
        />
        <ChatInputBar
          onSend={chat.onSend}
          onCopyChatLog={chat.onCopyChatLog}
          copyDisabled={chat.messages.length === 0}
        />
      </div>
    </div>
  );
}
