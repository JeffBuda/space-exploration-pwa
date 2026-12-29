import { StatusBadge } from '@/components/elements/StatusBadge';
import { ENEMY_CLASSES } from '../constants';
import type { CapitalEncounterConfig, CapitalEncounterSimState } from '../types';
import { inboundAt, tellText } from './encounterView';
import { ShipHeader } from './ShipHeader';
import { TargetRow } from './TargetRow';

type Config = CapitalEncounterConfig;
type State = CapitalEncounterSimState;

interface EnemyPanelProps {
  readonly config: Config;
  readonly state: State;
  readonly aimed: number;
  readonly onAim: (target: number) => void;
}

/** The enemy: class, tier and turn, its hull, what its capacitors hint, and the aim row. */
export function EnemyPanel({ config, state, aimed, onAim }: EnemyPanelProps) {
  const inbound = inboundAt(state, 1);
  const note = `${tellText(state.tell)}${inbound > 0 ? ` · ${String(inbound)} inbound` : ''}`;
  return (
    <section aria-label="Enemy ship" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <StatusBadge tone="danger" compact>
          {ENEMY_CLASSES[config.classIndex].name}
        </StatusBadge>
        <StatusBadge compact>{`Tier ${String(config.tier)}`}</StatusBadge>
        <StatusBadge
          tone="caution"
          compact
        >{`Turn ${String(state.turn + 1)} / ${String(config.turnCap)}`}</StatusBadge>
      </div>
      <ShipHeader title="Enemy" loadout={config.enemy} ship={state.ships[1]} mirrored note={note} />
      <TargetRow config={config} foe={state.ships[1]} aimed={aimed} onAim={onAim} />
    </section>
  );
}
