import { Square, Volume2, VolumeX } from 'lucide-react';
import { ActionButton } from '@/components/elements/ActionButton';
import type { VoiceOutputToggle } from '@/lib/voiceOutputControl';

/**
 * The composer's switch for spoken replies: pressed while StarBot reads its replies aloud. A Stop
 * button joins it while a reply is being spoken, so a long answer can be cut short without
 * turning voice replies off. Not rendered where the browser cannot speak.
 */
export function ChatSpeakerButton({ voice }: { voice: VoiceOutputToggle | undefined }) {
  if (!voice?.supported) return null;
  const Icon = voice.enabled ? Volume2 : VolumeX;
  return (
    <>
      <ActionButton
        type="button"
        variant={voice.enabled ? 'default' : 'outline'}
        iconOnly
        aria-label="Speak StarBot replies"
        aria-pressed={voice.enabled}
        onClick={() => {
          voice.onEnabledChange(!voice.enabled);
        }}
      >
        <Icon className="h-5 w-5 xl:h-4 xl:w-4" aria-hidden="true" />
      </ActionButton>
      {voice.speaking ? (
        <ActionButton
          type="button"
          variant="secondary"
          iconOnly
          aria-label="Stop speaking"
          onClick={voice.onStop}
        >
          <Square className="h-5 w-5 xl:h-4 xl:w-4" aria-hidden="true" />
        </ActionButton>
      ) : null}
    </>
  );
}
