import type { MinigameViewProps } from '@/minigames/host/hostTypes';
import { landerAltitudeMeters } from '../sim';
import type { LanderConfig, LanderSimState } from '../types';
import { MiningProbeLanderScreen } from './MiningProbeLanderScreen';
import { toTelemetry } from './landerView';
import type { LanderControls } from './useLanderControls';

/** The Mining Probe Lander screen over the host's run. */
export function LanderHostView({
  config,
  stage,
  state,
  controls,
  onStep,
  onStart,
  bodyName,
  safety,
}: MinigameViewProps<LanderConfig, LanderSimState, LanderControls>) {
  return (
    <MiningProbeLanderScreen
      bodyName={bodyName}
      safety={safety}
      config={config}
      stage={stage}
      state={state}
      telemetry={toTelemetry(state, landerAltitudeMeters(config, state))}
      thrust={controls.thrust}
      onStep={onStep}
      onLaunch={onStart}
      onHold={controls.hold}
    />
  );
}
