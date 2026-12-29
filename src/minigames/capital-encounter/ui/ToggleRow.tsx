import { ActionButton } from '@/components/elements/ActionButton';
import { CAPITAL_ENCOUNTER, SYSTEM, SYSTEM_NAMES } from '../constants';
import type { CapitalEncounterConfig, CapitalEncounterSimState, Orders } from '../types';
import { firstOffline, reactorUsed } from './encounterView';

type Config = CapitalEncounterConfig;
type State = CapitalEncounterSimState;

const { REACTOR_EN } = CAPITAL_ENCOUNTER;

interface ToggleProps {
  readonly name: string;
  readonly cost: number;
  readonly pressed: boolean;
  readonly blocked: boolean;
  readonly onToggle: () => void;
}

function OrderToggle({ name, cost, pressed, blocked, onToggle }: ToggleProps) {
  return (
    <ActionButton
      size="sm"
      variant={pressed ? 'default' : 'outline'}
      aria-pressed={pressed}
      disabled={blocked ? !pressed : false}
      onClick={onToggle}
      className="h-auto flex-col gap-0 px-1 py-1 text-xs leading-tight"
    >
      <span>{name}</span>
      <span className="font-mono text-label">{`${String(cost)} EN`}</span>
    </ActionButton>
  );
}

interface ToggleRowProps {
  readonly config: Config;
  readonly state: State;
  readonly orders: Orders;
  readonly draft: Orders;
  readonly onSet: (patch: Partial<Orders>) => void;
}

/** Point defense, jury-rig repair and the jump spool: three switches that each cost reactor EN, taken before the dials. */
export function ToggleRow({ config, state, orders, draft, onSet }: ToggleRowProps) {
  const me = state.ships[0];
  const broken = firstOffline(me, config.player);
  const spent = reactorUsed({ ...orders, shield: 0, beam: 0, missile: 0 }, config);
  const fits = (cost: number) => spent + cost <= REACTOR_EN;
  const driveUp = me.sys[SYSTEM.DRIVE] > 0;
  return (
    <div role="group" aria-label="Toggles" className="grid grid-cols-3 gap-1.5">
      <OrderToggle
        name="Point defense"
        cost={config.pdCost}
        pressed={orders.pd === 1}
        blocked={!fits(config.pdCost)}
        onToggle={() => {
          onSet({ pd: draft.pd === 1 ? 0 : 1 });
        }}
      />
      <OrderToggle
        name={broken >= 0 ? `Repair ${SYSTEM_NAMES[broken].toLowerCase()}` : 'Repair'}
        cost={config.repairCost}
        pressed={orders.repair > 0}
        blocked={broken < 0 || !fits(config.repairCost)}
        onToggle={() => {
          onSet({ repair: draft.repair === 1 ? 0 : 1 });
        }}
      />
      <OrderToggle
        name={`Jump ${String(me.spool)}/${String(config.spoolTurns)}`}
        cost={config.spoolCost}
        pressed={orders.spool === 1}
        blocked={!driveUp || !fits(config.spoolCost)}
        onToggle={() => {
          onSet({ spool: draft.spool === 1 ? 0 : 1 });
        }}
      />
    </div>
  );
}
