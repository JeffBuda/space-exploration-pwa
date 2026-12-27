import type { ReactNode } from 'react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';

export type CompassDirection = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';

export interface CompassPadProps {
  value: CompassDirection;
  onChange: (direction: CompassDirection) => void;
  /** Directions with a real lane: each gets a dot, the rest stay pickable. */
  marked?: readonly CompassDirection[];
  /** The middle cell: what the headings are measured from, such as the ship. */
  centre?: ReactNode;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

const NAMES: Readonly<Record<CompassDirection, string>> = {
  N: 'North',
  NE: 'Northeast',
  E: 'East',
  SE: 'Southeast',
  S: 'South',
  SW: 'Southwest',
  W: 'West',
  NW: 'Northwest',
};

/** The grid in reading order; `null` is the centre cell. */
const LAYOUT: readonly (CompassDirection | null)[] = [
  'NW',
  'N',
  'NE',
  'W',
  null,
  'E',
  'SW',
  'S',
  'SE',
];

const CELL = 'relative h-11 w-11 min-h-[44px] min-w-[44px]';

function CompassCell({
  direction,
  marked,
  disabled,
}: {
  direction: CompassDirection;
  marked: boolean;
  disabled: boolean;
}) {
  return (
    <ToggleGroupItem
      value={direction}
      disabled={disabled}
      aria-label={marked ? `${NAMES[direction]}, lane ahead` : NAMES[direction]}
      className={cn(CELL, 'border border-border text-xs')}
    >
      {direction}
      {marked ? (
        <span
          aria-hidden="true"
          data-testid="compass-lane-dot"
          className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-success"
        />
      ) : null}
    </ToggleGroupItem>
  );
}

/**
 * CompassPad — eight heading buttons laid out as the compass they name: north on top, east on
 * the right. The centre cell shows what the headings are measured from. One heading is picked at
 * a time; a dot marks the headings that have a lane to fly.
 */
export function CompassPad({
  value,
  onChange,
  marked = [],
  centre,
  disabled = false,
  ariaLabel = 'Heading',
  className,
}: CompassPadProps) {
  return (
    <ToggleGroup
      type="single"
      value={value}
      onValueChange={(next) => {
        if (next in NAMES) onChange(next as CompassDirection);
      }}
      aria-label={ariaLabel}
      className={cn('mx-auto grid w-fit grid-cols-3 gap-1', className)}
    >
      {LAYOUT.map((direction) =>
        direction === null ? (
          <span
            key="centre"
            aria-hidden="true"
            className={cn(CELL, 'grid place-items-center text-muted-foreground')}
          >
            {centre}
          </span>
        ) : (
          <CompassCell
            key={direction}
            direction={direction}
            marked={marked.includes(direction)}
            disabled={disabled}
          />
        )
      )}
    </ToggleGroup>
  );
}
