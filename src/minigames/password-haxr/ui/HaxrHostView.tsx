import type { MinigameViewProps } from '@/minigames/host/hostTypes';
import type { HaxrConfig, HaxrSimState } from '../types';
import { PasswordHaxrScreen } from './PasswordHaxrScreen';
import type { HaxrControls } from './usePasswordHaxrControls';

/** Password Haxr over the host's run. */
export function HaxrHostView({
  config,
  stage,
  state,
  controls,
  onStart,
}: MinigameViewProps<HaxrConfig, HaxrSimState, HaxrControls>) {
  return (
    <PasswordHaxrScreen
      config={config}
      state={state}
      stage={stage}
      onStart={onStart}
      onGuess={controls.onGuess}
    />
  );
}
