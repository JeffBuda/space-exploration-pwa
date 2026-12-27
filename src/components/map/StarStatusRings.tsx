import type { StarNode } from '@/engine/mapTypes';

/** A star on the picked contract's route: one stop of it, or the destination at its end. */
export type FocusRole = 'path' | 'destination';

export interface StarStatusRingsProps {
  node: StarNode;
  isCurrent: boolean;
  isInspected: boolean;
  /** The ship has left this system and is mid-lane: shown as a subtle "Departed" ring. */
  isDeparted?: boolean;
  /** The leg in flight ends here: shown as a locked destination ring. */
  isDestination?: boolean;
  /** Place on the route to the contract the player picked; its destination is the end of it. */
  focus?: FocusRole | null;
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

/** A Spaceport: a bright diamond around the star, so a port reads at a glance among plain stars. */
function SpaceportMark() {
  return (
    <path
      data-testid="spaceport-mark"
      d="M0 -12 L12 0 L0 12 L-12 0 Z"
      fill="hsl(var(--primary) / 0.22)"
      stroke="hsl(var(--primary))"
      strokeWidth="2.25"
      strokeLinejoin="round"
    />
  );
}

/** A star on the picked contract's route; its destination gets a wider, brighter ring. */
function FocusPathRing({ destination }: { destination: boolean }) {
  return (
    <circle
      data-testid={destination ? 'focus-destination-ring' : 'focus-path-ring'}
      r={destination ? 20 : 17}
      fill={destination ? 'hsl(var(--accent) / 0.2)' : 'none'}
      stroke="hsl(var(--accent))"
      strokeWidth={destination ? 3 : 2}
    />
  );
}

/** What the star itself is: a Spaceport diamond, and the dashed amber ring of an unscanned system. */
function NodeFlagMarks({ node, isCurrent }: Pick<StarStatusRingsProps, 'node' | 'isCurrent'>) {
  return (
    <>
      {node.hasSpaceport ? <SpaceportMark /> : null}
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
  focus = null,
}: StarStatusRingsProps) {
  return (
    <>
      {focus ? <FocusPathRing destination={focus === 'destination'} /> : null}
      {isCurrent ? <StationaryShipBeacon /> : null}
      {isDeparted ? <DepartedOriginRing /> : null}
      {isDestination ? <LockedDestinationRing /> : null}
      {isInspected ? (
        <circle
          data-testid="map-inspected-ring"
          r="17"
          fill="none"
          stroke="hsl(var(--primary))"
          strokeWidth="1.75"
        />
      ) : null}
      <NodeFlagMarks node={node} isCurrent={isCurrent} />
    </>
  );
}
