import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { CAPITAL_ENCOUNTER } from '../constants';
import type { CapitalEncounterConfig, CapitalEncounterSimState, Orders } from '../types';
import { reactorUsed } from './encounterView';
import { DialsPanel } from './DialsPanel';
import { HullMeter } from './HullMeter';
import { ToggleRow } from './ToggleRow';

type Config = CapitalEncounterConfig;
type State = CapitalEncounterSimState;

const { REACTOR_EN } = CAPITAL_ENCOUNTER;

interface PlayerZoneProps {
  readonly config: Config;
  readonly state: State;
  readonly orders: Orders;
  readonly draft: Orders;
  readonly onSet: (patch: Partial<Orders>) => void;
}

/** The command card: your hull and reactor, the three dials and the two switches, lifted above the enemy's flat panel. */
export function PlayerZone({ config, state, orders, draft, onSet }: PlayerZoneProps) {
  const used = reactorUsed(orders, config);
  return (
    <section
      aria-label="Your ship"
      className="flex flex-col gap-1.5 rounded-xl border border-border bg-card/95 p-2 shadow-md"
    >
      <div className="grid grid-cols-2 gap-3">
        <HullMeter label="Your hull" hull={state.ships[0].hull} whole={config.player.hull} />
        <ProgressMeter
          label="Reactor"
          valueLabel={`${String(used)} / ${String(REACTOR_EN)} EN`}
          value={(used * 100) / REACTOR_EN}
          tone={used < REACTOR_EN ? 'caution' : 'neutral'}
          className="tabular-nums"
        />
      </div>
      <DialsPanel config={config} state={state} orders={orders} onSet={onSet} />
      <ToggleRow config={config} state={state} orders={orders} draft={draft} onSet={onSet} />
    </section>
  );
}
