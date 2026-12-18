import { ActionButton } from '@/components/elements/ActionButton';
import type { MinigameViewProps } from '@/minigames/host/hostTypes';
import type { CargoSnagConfig, CargoSnagSimState } from '../types';
import { CargoSnagBayGrid } from './CargoSnagBayGrid';
import { CargoSnagStatus } from './CargoSnagStatus';
import type { CargoSnagControls } from './useCargoSnagControls';

/** Cargo Snag over the host's run: the status line, the bay board and the reset. */
export function CargoSnagHostView({
  config,
  state,
  controls,
}: MinigameViewProps<CargoSnagConfig, CargoSnagSimState, CargoSnagControls>) {
  const playing = state.mode === 'PLAYING';
  return (
    <div className="flex flex-col gap-4 p-4">
      <CargoSnagStatus config={config} state={state} />
      <CargoSnagBayGrid config={config} state={state} onFlip={controls.onFlip} />
      <ActionButton
        variant="secondary"
        className="mx-auto w-full"
        disabled={!playing || state.chain.length === 0}
        onClick={controls.onReset}
      >
        Reset chain
      </ActionButton>
    </div>
  );
}
