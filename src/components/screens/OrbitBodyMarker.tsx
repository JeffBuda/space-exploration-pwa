import type { KeyboardEvent } from 'react';
import type { OrbitPlacement } from '@/engine/systemOrbitLayout';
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
  const nameY = dotRadius + 9;
  const nameHalfWidth = (body.name.length * 4.6) / 2;
  return (
    <g pointerEvents="none">
      {body.safety === 'unsafe' && <WarningIcon x={-nameHalfWidth - 6} y={nameY - 3} />}
      <text
        y={nameY}
        textAnchor="middle"
        fontSize="8.5"
        fontWeight="600"
        fill="hsl(var(--foreground))"
      >
        {body.name}
      </text>
      <text y={nameY + 9} textAnchor="middle" fontSize="6.5" fill="hsl(var(--muted-foreground))">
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
  onSelect?: (body: CelestialBody) => void;
}

export function BodyMarker({ body, placement, hitSize, onSelect }: BodyMarkerProps) {
  const isMoon = placement.parentBodyId !== null;
  const dotRadius = isMoon ? 3 : 5.5;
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
      aria-label={`${body.name}, ${body.type}, ${body.safety === 'unsafe' ? 'unsafe' : 'safe'}`}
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
      <circle
        r={dotRadius}
        fill={body.safety === 'unsafe' ? 'hsl(var(--destructive))' : 'hsl(var(--primary))'}
      />
      <BodyLabel body={body} dotRadius={dotRadius} />
    </g>
  );
}
