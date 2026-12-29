import { ProgressMeter } from '@/components/elements/ProgressMeter';
import { CAPITAL_ENCOUNTER, SYSTEM } from '../constants';
import type { CapitalEncounterConfig, CapitalEncounterSimState, Orders } from '../types';
import { dialCap, reactorUsed, systemPercent } from './encounterView';
import { DialRow } from './DialRow';

type Config = CapitalEncounterConfig;
type State = CapitalEncounterSimState;

const { REACTOR_EN } = CAPITAL_ENCOUNTER;

interface DialsPanelProps {
  readonly config: Config;
  readonly state: State;
  readonly orders: Orders;
  readonly onSet: (patch: Partial<Orders>) => void;
}

function missileDetail(state: State): string {
  const me = state.ships[0];
  if (me.sys[SYSTEM.MISSILES] === 0) return 'bay offline';
  if (me.ammo === 0) return 'out of missiles';
  return me.cooldown > 0 ? `reloading · ${String(me.ammo)} left` : `${String(me.ammo)} left`;
}

/** The reactor bar and its three dials: shields, beams and missiles. */
export function DialsPanel({ config, state, orders, onSet }: DialsPanelProps) {
  const me = state.ships[0];
  const used = reactorUsed(orders, config);
  const canRaise = used < REACTOR_EN;
  const health = (system: number) => `${String(systemPercent(me, system, config.player, config))}%`;
  return (
    <div className="flex flex-col gap-1.5">
      <ProgressMeter
        label="Reactor"
        valueLabel={`${String(used)} / ${String(REACTOR_EN)} EN`}
        value={(used * 100) / REACTOR_EN}
        tone={canRaise ? 'action' : 'caution'}
      />
      <DialRow
        label="Shields"
        detail={health(SYSTEM.SHIELDS)}
        value={orders.shield}
        max={dialCap(config.player.shieldGens, me.sys[SYSTEM.SHIELDS] > 0)}
        canRaise={canRaise}
        onChange={(shield) => {
          onSet({ shield });
        }}
      />
      <DialRow
        label="Beam"
        detail={health(SYSTEM.BEAM)}
        value={orders.beam}
        max={dialCap(config.player.beamMounts, me.sys[SYSTEM.BEAM] > 0)}
        canRaise={canRaise}
        onChange={(beam) => {
          onSet({ beam });
        }}
      />
      <DialRow
        label="Missiles"
        detail={missileDetail(state)}
        value={orders.missile}
        max={dialCap(config.player.launchers, me.sys[SYSTEM.MISSILES] > 0)}
        canRaise={canRaise}
        onChange={(missile) => {
          onSet({ missile });
        }}
      />
    </div>
  );
}
