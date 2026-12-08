import { useAnimationClock } from '@/hooks/useAnimationClock';
import { wavePath, type WaveShape } from '@/lib/waveform';
import type { EnemyWaveSpec, JammerTuning } from '@/engine/signalJammer.types';

export interface SignalOscilloscopeProps {
  wave: EnemyWaveSpec;
  tuning: JammerTuning;
}

const WIDTH = 360;
const HEIGHT = 140;
const CARRIER_AMPLITUDE = 0.8;

const shapeOf = (spec: EnemyWaveSpec, amplitude: number): WaveShape => ({
  cycles: spec.frequencyHz,
  periodMs: spec.periodMs,
  amplitude,
});

function describeScope(wave: EnemyWaveSpec, tuning: JammerTuning): string {
  const green = tuning.engaged
    ? `green jammer ${tuning.frequencyHz} Hz, ${tuning.periodMs} ms`
    : 'green jammer flat';
  return `Oscilloscope: red carrier ${wave.frequencyHz} Hz, ${wave.periodMs} ms; ${green}`;
}

/**
 * SignalOscilloscope — the red pirate carrier over the green jammer trace, which stays a
 * flat line until the player first moves a slider. Both wobble gently so the scope feels live.
 */
export function SignalOscilloscope({ wave, tuning }: SignalOscilloscopeProps) {
  const timeMs = useAnimationClock();
  const jammerAmplitude = tuning.engaged ? CARRIER_AMPLITUDE : 0;
  return (
    <svg
      role="img"
      aria-label={describeScope(wave, tuning)}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      className="block h-[140px] w-full rounded-lg border border-border bg-card"
    >
      <line
        x1={0}
        x2={WIDTH}
        y1={HEIGHT / 2}
        y2={HEIGHT / 2}
        className="stroke-border"
        strokeDasharray="4 4"
      />
      <path
        data-testid="scope-carrier"
        d={wavePath(shapeOf(wave, CARRIER_AMPLITUDE), timeMs, WIDTH, HEIGHT)}
        className="stroke-danger"
        fill="none"
        strokeWidth={2.5}
        vectorEffect="non-scaling-stroke"
      />
      <path
        data-testid="scope-jammer"
        d={wavePath(shapeOf(tuning, jammerAmplitude), timeMs, WIDTH, HEIGHT)}
        className="stroke-success"
        fill="none"
        strokeWidth={2.5}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
