import type { KeyboardEvent, ReactNode, RefObject, SyntheticEvent } from 'react';
import { Copy, Mic, Send } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import { useFocusWhenSignalled } from '@/hooks/useFocusWhenSignalled';
import type { VoiceOutputToggle } from '@/lib/voiceOutputControl';
import { ChatSpeakerButton } from './ChatSpeakerButton';
import { QUIET_ON_DECK } from './chatQuiet';

interface KeyboardBarProps {
  formRef: RefObject<HTMLFormElement | null>;
  draft: string;
  onDraftChange: (draft: string) => void;
  pending: boolean;
  keyboardOpen: boolean;
  /** Incremented when the player (or a blocking speech error) opens this bar; focuses the input. */
  focusSignal: number;
  /** Status note node above the field, owned by `ChatTab` (the one file allowed live regions). */
  noteNode: ReactNode;
  /** Present only when voice is supported: switches back to the voice bar. */
  onOpenVoice?: () => void;
  copyDisabled: boolean;
  onCopyChatLog: () => void;
  voiceOutput?: VoiceOutputToggle;
  onSubmit: (event: SyntheticEvent) => void;
  onInputKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}

/**
 * Secondary text bar, shown only when the player taps "Type instead", when
 * the browser has no Web Speech support, or when a blocking speech error
 * (e.g. denied microphone permission) forces the fallback.
 *
 * Free-text input: Enter (or Send) submits the line and clears the field. The text is 16px
 * (`text-base`): iOS Safari auto-zooms any smaller focused input and can stay zoomed after the
 * keyboard closes. Commands are lowercase, so autocapitalize / autocorrect are off instead of
 * turning "help" into "Help".
 *
 * While the iOS keyboard is up the Send, Copy and Voice buttons are not rendered: iOS spends the
 * first tap while its keyboard is visible on focus/keyboard handling and never delivers
 * the click, so the blue Send appears dead and the draft stays in the field. The keyboard's
 * own Send key is the way to send then — Enter is handled explicitly on the input (not via
 * implicit form submission, which cannot be relied on once no submit button is shown), so
 * one press sends once and clears the draft.
 */
export function KeyboardBar({
  formRef,
  draft,
  onDraftChange,
  pending,
  keyboardOpen,
  focusSignal,
  noteNode,
  onOpenVoice,
  copyDisabled,
  onCopyChatLog,
  voiceOutput,
  onSubmit,
  onInputKeyDown,
}: KeyboardBarProps) {
  // Opening this bar on request (the Type toggle, or a blocking speech error) focuses
  // the field; being the initial mode on an unsupported browser does not pop the keyboard.
  useFocusWhenSignalled(formRef, focusSignal);
  // No Voice toggle (unsupported browser): every hint speaks about typing, never saying.
  const confirmPlaceholder = onOpenVoice ? 'Say "yes" to confirm…' : 'Type "yes" to confirm…';
  return (
    <div className="shrink-0">
      {noteNode}
      <form
        ref={formRef}
        onSubmit={onSubmit}
        className="flex items-center gap-2 border-t border-border p-2 xl:min-w-0 xl:flex-1 xl:gap-1.5 xl:px-2 xl:py-1.5"
      >
        <InputControls.SearchField
          value={draft}
          onChange={onDraftChange}
          type="text"
          clearable={false}
          ariaLabel="Message to StarBot"
          placeholder={pending ? confirmPlaceholder : 'Type a command… try "help"'}
          inputProps={{
            autoCapitalize: 'none',
            autoCorrect: 'off',
            autoComplete: 'off',
            spellCheck: false,
            enterKeyHint: 'send',
            onKeyDown: onInputKeyDown,
          }}
          className="flex-1"
          inputClassName="min-h-[44px] text-base xl:h-[30px] xl:min-h-0 xl:py-0 xl:text-[13px]"
        />
        {keyboardOpen ? null : (
          <>
            {onOpenVoice ? (
              <ActionButton
                type="button"
                variant="secondary"
                className="min-h-[44px] shrink-0"
                aria-label="Use voice instead"
                onClick={onOpenVoice}
              >
                <Mic className="mr-1.5 h-5 w-5 xl:h-4 xl:w-4" aria-hidden="true" />
                Voice
              </ActionButton>
            ) : null}
            <ActionButton
              variant="default"
              type="submit"
              iconOnly
              aria-label="Send message"
              className={QUIET_ON_DECK}
            >
              <Send className="h-5 w-5 xl:h-4 xl:w-4" aria-hidden="true" />
            </ActionButton>
            <ChatSpeakerButton voice={voiceOutput} />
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
