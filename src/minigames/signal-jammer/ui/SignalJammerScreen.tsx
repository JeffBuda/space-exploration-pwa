import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { ElementalSlider } from '@/components/elements/ElementalSlider';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { SignalOscilloscope, type StepSubscribe } from './SignalOscilloscope';
import { SIGNAL_JAMMER } from '../constants';
import type { JammerLocks } from '../types';
import type { TuningHz, WaveHz } from './jammerView';

export interface SignalJammerScreenProps {
  wave: WaveHz;
  tuning: TuningHz;
  locks: JammerLocks;
  remainingSeconds: number;
  /** Moves one or both jammer axes (the runner logs it as a minigame input). */
  onTune: (change: Partial<WaveHz>) => void;
  onStep: StepSubscribe;
  /** The run's tuned window and dial steps; the defaults are the untuned game. */
  durationSeconds?: number;
  frequencyStepHz?: number;
  amplitudeStepPercent?: number;
  tolerancePercent?: number;
}

const URGENT_SECONDS = 3;

function JammerHeader({
  remainingSeconds,
  tolerancePercent,
}: {
  remainingSeconds: number;
  tolerancePercent: number;
}) {
  const urgent = remainingSeconds <= URGENT_SECONDS;
  return (
    <div className="flex items-center justify-between gap-2">
      <div>
        <h2 className="text-base font-semibold text-foreground">Signal Jammer</h2>
        <p className="text-label text-muted-foreground">
          Match the red carrier&apos;s frequency and amplitude within ±{tolerancePercent}%.
        </p>
      </div>
      <StatusBadge tone={urgent ? 'danger' : 'caution'} aria-label="Time left">
        {remainingSeconds.toFixed(1)}s
      </StatusBadge>
    </div>
  );
}

function JammerReadout({
  wave,
  tuning,
  locks,
}: Pick<SignalJammerScreenProps, 'wave' | 'tuning' | 'locks'>) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap justify-between gap-2 font-mono text-label text-foreground">
        <span>
          <span aria-hidden="true" className="mr-1.5 inline-block h-2 w-2 rounded-full bg-danger" />
          Red: {wave.frequencyHz} Hz · {wave.amplitudePercent}% amplitude
        </span>
        <span>
          <span
            aria-hidden="true"
            className="mr-1.5 inline-block h-2 w-2 rounded-full bg-success"
          />
          Green:{' '}
          {tuning.engaged
            ? `${tuning.frequencyHz} Hz · ${tuning.amplitudePercent}% amplitude`
            : 'flat'}
        </span>
      </div>
      <div className="flex gap-2">
        <StatusBadge tone={locks.frequency ? 'success' : 'neutral'}>
          Frequency {locks.frequency ? 'locked' : 'unmatched'}
        </StatusBadge>
        <StatusBadge tone={locks.amplitude ? 'success' : 'neutral'}>
          Amplitude {locks.amplitude ? 'locked' : 'unmatched'}
        </StatusBadge>
      </div>
    </div>
  );
}

function JammerControls({
  tuning,
  onTune,
  frequencyStepHz,
  amplitudeStepPercent,
}: Pick<
  SignalJammerScreenProps,
  'tuning' | 'onTune' | 'frequencyStepHz' | 'amplitudeStepPercent'
>) {
  const { FREQUENCY_HZ: freq, AMPLITUDE_PERCENT: amp } = SIGNAL_JAMMER;
  return (
    <>
      <ElementalSlider
        label="Jammer frequency"
        tone="success"
        unit="Hz"
        stepButtons
        value={tuning.frequencyHz}
        min={freq.MIN}
        max={freq.MAX}
        step={frequencyStepHz ?? freq.STEP}
        onChange={(frequencyHz) => {
          onTune({ frequencyHz });
        }}
      />
      <ElementalSlider
        label="Jammer amplitude"
        tone="success"
        unit="%"
        stepButtons
        value={tuning.amplitudePercent}
        min={amp.MIN}
        max={amp.MAX}
        step={amplitudeStepPercent ?? amp.STEP}
        onChange={(amplitudePercent) => {
          onTune({ amplitudePercent });
        }}
      />
    </>
  );
}

/**
 * SignalJammerScreen — the pirate-encounter mini-game body. It renders the run's state
 * (carrier, jammer, locks, time left) and reports slider moves; the reducer replays the
 * submitted input log and decides whether the signal was jammed.
 */
export function SignalJammerScreen(props: SignalJammerScreenProps) {
  const { wave, tuning, locks, remainingSeconds, onTune, onStep } = props;
  const durationSeconds = props.durationSeconds ?? SIGNAL_JAMMER.DURATION_SECONDS.DEFAULT;
  const percentLeft = (remainingSeconds / durationSeconds) * 100;
  return (
    <section aria-label="Signal Jammer" className="w-full max-w-[360px] space-y-3">
      <JammerHeader
        remainingSeconds={remainingSeconds}
        tolerancePercent={props.tolerancePercent ?? SIGNAL_JAMMER.TOLERANCE_PERCENT}
      />
      <ProgressMeter value={percentLeft} ariaLabel="Jamming window" />
      <SignalOscilloscope wave={wave} tuning={tuning} onStep={onStep} />
      <JammerReadout wave={wave} tuning={tuning} locks={locks} />
      <JammerControls
        tuning={tuning}
        onTune={onTune}
        frequencyStepHz={props.frequencyStepHz}
        amplitudeStepPercent={props.amplitudeStepPercent}
      />
    </section>
  );
}
