import { useCallback, useState } from 'react';
import { SIGNAL_JAMMER } from '../constants';
import { tenthsOf, type TuningHz, type WaveHz } from './jammerView';

const FLAT_TUNING: TuningHz = {
  frequencyHz: SIGNAL_JAMMER.FREQUENCY_HZ.MIN,
  amplitudePercent: SIGNAL_JAMMER.AMPLITUDE_PERCENT.MIN,
  engaged: false,
};

export interface JammerControls {
  /** The slider positions the player chose, shown at once (the sim's locks come from the run). */
  readonly tuning: TuningHz;
  readonly onTune: (change: Partial<WaveHz>) => void;
}

/** The sliders: each move is shown now and logged as the carrier-wave guess for the next step. */
export function useJammerControls(input: (raw: readonly number[]) => void): JammerControls {
  const [tuning, setTuning] = useState<TuningHz>(FLAT_TUNING);
  const onTune = useCallback(
    (change: Partial<WaveHz>) => {
      const next = { ...tuning, ...change, engaged: true };
      setTuning(next);
      input([tenthsOf(next.frequencyHz), next.amplitudePercent]);
    },
    [tuning, input]
  );
  return { tuning, onTune };
}
