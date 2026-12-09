import { useCallback, useMemo, useState } from 'react';
import { MINIGAME } from '@/engine/constants';
import { SIGNAL_JAMMER } from '../constants';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import type { MinigameLog, RunSetup } from '@/engine/minigames/minigame.types';
import { jammerConfigFor } from '../def';
import { JAMMER_MAX_STEPS, SIGNAL_JAMMER_SIM, jammerLocks } from '../sim';
import type { JammerConfig, JammerSimState } from '../types';
import { PirateScreen } from './PirateScreen';
import { useMinigameRunner } from '@/hooks/useMinigameRunner';
import type { FrameSource } from '@/lib/frameSource';
import { tenthsOf, waveToHz, type TuningHz, type WaveHz } from './jammerView';

const FLAT_TUNING: TuningHz = {
  frequencyHz: SIGNAL_JAMMER.FREQUENCY_HZ.MIN,
  periodMs: SIGNAL_JAMMER.PERIOD_MS.MIN,
  engaged: false,
};

export interface PirateEncounterContainerProps {
  /** Seeds the carrier wave; a new key (a new attempt) remounts the run. */
  runKey: string;
  /** What losing costs, shown before the player starts tuning. */
  stakes: string;
  dispatch: GameDispatch;
  /** The run's fixed parameters; absent means the defaults. */
  setup?: RunSetup;
  /** Frame clock for the run; tests pass a fake one. */
  frames?: FrameSource;
}

function useJammerRun(config: JammerConfig, dispatch: GameDispatch, frames?: FrameSource) {
  const onFinish = useCallback(
    (log: MinigameLog) => {
      dispatch({ type: 'MINIGAME_SUBMIT', payload: { log } });
    },
    [dispatch]
  );
  return useMinigameRunner({ sim: SIGNAL_JAMMER_SIM, config, onFinish, frames });
}

/**
 * PirateEncounterContainer — plays the Signal Jammer locally at a fixed step and submits its
 * input log when the sim finishes. The slider shows the player's chosen tuning at once; the
 * sim's locks and clock come from the run. The reducer replays the log and decides.
 */
export function PirateEncounterContainer({
  runKey,
  stakes,
  dispatch,
  setup,
  frames,
}: PirateEncounterContainerProps) {
  const config = useMemo(() => jammerConfigFor(runKey, setup?.params), [runKey, setup]);
  const runner = useJammerRun(config, dispatch, frames);
  const [tuning, setTuning] = useState<TuningHz>(FLAT_TUNING);
  const { input, onStep: onSimStep } = runner;
  const onTune = useCallback(
    (change: Partial<WaveHz>) => {
      const next = { ...tuning, ...change, engaged: true };
      setTuning(next);
      input([tenthsOf(next.frequencyHz), next.periodMs]);
    },
    [tuning, input]
  );
  const onStep = useCallback(
    (listener: (step: number) => void) =>
      onSimStep((state: JammerSimState) => {
        listener(state.step);
      }),
    [onSimStep]
  );
  const sim = runner.state;
  return (
    <PirateScreen
      stakes={stakes}
      wave={waveToHz(config.wave)}
      tuning={tuning}
      locks={jammerLocks(config.wave, sim, config.tolerancePercent)}
      remainingSeconds={(JAMMER_MAX_STEPS - sim.step) / MINIGAME.STEPS_PER_SECOND}
      onTune={onTune}
      onStep={onStep}
    />
  );
}
