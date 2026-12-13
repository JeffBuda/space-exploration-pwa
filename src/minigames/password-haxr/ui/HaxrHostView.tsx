import type { MinigameViewProps } from '@/minigames/host/hostTypes';
import type { HaxrConfig, HaxrSimState } from '../types';
import { PasswordHaxrScreen } from './PasswordHaxrScreen';
import type { HaxrControls } from './usePasswordHaxrControls';

/** Password Haxr over the host's run, in play. */
export function HaxrHostView({
  config,
  stage,
  state,
  controls,
}: MinigameViewProps<HaxrConfig, HaxrSimState, HaxrControls>) {
  return (
    <PasswordHaxrScreen config={config} state={state} stage={stage} onGuess={controls.onGuess} />
  );
}
