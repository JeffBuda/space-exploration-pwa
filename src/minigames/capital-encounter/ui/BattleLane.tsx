import { StatusBadge } from '@/components/elements/StatusBadge';
import type { CapitalEncounterConfig, CapitalEncounterSimState, Orders } from '../types';
import { HullGlyph } from './HullGlyph';
import { enemyHull, PLAYER_HULL, targetRing } from './hullBlueprints';
import {
  blipsOf,
  conditionsOf,
  LANE,
  laneSummary,
  mountsOf,
  sightline,
  toLane,
  type Blip,
} from './laneView';

type Config = CapitalEncounterConfig;
type State = CapitalEncounterSimState;

const RING_RADII: readonly number[] = [44, 88, 132];

/** Faint range rings centred on your muzzle. */
function RangeRings() {
  const [cx, cy] = toLane(0, [78, 28]);
  return (
    <g fill="none" strokeWidth={0.6} strokeDasharray="1.5 3" className="stroke-border">
      {RING_RADII.map((r) => (
        <circle key={r} cx={cx} cy={cy} r={r} />
      ))}
    </g>
  );
}

/** The track of each missile group: a dot with a short tail back toward its launcher. */
function MissileDots({ blips }: { readonly blips: readonly Blip[] }) {
  return (
    <>
      {blips.map(({ owner, eta, x, y }) => {
        const tail = owner === 0 ? -9 : 9;
        const tone =
          owner === 0 ? 'stroke-foreground fill-foreground' : 'stroke-warning fill-warning';
        return (
          <g key={`${String(owner)}:${String(eta)}`} className={tone}>
            <line x1={x + tail} y1={y} x2={x} y2={y} strokeWidth={1.2} strokeLinecap="round" />
            <circle cx={x} cy={y} r={2.4} stroke="none" />
          </g>
        );
      })}
    </>
  );
}

const pct = (value: number, whole: number): string => `${String((value * 100) / whole)}%`;

/** A "T-n" badge over (yours) or under (theirs) each missile group, so the two never collide. */
function MissileChips({ blips }: { readonly blips: readonly Blip[] }) {
  return (
    <>
      {blips.map(({ owner, eta, count, x, y }) => (
        <StatusBadge
          key={`${String(owner)}:${String(eta)}`}
          compact
          tone={owner === 0 ? 'neutral' : 'caution'}
          className="absolute h-5 -translate-x-1/2 -translate-y-1/2 px-1.5 tabular-nums"
          style={{ left: pct(x, LANE.width), top: pct(y + (owner === 0 ? -13 : 13), LANE.height) }}
        >
          {`T-${String(eta)}${count > 1 ? ` ×${String(count)}` : ''}`}
        </StatusBadge>
      ))}
    </>
  );
}

interface BattleLaneProps {
  readonly config: Config;
  readonly state: State;
  readonly orders: Orders;
  readonly aimed: number;
}

/** Both ships from above, facing across the lane: your shot's sightline and the missiles in flight. */
export function BattleLane({ config, state, orders, aimed }: BattleLaneProps) {
  const [me, foe] = state.ships;
  const ring = targetRing(enemyHull(config.classIndex), mountsOf(config.enemy), aimed);
  const line = sightline(ring);
  const blips = blipsOf(state, config);
  const firing = orders.beam > 0 || orders.missile > 0;
  return (
    <div
      role="img"
      aria-label={laneSummary(state, config, aimed)}
      className="relative mx-auto aspect-[260/92] w-full max-w-[clamp(15rem,45dvh,28rem)]"
    >
      <svg viewBox={`0 0 ${String(LANE.width)} ${String(LANE.height)}`} className="size-full">
        <RangeRings />
        <HullGlyph
          side={0}
          hull={PLAYER_HULL}
          loadout={config.player}
          conditions={conditionsOf(me, config.player, config)}
          shieldEn={orders.shield}
        />
        <HullGlyph
          side={1}
          hull={enemyHull(config.classIndex)}
          loadout={config.enemy}
          conditions={conditionsOf(foe, config.enemy, config)}
          shieldEn={foe.shieldEn}
          aim={ring}
        />
        <line
          x1={line.from[0]}
          y1={line.from[1]}
          x2={line.to[0]}
          y2={line.to[1]}
          strokeWidth={1.2}
          strokeDasharray="4 3"
          strokeOpacity={firing ? 0.95 : 0.4}
          className="stroke-primary"
        />
        <MissileDots blips={blips} />
      </svg>
      <MissileChips blips={blips} />
    </div>
  );
}
