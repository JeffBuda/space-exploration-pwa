import type { ParamSpec } from '@/engine/minigames/params';
import { SIGNAL_JAMMER } from './constants';

export const SIGNAL_JAMMER_PARAMS: readonly ParamSpec[] = [
  {
    id: 'tolerancePercent',
    label: 'Lock tolerance',
    unit: '%',
    min: 1,
    max: 50,
    default: SIGNAL_JAMMER.TOLERANCE_PERCENT,
    effect: 'A higher value makes each axis easier to lock onto the carrier.',
  },
  {
    id: 'durationSeconds',
    label: 'Jamming window',
    unit: 's',
    min: SIGNAL_JAMMER.DURATION_SECONDS.MIN,
    max: SIGNAL_JAMMER.DURATION_SECONDS.MAX,
    default: SIGNAL_JAMMER.DURATION_SECONDS.DEFAULT,
    effect: 'A higher value gives more time to match the carrier before the pirates close in.',
  },
  {
    id: 'frequencyStepTenths',
    label: 'Frequency step',
    unit: 'tenths of Hz',
    min: 1,
    max: 5,
    default: Math.round(SIGNAL_JAMMER.FREQUENCY_HZ.STEP * 10),
    effect: 'A higher value makes the frequency dial coarser, so fine matching is harder.',
  },
  {
    id: 'amplitudeStepPercent',
    label: 'Amplitude step',
    unit: '%',
    min: 1,
    max: 10,
    default: SIGNAL_JAMMER.AMPLITUDE_PERCENT.STEP,
    effect: 'A higher value makes the amplitude dial coarser, so fine matching is harder.',
  },
  {
    id: 'frequencyTargetMaxTenths',
    label: 'Carrier frequency ceiling',
    unit: 'tenths of Hz',
    min: 40,
    max: 70,
    default: Math.round(SIGNAL_JAMMER.FREQUENCY_HZ.TARGET_MAX * 10),
    effect: 'A higher value lets the carrier hide at a higher frequency, nearer the dial end.',
  },
  {
    id: 'amplitudeTargetMaxPercent',
    label: 'Carrier amplitude ceiling',
    unit: '%',
    min: 60,
    max: 100,
    default: SIGNAL_JAMMER.AMPLITUDE_PERCENT.TARGET_MAX,
    effect: 'A higher value lets the carrier hide at a taller amplitude, nearer the dial end.',
  },
];
