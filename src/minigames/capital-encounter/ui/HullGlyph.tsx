import type { ShipLoadout, Side } from '../types';
import { fitted, HULL_BOX, type HullBlueprint, type Ring, type Slot } from './hullBlueprints';
import { placementOf, shieldGlow, type PartCondition, type PartConditions } from './laneView';

const MOUNT = 5;
const FILL: Readonly<Record<PartCondition, string>> = {
  whole: 'fill-foreground/80',
  hurt: 'fill-warning',
  down: 'fill-danger',
};

/** Beam turrets are squares, missile cells diamonds, shield emitters dots. */
type MountShape = 'beam' | 'launcher' | 'emitter';

interface MountProps {
  readonly shape: MountShape;
  readonly at: Slot;
  readonly condition: PartCondition;
}

function Mount({ shape, at: [x, y], condition }: MountProps) {
  if (shape === 'emitter')
    return <circle cx={x} cy={y} r={MOUNT / 2} className={FILL[condition]} />;
  return (
    <rect
      x={x - MOUNT / 2}
      y={y - MOUNT / 2}
      width={MOUNT}
      height={MOUNT}
      transform={shape === 'launcher' ? `rotate(45 ${String(x)} ${String(y)})` : undefined}
      className={FILL[condition]}
    />
  );
}

interface MountGroupProps {
  readonly shape: MountShape;
  readonly slots: readonly Slot[];
  readonly condition: PartCondition;
}

function MountGroup({ shape, slots, condition }: MountGroupProps) {
  return (
    <>
      {slots.map((at) => (
        <Mount
          key={`${String(at[0])},${String(at[1])}`}
          shape={shape}
          at={at}
          condition={condition}
        />
      ))}
    </>
  );
}

/** The engine bell at the stern, with its flame, in the colour of the drive's condition. */
function DriveBell({ at, condition }: { readonly at: Slot; readonly condition: PartCondition }) {
  const [x, y] = at;
  const points = `${String(x)},${String(y - 4)} ${String(x - 5)},${String(y - 2)} ${String(x - 5)},${String(y + 2)} ${String(x)},${String(y + 4)}`;
  return <polygon points={points} className={`${FILL[condition]} opacity-90`} />;
}

interface ShieldArcsProps {
  readonly arcs: number;
  readonly strength: number;
}

/** Arcs bowed ahead of the nose; more of them and brighter as more EN goes to shields. */
function ShieldArcs({ arcs, strength }: ShieldArcsProps) {
  const noseX = HULL_BOX.width - 2;
  const middle = HULL_BOX.height / 2;
  return (
    <>
      {Array.from({ length: arcs }, (_, i) => {
        const reach = 7 + i * 5;
        const span = 9 + i * 5;
        return (
          <path
            key={i}
            d={`M ${String(noseX)} ${String(middle - span)} Q ${String(noseX + reach)} ${String(middle)} ${String(noseX)} ${String(middle + span)}`}
            fill="none"
            strokeWidth={1.4}
            strokeLinecap="round"
            strokeOpacity={strength}
            className="stroke-success motion-safe:animate-pulse"
          />
        );
      })}
    </>
  );
}

interface HullGlyphProps {
  readonly side: Side;
  readonly hull: HullBlueprint;
  readonly loadout: ShipLoadout;
  readonly conditions: PartConditions;
  /** EN in the shields, as drawn: your dial for you, the last turn's for the enemy. */
  readonly shieldEn: number;
  /** The ring round the part the player's shot is aimed at; only the enemy's hull has one. */
  readonly aim?: Ring;
}

/** The aimed part: a ring round a group of mounts, or an outline of the whole hull. */
function AimMark({ aim, outline }: { readonly aim: Ring; readonly outline: string }) {
  if (aim.r > 0) {
    return (
      <circle
        cx={aim.x}
        cy={aim.y}
        r={aim.r}
        fill="none"
        strokeWidth={1.4}
        className="stroke-primary"
      />
    );
  }
  return (
    <polygon
      points={outline}
      fill="none"
      strokeWidth={2}
      strokeLinejoin="round"
      className="stroke-primary"
    />
  );
}

/** One ship seen from above, drawn from its own hull blueprint with its mounts where they sit. */
export function HullGlyph({ side, hull, loadout, conditions, shieldEn, aim }: HullGlyphProps) {
  const at = placementOf(side);
  const glow = shieldGlow(conditions.shields !== 'down', shieldEn, loadout.shieldGens);
  const flip = at.flipped ? `translate(${String(HULL_BOX.width)} 0) scale(-1 1)` : '';
  const outlineClass = side === 0 ? 'stroke-primary/70' : 'stroke-danger/80';
  return (
    <g transform={`translate(${String(at.x)} ${String(at.y)}) ${flip}`}>
      <ShieldArcs arcs={glow.arcs} strength={glow.strength} />
      <polygon
        points={hull.outline}
        strokeWidth={1.2}
        strokeLinejoin="round"
        className={`fill-secondary ${outlineClass}`}
      />
      {loadout.drive === 1 ? <DriveBell at={hull.drive} condition={conditions.drive} /> : null}
      <MountGroup
        shape="beam"
        slots={fitted(hull.beams, loadout.beamMounts)}
        condition={conditions.beams}
      />
      <MountGroup
        shape="launcher"
        slots={fitted(hull.launchers, loadout.launchers)}
        condition={conditions.launchers}
      />
      <MountGroup
        shape="emitter"
        slots={fitted(hull.shields, loadout.shieldGens)}
        condition={conditions.shields}
      />
      {aim ? <AimMark aim={aim} outline={hull.outline} /> : null}
    </g>
  );
}
