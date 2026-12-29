import { CAPITAL_ENCOUNTER, SYSTEM } from '../constants';
import type { CapitalEncounterConfig, CapitalEncounterSimState, Orders } from '../types';
import { toggleDetail, togglesSpent } from './encounterView';
import { TacticalPill } from './TacticalPill';

type Config = CapitalEncounterConfig;
type State = CapitalEncounterSimState;

const { REACTOR_EN } = CAPITAL_ENCOUNTER;

interface FleeButtonProps {
  readonly config: Config;
  readonly state: State;
  readonly orders: Orders;
  readonly draft: Orders;
  readonly onSet: (patch: Partial<Orders>) => void;
}

/** Spools the jump drive, which is how a ship leaves: it takes a few turns of charge and costs half the cargo. */
export function FleeButton({ config, state, orders, draft, onSet }: FleeButtonProps) {
  const me = state.ships[0];
  const driveUp = me.sys[SYSTEM.DRIVE] > 0;
  const armed = orders.spool === 1;
  const fits = togglesSpent(orders, config) + config.spoolCost <= REACTOR_EN;
  const label = `Flee ${String(me.spool)}/${String(config.spoolTurns)}`;
  const detail = toggleDetail(config.spoolCost, driveUp ? null : 'drive out', fits);
  return (
    <TacticalPill
      label={label}
      detail={detail}
      ariaLabel={`${label} (jump drive, ${detail})`}
      tone="danger"
      pressed={armed}
      disabled={!armed && (!driveUp || !fits)}
      className="w-20 shrink-0"
      onPress={() => {
        onSet({ spool: draft.spool === 1 ? 0 : 1 });
      }}
    />
  );
}
