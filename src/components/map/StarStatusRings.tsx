import type { StarNode } from '@/engine/mapTypes';

export interface StarStatusRingsProps {
  node: StarNode;
  isCurrent: boolean;
  isInspected: boolean;
  /** The ship has left this system and is mid-lane: shown as a subtle "Departed" ring. */
  isDeparted?: boolean;
  /** The leg in flight ends here: shown as a locked destination ring. */
  isDestination?: boolean;
}

/** Parked ship: pulsing emerald halo plus a docked/orbiting beacon ring. */
function StationaryShipBeacon() {
  return (
    <g data-testid="ship-stationary-indicator">
      <circle
        r="18"
        fill="hsl(var(--color-success))"
        opacity="0.22"
        className="animate-ship-pulse"
      />
      <circle
        r="13"
        fill="none"
        stroke="hsl(var(--color-success))"
        strokeWidth="1.5"
        strokeOpacity="0.9"
      />
    </g>
  );
}

/** Origin of the active leg: dashed muted ring, no pulse. */
function DepartedOriginRing() {
  return (
    <circle
      data-testid="departed-origin-ring"
      r="15"
      fill="none"
      stroke="hsl(var(--muted-foreground))"
      strokeWidth="1.25"
      strokeOpacity="0.7"
      strokeDasharray="2 3"
    />
  );
}

/** Destination of the leg in flight: a solid primary ring. It stays put until the ship arrives. */
function LockedDestinationRing() {
  return (
    <circle
      data-testid="locked-destination-ring"
      r="16"
      fill="none"
      stroke="hsl(var(--primary))"
      strokeWidth="1.5"
    />
  );
}

/**
 * Renders aura / inspection / spaceport / frontier rings around a star.
 * `node.isFrontier` means "known but neither visited nor scanned": a dashed amber
 * ring marks such systems. The current system never shows it. `isCurrent` means the ship is
 * parked here (not mid-lane).
 */
export function StarStatusRings({
  node,
  isCurrent,
  isInspected,
  isDeparted = false,
  isDestination = false,
}: StarStatusRingsProps) {
  return (
    <>
      {isCurrent ? <StationaryShipBeacon /> : null}
      {isDeparted ? <DepartedOriginRing /> : null}
      {isDestination ? <LockedDestinationRing /> : null}
      {isInspected ? (
        <circle r="17" fill="none" stroke="hsl(var(--primary))" strokeWidth="1.75" />
      ) : null}
      {node.hasSpaceport ? (
        <circle
          r="11"
          fill="none"
          stroke="hsl(var(--primary))"
          strokeWidth="1.25"
          strokeOpacity="0.85"
        />
      ) : null}
      {node.isFrontier && !isCurrent ? (
        <circle
          r="13.5"
          fill="none"
          stroke="hsl(var(--color-warning))"
          strokeWidth="1.5"
          strokeDasharray="3 2"
        />
      ) : null}
    </>
  );
}
