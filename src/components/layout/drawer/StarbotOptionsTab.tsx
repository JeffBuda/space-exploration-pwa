import { ActionButton } from '@/components/elements/ActionButton';
import { ElementalSlider } from '@/components/elements/ElementalSlider';
import { InputControls } from '@/components/elements/InputControlsNamespace';
import { SPEECH_PITCH_RANGE, SPEECH_RATE_RANGE } from '@/lib/speechOutputPrefs';
import { voiceLabel } from '@/lib/speechVoices';
import type { VoiceOutputControl } from '@/lib/voiceOutputControl';
import { SettingsGroup } from './SettingsGroup';

/** The `<select>` value that stands for "let the device pick its best voice". */
const AUTOMATIC = '';

function VoiceReplies({ voice }: { voice: VoiceOutputControl }) {
  return (
    <SettingsGroup label="Voice replies">
      <InputControls.ToggleSwitch
        checked={voice.enabled}
        onChange={voice.onEnabledChange}
        label="Speak StarBot replies"
        switchClassName="min-h-[44px]"
        ariaChecked={voice.enabled}
      />
      <p className="text-label text-muted-foreground">
        StarBot reads each reply aloud. The speaker button beside the microphone in the StarBot chat
        does the same.
      </p>
    </SettingsGroup>
  );
}

function voiceOptions(voice: VoiceOutputControl): { value: string; label: string }[] {
  const automatic = voice.automaticVoice
    ? `Automatic (${voice.automaticVoice.name})`
    : 'Automatic (device default)';
  return [
    { value: AUTOMATIC, label: automatic },
    ...voice.voices.map((candidate) => ({
      value: candidate.voiceURI,
      label: voiceLabel(candidate),
    })),
  ];
}

/** The chosen voice, or Automatic when none is chosen or the chosen one is no longer installed. */
function selectedVoiceValue(voice: VoiceOutputControl): string {
  const { voiceUri } = voice.prefs;
  return voice.voices.some((candidate) => candidate.voiceURI === voiceUri)
    ? (voiceUri ?? AUTOMATIC)
    : AUTOMATIC;
}

function VoiceSound({ voice }: { voice: VoiceOutputControl }) {
  return (
    <SettingsGroup label="Voice">
      <InputControls.SelectField
        ariaLabel="StarBot voice"
        value={selectedVoiceValue(voice)}
        options={voiceOptions(voice)}
        onChange={(value) => {
          voice.onVoiceChange(value === AUTOMATIC ? null : value);
        }}
      />
      <ElementalSlider
        label="Rate"
        value={voice.prefs.rate}
        {...SPEECH_RATE_RANGE}
        unit="×"
        stepButtons
        onChange={voice.onRateChange}
      />
      <ElementalSlider
        label="Pitch"
        value={voice.prefs.pitch}
        {...SPEECH_PITCH_RANGE}
        stepButtons
        onChange={voice.onPitchChange}
      />
      <ActionButton variant="outline" className="w-full lg:w-auto" onClick={voice.onTest}>
        Test voice
      </ActionButton>
      <p className="text-label text-muted-foreground">
        The voices come from this device, so the list differs between phones and computers.
      </p>
    </SettingsGroup>
  );
}

function SpeechUnavailable() {
  return (
    <SettingsGroup label="Voice replies">
      <p data-ux-critical className="text-label text-muted-foreground">
        This browser cannot speak aloud, so StarBot replies stay in writing.
      </p>
    </SettingsGroup>
  );
}

/**
 * Game ▸ StarBot Options: whether StarBot reads its replies aloud, and which voice, how fast and
 * how high. The choices belong to the device and outlast a new run. Presentational only: the
 * shell owns the speech (see `useVoiceOutput`) and hands it in.
 */
export function StarbotOptionsTab({ voice }: { voice?: VoiceOutputControl }) {
  return (
    <div className="space-y-4 p-2">
      {voice?.supported ? (
        <>
          <VoiceReplies voice={voice} />
          <VoiceSound voice={voice} />
        </>
      ) : (
        <SpeechUnavailable />
      )}
    </div>
  );
}
