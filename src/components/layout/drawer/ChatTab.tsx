import { CONFIRMATION_POLICY_TEXT } from '@/lib/copilotConfirmationText';
import { noop } from '@/lib/noop';
import { copilotSuggestions, type CopilotSuggestion } from '@/lib/copilotSuggestions';
import { useRef, useState, type KeyboardEvent, type MouseEvent, type SyntheticEvent } from 'react';
import { Copy, Send } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import type { CopilotChatView } from '@/hooks/useCopilotSession';
import { useKeyboardOpen } from '@/hooks/useKeyboardOpen';
import { usePlaceholderSelection } from '@/hooks/usePlaceholderSelection';
import { useScrollToBottom } from '@/hooks/useScrollToBottom';
import { ChatBubble } from './ChatBubble';

export interface ChatTabProps extends CopilotChatView {
  /** `[View on Map]` chip: slide the Nav tab (star chart) open. */
  readonly onViewOnMap: () => void;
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
  draft: '',
  onDraftChange: noop,
  onViewOnMap: noop,
};

/**
 * Free-text input: Enter (or Send) submits the line and clears the field. The text is 16px
 * (`text-base`): iOS Safari auto-zooms any smaller focused input and can stay zoomed after the
 * keyboard closes.
 *
 * iOS draws its own accessory bar (previous/next field chevrons + Done ✓) above the keyboard
 * for every text field; web content cannot add to or remove it. Keeping this the only editable
 * field while the drawer is open leaves its chevrons disabled, and `enterKeyHint="send"` labels
 * the keyboard's return key for what it does. Commands are lowercase, so autocapitalize /
 * autocorrect are off instead of turning "help" into "Help".
 *
 * The suggestion strip is a single 44px row pinned between the feed and this bar. It shows
 * one-tap starters (`yes`/`no` while a proposal is pending) and, as the player types,
 * completions for the canonical command phrases. When nothing matches — a complete command,
 * or a free argument like a system name — it unmounts and the feed reclaims the row. It is
 * also unmounted while the keyboard is up: with a keyboard to type on, the row only costs the
 * feed height. Chips swallow `mousedown` so tapping one never blurs the input.
 *
 * While the iOS keyboard is up the Send and Copy buttons are not rendered: iOS spends the
 * first tap while its keyboard is visible on focus/keyboard handling and never delivers
 * the click, so the blue Send appears dead and the draft stays in the field. The keyboard's
 * own Send key is the way to send then — Enter is handled explicitly on the input (not via
 * implicit form submission, which cannot be relied on once no submit button is shown), so
 * one press sends once and clears the draft.
 */
function ChatInputBar({
  onSend,
  onCopyChatLog,
  copyDisabled,
  pending,
  controlledDraft,
  onDraftChange,
}: {
  onSend: (text: string) => void;
  onCopyChatLog: () => void;
  copyDisabled: boolean;
  pending: boolean;
  /** Shell-owned draft (from `useCopilotSession`); absent in standalone stories/tests, which keep a local one. */
  controlledDraft?: string;
  onDraftChange?: (draft: string) => void;
}) {
  const [localDraft, setLocalDraft] = useState('');
  const draft = controlledDraft ?? localDraft;
  const setDraft = (next: string): void => {
    if (onDraftChange) onDraftChange(next);
    else setLocalDraft(next);
  };
  const formRef = useRef<HTMLFormElement>(null);
  const keyboardOpen = useKeyboardOpen();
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
  const keepFocus = (event: MouseEvent) => event.preventDefault();
  const suggestions = keyboardOpen ? [] : copilotSuggestions(draft, { pending });
  return (
    <div className="shrink-0">
      {suggestions.length > 0 ? (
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
              onClick={() => applySuggestion(suggestion)}
            >
              {suggestion.text}
            </ActionButton>
          ))}
        </div>
      ) : null}
      <form
        ref={formRef}
        onSubmit={submit}
        className="flex items-center gap-2 border-t border-border p-2 xl:min-w-0 xl:flex-1 xl:gap-1.5 xl:px-2 xl:py-1.5"
      >
        <InputControls.SearchField
          value={draft}
          onChange={setDraft}
          type="text"
          clearable={false}
          ariaLabel="Message to StarBot"
          placeholder={pending ? 'Say "yes" to confirm…' : 'Type a command… try "help"'}
          inputProps={{
            autoCapitalize: 'none',
            autoCorrect: 'off',
            autoComplete: 'off',
            spellCheck: false,
            enterKeyHint: 'send',
            onKeyDown: handleInputKeyDown,
          }}
          className="flex-1"
          inputClassName="min-h-[44px] text-base xl:h-[30px] xl:min-h-0 xl:py-0 xl:text-[13px]"
        />
        {keyboardOpen ? null : (
          <>
            <ActionButton variant="default" type="submit" iconOnly aria-label="Send message">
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
          </>
        )}
      </form>
    </div>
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
          StarBot online. Type a command — “help” lists what I understand.{' '}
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
          onQuickPrompt={chat.onSend}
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
 * free-text bar pinned to the bottom. Presentational only: the session (history,
 * pending proposal, half-typed draft) lives in the shell and is passed in, so the
 * draft survives the drawer unmounting for chromeless play. Standalone renders
 * without a supplied draft keep a local one.
 */
export function ChatTab(props: Partial<ChatTabProps> = {}) {
  const chat: ChatTabProps = { ...EMPTY_CHAT, ...props };
  return (
    <div data-testid="chat-tab" className="flex h-full min-h-0 flex-col overflow-hidden">
      <ChatFeed chat={chat} />
      {chat.copyFallbackText !== null ? (
        <CopyFallback text={chat.copyFallbackText} onDismiss={chat.onDismissCopyFallback} />
      ) : null}
      <ChatInputBar
        onSend={chat.onSend}
        onCopyChatLog={chat.onCopyChatLog}
        copyDisabled={chat.messages.length === 0}
        pending={chat.pendingMessageId !== null}
        controlledDraft={props.draft}
        onDraftChange={props.onDraftChange}
      />
    </div>
  );
}
