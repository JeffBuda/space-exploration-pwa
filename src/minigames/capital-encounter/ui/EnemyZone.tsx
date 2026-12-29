import type { ReactNode } from 'react';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { ENEMY_CLASSES } from '../constants';
import type { CapitalEncounterConfig, CapitalEncounterSimState } from '../types';
import { inboundAt } from './encounterView';
import { HullMeter } from './HullMeter';
import { TargetRow } from './TargetRow';
import { ThreatChips } from './ThreatChips';

type Config = CapitalEncounterConfig;
type State = CapitalEncounterSimState;

interface EnemyZoneProps {
  readonly config: Config;
  readonly state: State;
  readonly aimed: number;
  readonly onAim: (target: number) => void;
  /** The top-right slot: a control that does not belong to the enemy but must stay off the fire path. */
  readonly utility: ReactNode;
}

/** The threat surface: who it is, how hurt it is, what it hints, and the row that aims your shot. */
export function EnemyZone({ config, state, aimed, onAim, utility }: EnemyZoneProps) {
  const foe = state.ships[1];
  return (
    <section
      aria-label="Enemy ship"
      className="flex flex-col gap-1.5 rounded-xl border border-danger-border bg-danger-bg/10 p-2"
    >
      <div className="flex items-center gap-1.5">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <StatusBadge tone="danger" compact className="min-w-0">
            {ENEMY_CLASSES[config.classIndex].name}
          </StatusBadge>
          <StatusBadge compact className="shrink-0">{`Tier ${String(config.tier)}`}</StatusBadge>
          <StatusBadge tone="caution" compact className="shrink-0 tabular-nums">
            {`Turn ${String(state.turn + 1)}/${String(config.turnCap)}`}
          </StatusBadge>
        </div>
        {utility}
      </div>
      <HullMeter label="Enemy hull" hull={foe.hull} whole={config.enemy.hull} />
      <ThreatChips tell={state.tell} inbound={inboundAt(state, 1)} />
      <TargetRow config={config} foe={foe} aimed={aimed} onAim={onAim} />
    </section>
  );
}
