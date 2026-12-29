import { ActionButton } from '@/components/elements/ActionButton';
import { HULL_TARGET, SYSTEM, SYSTEM_NAMES } from '../constants';
import type { CapitalEncounterConfig, ShipState } from '../types';
import { systemPercent } from './encounterView';

type Config = CapitalEncounterConfig;

const AIMS: readonly number[] = [HULL_TARGET, SYSTEM.SHIELDS, SYSTEM.BEAM, SYSTEM.MISSILES];

interface TargetRowProps {
  readonly config: Config;
  readonly foe: ShipState;
  readonly aimed: number;
  readonly onAim: (target: number) => void;
}

/** The enemy's hull and three systems as one tap-to-aim row. */
export function TargetRow({ config, foe, aimed, onAim }: TargetRowProps) {
  return (
    <div role="group" aria-label="Aim at" className="grid grid-cols-4 gap-1.5">
      {AIMS.map((aim) => {
        const offline = aim !== HULL_TARGET && foe.sys[aim] === 0;
        const detail =
          aim === HULL_TARGET
            ? 'bulk'
            : offline
              ? 'offline'
              : `${String(systemPercent(foe, aim, config.enemy, config))}%`;
        return (
          <ActionButton
            key={aim}
            size="sm"
            variant={aimed === aim ? 'default' : 'outline'}
            aria-pressed={aimed === aim}
            disabled={offline}
            onClick={() => {
              onAim(aim);
            }}
            className="h-auto flex-col gap-0 px-1 py-1 text-xs leading-tight"
          >
            <span>{aim === HULL_TARGET ? 'Hull' : SYSTEM_NAMES[aim]}</span>
            <span className="font-mono text-label">{detail}</span>
          </ActionButton>
        );
      })}
    </div>
  );
}
