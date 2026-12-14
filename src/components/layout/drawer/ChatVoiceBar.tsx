import type { ReactNode } from 'react';
import { Copy, Keyboard, Mic } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import type { SpeechRecognitionControl } from '@/hooks/useSpeechRecognition';

/**
 * Primary voice bar: the large push-to-talk button is the main way to talk to
 * StarBot, so using it never focuses a text field and never pops the mobile
 * soft keyboard. "Type instead" is the de-emphasized fallback beside it.
 */
export function VoiceBar({
  speech,
  statusNode,
  keyboardOpen,
  copyDisabled,
  onCopyChatLog,
  onOpenKeyboard,
}: {
  speech: SpeechRecognitionControl;
  /** Live-region status node owned by `ChatTab` (the one file allowed to create them). */
  statusNode: ReactNode;
  keyboardOpen: boolean;
  copyDisabled: boolean;
  onCopyChatLog: () => void;
  onOpenKeyboard: () => void;
}) {
  const { isListening, toggleListening } = speech;
  return (
    <div className="shrink-0 border-t border-border p-2 xl:px-2 xl:py-1.5">
      {statusNode}
      <div className="flex items-center gap-2 xl:gap-1.5">
        <ActionButton
          variant="default"
          className="min-h-[48px] flex-1 xl:min-h-[44px]"
          aria-label={isListening ? 'Stop listening' : 'Tap to speak to StarBot'}
          aria-pressed={isListening}
          onClick={toggleListening}
        >
          <Mic
            className={`mr-2 h-5 w-5 xl:h-4 xl:w-4 ${isListening ? 'animate-pulse' : ''}`}
            aria-hidden="true"
          />
          {isListening ? 'Listening… Tap to Stop' : 'Tap to Speak'}
        </ActionButton>
        <ActionButton
          variant="secondary"
          className="min-h-[44px] shrink-0"
          aria-label="Type instead"
          onClick={onOpenKeyboard}
        >
          <Keyboard className="mr-1.5 h-5 w-5 xl:h-4 xl:w-4" aria-hidden="true" />
          Type
        </ActionButton>
        {keyboardOpen ? null : (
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
        )}
      </div>
    </div>
  );
}
