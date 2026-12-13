import { useCallback } from 'react';
import { MINIGAME } from '@/engine/constants';
import type { MinigameViewProps } from '@/minigames/host/hostTypes';
import { jammerLocks } from '../sim';
import type { JammerConfig, JammerSimState } from '../types';
import { waveToHz } from './jammerView';
import { SignalJammerScreen } from './SignalJammerScreen';
import type { JammerControls } from './useJammerControls';

/** The Signal Jammer screen over the host's run: the scope, the sliders and the clock. */
export function JammerHostView({
  config,
  state,
  controls,
  onStep,
}: MinigameViewProps<JammerConfig, JammerSimState, JammerControls>) {
  const onSimStep = useCallback(
    (listener: (step: number) => void) =>
      onStep((sim) => {
        listener(sim.step);
      }),
    [onStep]
  );
  return (
    <div className="flex flex-col items-center justify-start gap-4 p-4">
      <SignalJammerScreen
        wave={waveToHz(config.wave)}
        tuning={controls.tuning}
        locks={jammerLocks(config.wave, state, config.tolerancePercent)}
        remainingSeconds={(config.windowSteps - state.step) / MINIGAME.STEPS_PER_SECOND}
        durationSeconds={config.windowSteps / MINIGAME.STEPS_PER_SECOND}
        frequencyStepHz={config.frequencyStepTenths / 10}
        amplitudeStepPercent={config.amplitudeStepPercent}
        tolerancePercent={config.tolerancePercent}
        onTune={controls.onTune}
        onStep={onSimStep}
      />
    </div>
  );
}
