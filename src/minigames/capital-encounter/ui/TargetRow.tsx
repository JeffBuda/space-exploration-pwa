import { HULL_TARGET, SYSTEM, SYSTEM_NAMES } from '../constants';
import type { CapitalEncounterConfig, ShipState } from '../types';
import { percentOf, systemPercent } from './encounterView';
import { TacticalPill } from './TacticalPill';

type Config = CapitalEncounterConfig;

const AIMS: readonly number[] = [HULL_TARGET, SYSTEM.SHIELDS, SYSTEM.BEAM, SYSTEM.MISSILES];

interface TargetRowProps {
  readonly config: Config;
  readonly foe: ShipState;
  readonly aimed: number;
  readonly onAim: (target: number) => void;
}

function detailOf(config: Config, foe: ShipState, aim: number): string {
  if (aim === HULL_TARGET) return `${String(percentOf(foe.hull, config.enemy.hull))}%`;
  return foe.sys[aim] === 0
    ? 'offline'
    : `${String(systemPercent(foe, aim, config.enemy, config))}%`;
}

/** The enemy's hull and three systems as one tap-to-aim row; the aimed one is tinted. */
export function TargetRow({ config, foe, aimed, onAim }: TargetRowProps) {
  return (
    <div role="group" aria-label="Aim at" className="grid grid-cols-4 gap-1.5">
      {AIMS.map((aim) => (
        <TacticalPill
          key={aim}
          label={aim === HULL_TARGET ? 'Hull' : SYSTEM_NAMES[aim]}
          detail={detailOf(config, foe, aim)}
          pressed={aimed === aim}
          disabled={aim !== HULL_TARGET && foe.sys[aim] === 0}
          onPress={() => {
            onAim(aim);
          }}
        />
      ))}
    </div>
  );
}
