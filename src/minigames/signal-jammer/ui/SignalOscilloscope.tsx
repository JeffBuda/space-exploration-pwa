import { SCOPE_HEIGHT, SCOPE_WIDTH, useScopePainter, type StepSubscribe } from './useScopePainter';
import type { TuningHz, WaveHz } from './jammerView';

export type { StepSubscribe };

export interface SignalOscilloscopeProps {
  wave: WaveHz;
  tuning: TuningHz;
  onStep: StepSubscribe;
}

function describeScope(wave: WaveHz, tuning: TuningHz): string {
  const green = tuning.engaged
    ? `green jammer ${tuning.frequencyHz} Hz, ${tuning.amplitudePercent}% amplitude`
    : 'green jammer flat';
  return `Oscilloscope: red carrier ${wave.frequencyHz} Hz, ${wave.amplitudePercent}% amplitude; ${green}`;
}

/**
 * SignalOscilloscope — the red pirate carrier over the green jammer trace, which stays a
 * flat line until the player first moves a slider. Both scroll with the sim's step count.
 */
export function SignalOscilloscope(props: SignalOscilloscopeProps) {
  const { carrier, jammer } = useScopePainter(props);
  return (
    <svg
      role="img"
      aria-label={describeScope(props.wave, props.tuning)}
      viewBox={`0 0 ${SCOPE_WIDTH} ${SCOPE_HEIGHT}`}
      preserveAspectRatio="none"
      className="block h-[140px] w-full rounded-lg border border-border bg-card"
    >
      <line
        x1={0}
        x2={SCOPE_WIDTH}
        y1={SCOPE_HEIGHT / 2}
        y2={SCOPE_HEIGHT / 2}
        className="stroke-border"
        strokeDasharray="4 4"
      />
      <path
        ref={carrier}
        data-testid="scope-carrier"
        className="stroke-danger"
        fill="none"
        strokeWidth={2.5}
        vectorEffect="non-scaling-stroke"
      />
      <path
        ref={jammer}
        data-testid="scope-jammer"
        className="stroke-success"
        fill="none"
        strokeWidth={2.5}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
