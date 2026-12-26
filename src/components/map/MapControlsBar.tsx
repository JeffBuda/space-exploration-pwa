import { Maximize } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SHEET_GUTTER_CLASS } from '@/lib/sheetDock';
import { ActionButton } from '@/components/elements/ActionButton';
import type { ReactNode } from 'react';
import type { ShipFocusStep } from '@/lib/shipFocus';
import { ShipFocusButton } from './ShipFocusButton';
import { ZoomControls } from './ZoomControls';

export interface MapControlsBarProps {
  floating?: boolean;
  /** A sheet is docked over the right edge: keep the controls to its left. */
  sheetDocked?: boolean;
  scale: number;
  /** Lowest zoom the map allows; the zoom-out button disables there. */
  minScale?: number;
  onZoom: (factor: number) => void;
  /** What the single ship button does next, and how it does it. */
  shipFocusStep: ShipFocusStep;
  onFocusShip: () => void;
  /** Desktop: zoom out to every known star; the control is absent when omitted. */
  onFitChart?: () => void;
  /** Shown at the left of the bar (the desktop in-transit countdown). */
  toolbarInfo?: ReactNode;
}

function FitChartButton({ onClick }: { onClick: () => void }) {
  return (
    <ActionButton variant="outline" size="icon" aria-label="Show whole chart" onClick={onClick}>
      <Maximize aria-hidden className="size-5" />
    </ActionButton>
  );
}

/** Top bar of the desktop map: zoom, show-whole-chart and the ship button. Floats over the map when `floating`. */
export function MapControlsBar({
  floating = false,
  sheetDocked = false,
  scale,
  minScale,
  onZoom,
  shipFocusStep,
  onFocusShip,
  onFitChart,
  toolbarInfo,
}: MapControlsBarProps) {
  if (floating) {
    return (
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-end p-2">
        <div className="pointer-events-auto flex items-center gap-1.5">
          <ZoomControls floating scale={scale} minScale={minScale} onZoom={onZoom} />
          <ShipFocusButton floating step={shipFocusStep} onPress={onFocusShip} />
        </div>
      </div>
    );
  }
  return (
    <div
      className={cn(
        'flex shrink-0 flex-col gap-1.5 border-b border-border px-2 py-1.5',
        sheetDocked && SHEET_GUTTER_CLASS
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-1 min-[360px]:flex-nowrap sm:flex-wrap sm:gap-2">
        {toolbarInfo}
        <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
          <ZoomControls scale={scale} minScale={minScale} onZoom={onZoom} />
          {onFitChart ? <FitChartButton onClick={onFitChart} /> : null}
          <ShipFocusButton step={shipFocusStep} onPress={onFocusShip} />
        </div>
      </div>
    </div>
  );
}
