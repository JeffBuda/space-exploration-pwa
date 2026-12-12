import { useId, type KeyboardEvent } from 'react';
import {
  LABEL_CHAR_WIDTH,
  LABEL_ICON_WIDTH,
  LABEL_LINE_GAP,
  LABEL_NAME_OFFSET,
  type OrbitPlacement,
} from '@/engine/systemOrbitLayout';
import type { OrbitBodyVisuals } from '@/engine/systemOrbitVisuals';
import { BodyRings, SurfacePattern } from '@/components/screens/OrbitBodySurface';
import type { CelestialBody } from '@/lib/game';

const MAX_LABEL_ELEMENTS = 3;
/** Drawn sphere radii, larger than the layout dot radii the label boxes reserve. */
const PLANET_VISUAL_RADIUS = 10.5;
const MOON_VISUAL_RADIUS = 5.5;

/** Compact element line: up to three symbols, then `+N`, or `No hints`. */
function formatElementLine(body: CelestialBody): string {
  const symbols =
    body.scanned && body.minableElements.length > 0
      ? body.minableElements.map((m) => m.symbol)
      : body.preScanHints;
  if (symbols.length === 0) return 'No hints';
  const shown = symbols.slice(0, MAX_LABEL_ELEMENTS).join(', ');
  const extra = symbols.length - MAX_LABEL_ELEMENTS;
  return extra > 0 ? `${shown} +${extra}` : shown;
}

/** Rim colour: safety is only revealed once scanned; unscanned rims stay neutral. */
function rimStroke(body: CelestialBody): string {
  if (!body.scanned) return 'hsl(var(--border))';
  return body.safety === 'unsafe' ? 'hsl(var(--destructive))' : 'hsl(var(--primary))';
}

function safetyLabel(body: CelestialBody): string {
  if (!body.scanned) return 'unscanned';
  return body.safety === 'unsafe' ? 'unsafe' : 'safe';
}

function WarningIcon({ x, y }: { x: number; y: number }) {
  return (
    <g role="img" aria-label="Unsafe" transform={`translate(${x} ${y})`}>
      <path d="M0,-4.2 L4.2,3 L-4.2,3 Z" fill="hsl(var(--destructive))" />
      <rect x="-0.5" y="-1.6" width="1" height="2.6" fill="hsl(var(--background))" />
      <rect x="-0.5" y="1.5" width="1" height="1" fill="hsl(var(--background))" />
    </g>
  );
}

function BodyLabel({ body, visualRadius }: { body: CelestialBody; visualRadius: number }) {
  const nameY = visualRadius + LABEL_NAME_OFFSET;
  const nameHalfWidth = (body.name.length * LABEL_CHAR_WIDTH) / 2;
  return (
    <g pointerEvents="none">
      {body.scanned && body.safety === 'unsafe' ? (
        <WarningIcon x={-nameHalfWidth - LABEL_ICON_WIDTH / 2} y={nameY - 3} />
      ) : null}
      <text
        y={nameY}
        textAnchor="middle"
        fontSize="8.5"
        fontWeight="600"
        fill="hsl(var(--foreground))"
      >
        {body.name}
      </text>
      <text
        y={nameY + LABEL_LINE_GAP}
        textAnchor="middle"
        fontSize="6.5"
        fill="hsl(var(--muted-foreground))"
      >
        {formatElementLine(body)}
      </text>
    </g>
  );
}

export interface BodyMarkerProps {
  body: CelestialBody;
  placement: OrbitPlacement;
  /** Touch target edge length in viewBox units (44 CSS px at the current zoom). */
  hitSize: number;
  /** Draw a highlight ring: this body's info card is open. */
  selected?: boolean;
  /** Deterministic surface/ring spec from `getOrbitBodyVisuals`. */
  visuals: OrbitBodyVisuals;
  onSelect?: (body: CelestialBody) => void;
}

export function BodyMarker({
  body,
  placement,
  hitSize,
  selected,
  visuals,
  onSelect,
}: BodyMarkerProps) {
  const isMoon = placement.parentBodyId !== null;
  const visualRadius = (isMoon ? MOON_VISUAL_RADIUS : PLANET_VISUAL_RADIUS) * visuals.radiusScale;
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const clipId = `orbit-clip-${uid}`;
  const shadeId = `orbit-shade-${uid}`;
  const select = () => onSelect?.(body);
  const onKeyDown = (e: KeyboardEvent<SVGGElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      select();
    }
  };
  return (
    <g
      transform={`translate(${placement.x} ${placement.y})`}
      role="button"
      tabIndex={0}
      aria-label={`${body.name}, ${body.type}, ${safetyLabel(body)}`}
      aria-pressed={selected ?? false}
      data-testid={`orbit-body-${body.id}`}
      onClick={select}
      onKeyDown={onKeyDown}
      style={{ cursor: 'pointer' }}
    >
      <rect
        x={-hitSize / 2}
        y={-hitSize / 2}
        width={hitSize}
        height={hitSize}
        fill="transparent"
        data-testid="orbit-hit"
      />
      <BodyRings visuals={visuals} radius={visualRadius} front={false} />
      {selected ? (
        <circle
          data-testid="orbit-selection-ring"
          r={visualRadius + 4}
          fill="none"
          stroke="hsl(var(--foreground))"
          strokeWidth={1.2}
        />
      ) : null}
      <g
        data-testid="orbit-sphere"
        data-scanned={body.scanned}
        data-ring-count={visuals.ringCount}
        style={body.scanned ? undefined : { filter: 'saturate(0.15) brightness(0.8)' }}
      >
        <defs>
          <clipPath id={clipId}>
            <circle r={visualRadius} />
          </clipPath>
          <radialGradient id={shadeId} cx="0.35" cy="0.35" r="0.8">
            <stop offset="0%" stopColor="#ffffff" stopOpacity={0.22} />
            <stop offset="55%" stopColor="#ffffff" stopOpacity={0} />
            <stop offset="85%" stopColor="#050814" stopOpacity={0.5} />
            <stop offset="100%" stopColor="#03050e" stopOpacity={0.8} />
          </radialGradient>
        </defs>
        <g clipPath={`url(#${clipId})`}>
          <circle r={visualRadius} fill={visuals.palette.base} />
          <SurfacePattern visuals={visuals} radius={visualRadius} />
          <circle r={visualRadius} fill={`url(#${shadeId})`} />
        </g>
        <circle
          data-testid="orbit-safety-rim"
          r={visualRadius - 0.5}
          fill="none"
          stroke={rimStroke(body)}
          strokeWidth={1}
        />
      </g>
      <BodyRings visuals={visuals} radius={visualRadius} front={true} />
      <BodyLabel body={body} visualRadius={visualRadius} />
    </g>
  );
}
