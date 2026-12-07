import type { KeyboardEvent } from 'react';
import {
  LABEL_CHAR_WIDTH,
  LABEL_ICON_WIDTH,
  LABEL_LINE_GAP,
  LABEL_NAME_OFFSET,
  MOON_DOT_RADIUS,
  PLANET_DOT_RADIUS,
  type OrbitPlacement,
} from '@/engine/systemOrbitLayout';
import type { CelestialBody } from '@/lib/game';

const MAX_LABEL_ELEMENTS = 3;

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

/** Dot colour: grey until scanned, then primary (safe) or destructive (unsafe). */
function dotFill(body: CelestialBody): string {
  if (!body.scanned) return 'hsl(var(--muted-foreground))';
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

function BodyLabel({ body, dotRadius }: { body: CelestialBody; dotRadius: number }) {
  const nameY = dotRadius + LABEL_NAME_OFFSET;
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
  onSelect?: (body: CelestialBody) => void;
}

export function BodyMarker({ body, placement, hitSize, selected, onSelect }: BodyMarkerProps) {
  const isMoon = placement.parentBodyId !== null;
  const dotRadius = isMoon ? MOON_DOT_RADIUS : PLANET_DOT_RADIUS;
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
      {selected ? (
        <circle
          data-testid="orbit-selection-ring"
          r={dotRadius + 3.5}
          fill="none"
          stroke="hsl(var(--foreground))"
          strokeWidth={1.2}
        />
      ) : null}
      <circle r={dotRadius} fill={dotFill(body)} />
      <BodyLabel body={body} dotRadius={dotRadius} />
    </g>
  );
}
