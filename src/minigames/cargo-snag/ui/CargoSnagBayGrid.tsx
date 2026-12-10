import type { CargoSnagConfig, CargoSnagSimState } from '../types';
import { bayView } from './cargoSnagView';
import { CargoSnagBayButton } from './CargoSnagBayButton';

export interface CargoSnagBayGridProps {
  readonly config: CargoSnagConfig;
  readonly state: CargoSnagSimState;
  readonly onFlip: (bay: number) => void;
}

/** The 5 by 5 board of cargo bays. */
export function CargoSnagBayGrid({ config, state, onFlip }: CargoSnagBayGridProps) {
  return (
    <div role="group" aria-label="Cargo bays" className="grid grid-cols-5 gap-2">
      {config.tiles.map((_, bay) => (
        <CargoSnagBayButton key={bay} view={bayView(config, state, bay)} onFlip={onFlip} />
      ))}
    </div>
  );
}
