import { StatusBadge } from '@/components/elements/StatusBadge';

export interface TransitReadoutView {
  /** Display name of the hop's target system. */
  toName: string;
  energyCost: number;
  /** Time left on this leg, `2:57`. */
  arrivesIn: string;
  /** Wall-clock arrival time, e.g. `7:42 PM`. */
  arrivalClock: string;
}

/** Room (map px) the readout may take; longer system names wrap inside it. */
const READOUT_WIDTH = 176;
const READOUT_HEIGHT = 74;
/** Offset (map px) below the ship so it clears the chevron's halo. */
const READOUT_OFFSET_Y = 20;

/**
 * The warp countdown, drawn upright under the moving ship: where it is going, the time left, the
 * arrival clock and the energy the leg costs. It lives in the map so the stars stay uncovered.
 */
export function TransitReadout({
  toName,
  energyCost,
  arrivesIn,
  arrivalClock,
}: TransitReadoutView) {
  return (
    <foreignObject
      x={-READOUT_WIDTH / 2}
      y={READOUT_OFFSET_Y}
      width={READOUT_WIDTH}
      height={READOUT_HEIGHT}
      overflow="visible"
    >
      <div className="flex justify-center">
        <div
          data-testid="transit-info"
          className="flex w-fit max-w-full flex-col items-center gap-0.5 rounded-lg border border-border bg-background/85 px-2 py-1 text-center"
        >
          <p className="text-label tracking-wide text-muted-foreground uppercase">
            Warp to {toName}
          </p>
          <p className="font-mono text-body font-bold text-primary">Arrives in {arrivesIn}</p>
          <p className="flex items-center gap-1.5 text-label text-secondary-foreground">
            <span>Around {arrivalClock}</span>
            <StatusBadge tone="neutral" compact>
              {energyCost} EN
            </StatusBadge>
          </p>
        </div>
      </div>
    </foreignObject>
  );
}
