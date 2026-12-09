import { useCallback, useMemo, useState } from 'react';
import type { GameDispatch } from '@/engine/gameStateMachine.types';
import { landerConfigFor } from '../def';
import { LANDER_SIM, landerAltitudeMeters } from '../sim';
import type { MinigameLog, RunSetup } from '@/engine/minigames/minigame.types';
import { MiningProbeLanderScreen, type LanderStage } from './MiningProbeLanderScreen';
import { useLanderControls } from './useLanderControls';
import { useMinigameRunner } from '@/hooks/useMinigameRunner';
import { browserFrameSource, type FrameSource } from '@/lib/frameSource';
import { toTelemetry } from './landerView';
import { noop } from '@/lib/noop';

const WAITING_FRAMES: FrameSource = { subscribe: () => noop };

export interface LanderContainerProps {
  /** Seeds the course; a new key (a new attempt) remounts the run. */
  runKey: string;
  bodyName: string;
  safety: 'Safe' | 'Unsafe';
  dispatch: GameDispatch;
  /** The run's fixed parameters and course; absent means the defaults. */
  setup?: RunSetup;
  /** Frame clock for the flight; tests pass a fake one. */
  frames?: FrameSource;
}

/**
 * LanderContainer — flies the probe locally at a fixed step once the player launches it,
 * logs the thruster changes, and submits the log when the player continues from the outcome.
 * The reducer replays the log and decides; nothing here affects the game.
 */
export function LanderContainer({
  runKey,
  bodyName,
  safety,
  dispatch,
  setup,
  frames = browserFrameSource,
}: LanderContainerProps) {
  const config = useMemo(
    () => landerConfigFor(runKey, setup?.params, setup?.course),
    [runKey, setup]
  );
  const [launched, setLaunched] = useState(false);
  const [finished, setFinished] = useState<MinigameLog | null>(null);
  const runner = useMinigameRunner({
    sim: LANDER_SIM,
    config,
    onFinish: setFinished,
    frames: launched ? frames : WAITING_FRAMES,
  });
  const stage: LanderStage = !launched ? 'ready' : finished ? 'ended' : 'flying';
  const controls = useLanderControls(runner.input, stage === 'flying');
  const onLaunch = useCallback(() => {
    setLaunched(true);
  }, []);
  const onContinue = useCallback(() => {
    if (finished) dispatch({ type: 'MINIGAME_SUBMIT', payload: { log: finished } });
  }, [dispatch, finished]);
  return (
    <MiningProbeLanderScreen
      bodyName={bodyName}
      safety={safety}
      config={config}
      stage={stage}
      state={runner.state}
      telemetry={toTelemetry(runner.state, landerAltitudeMeters(config, runner.state))}
      thrust={controls.thrust}
      onStep={runner.onStep}
      onLaunch={onLaunch}
      onHold={controls.hold}
      onContinue={onContinue}
    />
  );
}
