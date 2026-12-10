import { useId } from 'react';
import { MINIGAME } from '@/engine/constants';
import { REACTOR } from '../constants';
import { toPermille } from '../sim';
import type { Gauges } from '../types';
import { gaugePercent } from './reactorView';
import type { TorusPalette } from './reactorTone';

const CENTER = 60;
const COIL_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;

/** Whole degrees turned by a step count, so a replay turns the same way. */
function spinDegrees(step: number, degreesPerSecond: number): number {
  return Math.round((step * degreesPerSecond) / MINIGAME.STEPS_PER_SECOND) % 360;
}

function scaled(permille: number, span: number): number {
  return Math.round((permille * span) / REACTOR.PERMILLE_MAX);
}

interface TorusGeometry {
  readonly plasmaOuter: number;
  readonly plasmaInner: number;
  readonly confinementDash: number;
  readonly coilOpacity: number;
}

/** Temperature swells the plasma, density sets its inner ring, pressure tightens the containment. */
function torusGeometry(gauges: Gauges): TorusGeometry {
  return {
    plasmaOuter: 18 + scaled(toPermille(gauges.plasmaTemp), 14),
    plasmaInner: 8 + scaled(toPermille(gauges.fuelDensity), 10),
    confinementDash: Math.max(4, 22 - scaled(toPermille(gauges.wallPressure), 15)),
    coilOpacity: 0.28 + (toPermille(gauges.coilHeat) / REACTOR.PERMILLE_MAX) * 0.65,
  };
}

function CoilRing({
  spin,
  color,
  opacity,
}: {
  readonly spin: number;
  readonly color: string;
  readonly opacity: number;
}) {
  return (
    <>
      {COIL_ANGLES.map((angle) => (
        <rect
          key={angle}
          x={56}
          y={4}
          width={8}
          height={11}
          rx={2}
          transform={`rotate(${spin + angle} ${CENTER} ${CENTER})`}
          style={{ fill: color, stroke: color, fillOpacity: opacity }}
          strokeWidth={1.2}
        />
      ))}
    </>
  );
}

function PlasmaCore({
  gradientId,
  geometry,
  palette,
  active,
  ignited,
}: {
  readonly gradientId: string;
  readonly geometry: TorusGeometry;
  readonly palette: TorusPalette;
  readonly active: boolean;
  readonly ignited: boolean;
}) {
  return (
    <>
      <circle
        cx={CENTER}
        cy={CENTER}
        r={geometry.plasmaOuter}
        fill={`url(#${gradientId})`}
        className={active ? 'animate-ship-pulse' : undefined}
      />
      <circle
        cx={CENTER}
        cy={CENTER}
        r={geometry.plasmaInner}
        fill="none"
        strokeWidth={2}
        style={{ stroke: palette.plasma }}
      />
      <circle
        cx={CENTER}
        cy={CENTER}
        r={ignited ? 6 : 4}
        style={{ fill: 'hsl(var(--foreground))' }}
        opacity={ignited ? 0.95 : 0.6}
      />
      <defs>
        <radialGradient id={gradientId}>
          <stop offset="0%" style={{ stopColor: 'hsl(var(--foreground))' }} stopOpacity={0.95} />
          <stop offset="42%" style={{ stopColor: palette.plasma }} stopOpacity={0.88} />
          <stop offset="82%" style={{ stopColor: palette.corona }} stopOpacity={0.38} />
          <stop offset="100%" style={{ stopColor: palette.corona }} stopOpacity={0} />
        </radialGradient>
      </defs>
    </>
  );
}

export interface ReactorTorusProps {
  readonly gauges: Gauges;
  readonly step: number;
  readonly palette: TorusPalette;
  readonly active: boolean;
  readonly ignited: boolean;
}

/** The reactor cross-section: coils, containment rings and plasma, all driven by the sim's step. */
export function ReactorTorus({ gauges, step, palette, active, ignited }: ReactorTorusProps) {
  const gradientId = `core-plasma-${useId().replace(/:/g, '')}`;
  const geometry = torusGeometry(gauges);
  const outerSpin = spinDegrees(step, 28);
  const innerSpin = (360 - spinDegrees(step, 52)) % 360;
  const temperature = gaugePercent(gauges.plasmaTemp);
  return (
    <div className="relative flex size-[156px] items-center justify-center">
      <svg
        viewBox="0 0 120 120"
        role="img"
        aria-label="Tokamak fusion reactor core"
        className="size-full overflow-visible"
      >
        <circle
          cx={CENTER}
          cy={CENTER}
          r={54}
          fillOpacity={0.75}
          strokeWidth={1.5}
          style={{ fill: 'hsl(var(--background))', stroke: 'hsl(var(--border))' }}
        />
        <CoilRing spin={outerSpin} color={palette.plasma} opacity={geometry.coilOpacity} />
        <circle
          cx={CENTER}
          cy={CENTER}
          r={41}
          fill="none"
          strokeWidth={2.5}
          strokeDasharray={`${geometry.confinementDash} 5`}
          transform={`rotate(${innerSpin} ${CENTER} ${CENTER})`}
          style={{ stroke: palette.plasma }}
          opacity={0.9}
        />
        <circle
          cx={CENTER}
          cy={CENTER}
          r={34}
          fill="none"
          strokeWidth={1.5}
          strokeDasharray="10 8"
          transform={`rotate(${outerSpin} ${CENTER} ${CENTER})`}
          style={{ stroke: palette.corona }}
          opacity={0.75}
        />
        <PlasmaCore
          gradientId={gradientId}
          geometry={geometry}
          palette={palette}
          active={active}
          ignited={ignited}
        />
      </svg>
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="flex flex-col items-center rounded-md bg-background/85 px-2 py-0.5">
          <span className="text-label font-semibold tracking-wider text-muted-foreground uppercase">
            Temp
          </span>
          <span className="font-mono text-sm font-bold text-foreground tabular-nums">
            {temperature}
            <span className="text-xs">%</span>
          </span>
        </div>
      </div>
    </div>
  );
}
