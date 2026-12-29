import type { CapitalEncounterConfig, CapitalEncounterSimState, Orders } from '../types';
import { inboundAt } from './encounterView';
import { DialsPanel } from './DialsPanel';
import { ShipHeader } from './ShipHeader';
import { ToggleRow } from './ToggleRow';

type Config = CapitalEncounterConfig;
type State = CapitalEncounterSimState;

interface PlayerPanelProps {
  readonly config: Config;
  readonly state: State;
  readonly orders: Orders;
  readonly draft: Orders;
  readonly onSet: (patch: Partial<Orders>) => void;
}

/** Your ship: hull, reactor dials and the three toggles. */
export function PlayerPanel({ config, state, orders, draft, onSet }: PlayerPanelProps) {
  const inbound = inboundAt(state, 0);
  const note = inbound > 0 ? `${String(inbound)} of yours in flight` : 'No missiles in flight';
  return (
    <section aria-label="Your ship" className="flex flex-col gap-2">
      <ShipHeader title="Your" loadout={config.player} ship={state.ships[0]} note={note} />
      <DialsPanel config={config} state={state} orders={orders} onSet={onSet} />
      <ToggleRow config={config} state={state} orders={orders} draft={draft} onSet={onSet} />
    </section>
  );
}
