import type { ReactNode } from 'react';
import { Copy, Keyboard, Mic } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import { appendVoiceDebugLog, quoteVoiceTranscript } from '@/lib/voiceDebugLog';
import type { SpeechRecognitionControl } from '@/hooks/useSpeechRecognition';
import { cn } from '@/lib/utils';
import type { VoiceOutputToggle } from '@/lib/voiceOutputControl';
import { ChatSpeakerButton } from './ChatSpeakerButton';
import { QUIET_ON_DECK } from './chatQuiet';
import { micButtonLabel } from './chatVoiceStatus';
import { VoiceDownloadConsent, VoiceDownloadProgress } from './ChatVoiceOnDevice';

/** Every mic tap (pointerdown fires before click) with the hook state it landed in. */
function logMicTap(speech: SpeechRecognitionControl, eventName: string): void {
  try {
    appendVoiceDebugLog(
      `ui mic-tap ${eventName} isSupported=${String(speech.isSupported)} isListening=${String(speech.isListening)} phase=${speech.speechState} interimLen=${String(speech.interimTranscript.length)} interim=${quoteVoiceTranscript(speech.interimTranscript)} errorCode=${speech.errorCode ?? 'null'} action=toggleListening syncOnGesture=true guard=${speech.isSupported ? 'none' : 'unsupported'}`
    );
  } catch {
    // Diagnostic only; losing a line beats losing the tap.
  }
}

function MicButton({ speech }: { speech: SpeechRecognitionControl }) {
  const active = speech.isListening || speech.isStopping;
  return (
    <ActionButton
      variant="default"
      className={cn('min-h-[48px] flex-1 xl:min-h-[44px]', !active && QUIET_ON_DECK)}
      aria-label={active ? 'Stop listening' : 'Tap to speak to StarBot'}
      aria-pressed={active}
      disabled={speech.onDevice?.stage === 'downloading'}
      onPointerDown={() => logMicTap(speech, 'pointerdown')}
      onClick={() => {
        logMicTap(speech, 'click');
        speech.toggleListening();
      }}
    >
      <Mic
        className={`mr-2 h-5 w-5 xl:h-4 xl:w-4 ${active ? 'animate-pulse' : ''}`}
        aria-hidden="true"
      />
      {micButtonLabel(speech)}
    </ActionButton>
  );
}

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
  voiceOutput,
}: {
  speech: SpeechRecognitionControl;
  /** Live-region status node owned by `ChatTab` (the one file allowed to create them). */
  statusNode: ReactNode;
  keyboardOpen: boolean;
  copyDisabled: boolean;
  onCopyChatLog: () => void;
  onOpenKeyboard: () => void;
  voiceOutput?: VoiceOutputToggle;
}) {
  const { onDevice } = speech;
  const asking = onDevice?.stage === 'consent';
  return (
    <div className="shrink-0 border-t border-border p-2 xl:px-2 xl:py-1.5">
      {statusNode}
      {onDevice?.stage === 'downloading' ? (
        <VoiceDownloadProgress progress={onDevice.progress ?? 0} />
      ) : null}
      <div className="flex items-center gap-2 xl:gap-1.5">
        {asking ? <VoiceDownloadConsent onDevice={onDevice} /> : <MicButton speech={speech} />}
        {asking ? null : (
          <>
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
              <>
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
          </>
        )}
      </div>
    </div>
  );
}
