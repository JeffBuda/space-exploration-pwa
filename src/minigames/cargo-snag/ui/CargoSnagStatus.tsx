import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { StatusBadge } from '@/components/elements/StatusBadge';
import type { CargoSnagConfig, CargoSnagSimState } from '../types';
import { chainSummary, secondsLeft } from './cargoSnagView';

export interface CargoSnagStatusProps {
  readonly config: CargoSnagConfig;
  readonly state: CargoSnagSimState;
}

/** The triplets locked, the time left and the chain being built. */
export function CargoSnagStatus({ config, state }: CargoSnagStatusProps) {
  const chain = chainSummary(config, state);
  return (
    <header className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <p aria-live="polite" className="text-sm font-bold">
          {`Lock ${String(state.triplets)} of ${String(config.targetTriplets)} triplets`}
        </p>
        <p className="text-label text-muted-foreground">{`${String(secondsLeft(state))} s left`}</p>
      </div>
      <ProgressMeter
        value={(state.triplets * 100) / config.targetTriplets}
        ariaLabel="Triplets locked"
      />
      {chain ? <StatusBadge tone={chain.tone}>{chain.label}</StatusBadge> : null}
    </header>
  );
}
