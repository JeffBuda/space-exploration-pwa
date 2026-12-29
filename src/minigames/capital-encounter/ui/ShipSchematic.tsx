import { SYSTEM } from '../constants';
import type { ShipLoadout, ShipState } from '../types';

const MOUNT_GAP = 6;
const HULL_POINTS = '6,24 22,14 54,14 58,24 54,34 22,34';

interface RowProps {
  readonly count: number;
  readonly y: number;
  readonly online: boolean;
}

/** A row of small mounts; an offline system turns them red. */
function MountRow({ count, y, online }: RowProps) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <rect
          key={i}
          x={24 + i * MOUNT_GAP}
          y={y}
          width={4}
          height={4}
          className={online ? 'fill-primary' : 'fill-danger'}
        />
      ))}
    </>
  );
}

function ShieldArc({ count, online }: Omit<RowProps, 'y'>) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <circle
          key={i}
          cx={60}
          cy={24 - (count - 1) * 3 + i * 6}
          r={2}
          className={online ? 'fill-success' : 'fill-danger'}
        />
      ))}
    </>
  );
}

interface ShipSchematicProps {
  readonly loadout: ShipLoadout;
  readonly ship: ShipState;
  /** The enemy is drawn nose-left so the two ships face each other. */
  readonly mirrored?: boolean;
}

/** A ship drawn from its loadout: beam mounts on top, launchers below, shield nodes at the nose. */
export function ShipSchematic({ loadout, ship, mirrored = false }: ShipSchematicProps) {
  return (
    <svg
      viewBox="0 0 64 48"
      aria-hidden="true"
      className={mirrored ? 'h-12 w-16 shrink-0 -scale-x-100' : 'h-12 w-16 shrink-0'}
    >
      <polygon points={HULL_POINTS} className="fill-secondary stroke-border" />
      <MountRow count={loadout.beamMounts} y={8} online={ship.sys[SYSTEM.BEAM] > 0} />
      <MountRow count={loadout.launchers} y={36} online={ship.sys[SYSTEM.MISSILES] > 0} />
      <ShieldArc count={loadout.shieldGens} online={ship.sys[SYSTEM.SHIELDS] > 0} />
    </svg>
  );
}
