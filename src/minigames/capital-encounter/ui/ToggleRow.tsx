import { CAPITAL_ENCOUNTER, SYSTEM_NAMES } from '../constants';
import type { CapitalEncounterConfig, CapitalEncounterSimState, Orders } from '../types';
import { firstOffline, toggleDetail, togglesSpent } from './encounterView';
import { TacticalPill } from './TacticalPill';

type Config = CapitalEncounterConfig;
type State = CapitalEncounterSimState;

const { REACTOR_EN } = CAPITAL_ENCOUNTER;

interface ToggleRowProps {
  readonly config: Config;
  readonly state: State;
  readonly orders: Orders;
  readonly draft: Orders;
  readonly onSet: (patch: Partial<Orders>) => void;
}

/** Point defense and jury-rig repair: two switches that each cost reactor EN, taken before the dials. */
export function ToggleRow({ config, state, orders, draft, onSet }: ToggleRowProps) {
  const broken = firstOffline(state.ships[0], config.player);
  const spent = togglesSpent(orders, config);
  const fits = (cost: number) => spent + cost <= REACTOR_EN;
  const pdOn = orders.pd === 1;
  const repairOn = orders.repair > 0;
  return (
    <div role="group" aria-label="Toggles" className="grid grid-cols-2 gap-1.5">
      <TacticalPill
        label="Point defense"
        detail={toggleDetail(config.pdCost, null, fits(config.pdCost))}
        pressed={pdOn}
        disabled={!pdOn && !fits(config.pdCost)}
        onPress={() => {
          onSet({ pd: draft.pd === 1 ? 0 : 1 });
        }}
      />
      <TacticalPill
        label={broken >= 0 ? `Repair ${SYSTEM_NAMES[broken].toLowerCase()}` : 'Repair'}
        detail={toggleDetail(
          config.repairCost,
          broken < 0 ? 'nothing to fix' : null,
          fits(config.repairCost)
        )}
        pressed={repairOn}
        disabled={!repairOn && (broken < 0 || !fits(config.repairCost))}
        onPress={() => {
          onSet({ repair: draft.repair === 1 ? 0 : 1 });
        }}
      />
    </div>
  );
}
