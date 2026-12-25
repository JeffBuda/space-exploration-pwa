import { Maximize, Orbit } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SHEET_GUTTER_CLASS } from '@/lib/sheetDock';
import { ActionButton } from '@/components/elements/ActionButton';
import { FLOATING_SURFACE_CLASS } from '@/lib/floatingSurface';
import type { MapInteractionMode } from '@/engine/mapTypes';
import type { ReactNode } from 'react';
import { MapModeSwitcher } from './MapModeSwitcher';
import { RecenterButton } from './RecenterButton';
import { ZoomControls } from './ZoomControls';

export interface MapControlsBarProps {
  floating?: boolean;
  /** The Edit / View switch; omitted on read-only maps. */
  mode?: MapInteractionMode;
  onModeChange?: (mode: MapInteractionMode) => void;
  locked?: boolean;
  /** A sheet is docked over the right edge: keep the controls to its left. */
  sheetDocked?: boolean;
  scale: number;
  /** Lowest zoom the map allows; the zoom-out button disables there. */
  minScale?: number;
  onZoom: (factor: number) => void;
  onRecenter: () => void;
  onInspectSystem: () => void;
  /** Desktop: zoom out to every known star; the control is absent when omitted. */
  onFitChart?: () => void;
  /** Shown right of the mode switch (the desktop in-transit countdown). */
  toolbarInfo?: ReactNode;
}

/** One tap from any zoom to the ship's system at the deep tier, where its bodies and moons are tappable. */
function InspectSystemButton({ onClick, floating }: { onClick: () => void; floating: boolean }) {
  return (
    <ActionButton
      variant="outline"
      size="icon"
      aria-label="Zoom to system orbit"
      className={floating ? FLOATING_SURFACE_CLASS : undefined}
      onClick={onClick}
    >
      <Orbit aria-hidden className="size-5" />
    </ActionButton>
  );
}

function FitChartButton({ onClick }: { onClick: () => void }) {
  return (
    <ActionButton variant="outline" size="icon" aria-label="Show whole chart" onClick={onClick}>
      <Maximize aria-hidden className="size-5" />
    </ActionButton>
  );
}

/** Top bar: the mode switch (editable maps) with zoom and re-center. Floats over the map when `floating`. */
export function MapControlsBar({
  floating = false,
  mode,
  onModeChange,
  locked = false,
  sheetDocked = false,
  scale,
  minScale,
  onZoom,
  onRecenter,
  onInspectSystem,
  onFitChart,
  toolbarInfo,
}: MapControlsBarProps) {
  if (floating) {
    return (
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-end p-2">
        <div className="pointer-events-auto flex items-center gap-1.5">
          <ZoomControls floating scale={scale} minScale={minScale} onZoom={onZoom} />
          <InspectSystemButton floating onClick={onInspectSystem} />
          <RecenterButton floating onClick={onRecenter} />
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
        {mode && onModeChange ? (
          <MapModeSwitcher mode={mode} onModeChange={onModeChange} locked={locked} />
        ) : null}
        {toolbarInfo}
        <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
          <ZoomControls scale={scale} minScale={minScale} onZoom={onZoom} />
          {onFitChart ? <FitChartButton onClick={onFitChart} /> : null}
          <InspectSystemButton floating={false} onClick={onInspectSystem} />
          <RecenterButton onClick={onRecenter} />
        </div>
      </div>
    </div>
  );
}
