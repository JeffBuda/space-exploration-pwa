import { Orbit } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SHEET_GUTTER_CLASS } from '@/lib/sheetDock';
import { ActionButton } from '@/components/elements/ActionButton';
import { FLOATING_SURFACE_CLASS } from '@/lib/floatingSurface';
import type { PyBotPillControl, PyBotPillView } from '@/lib/pybotView';
import type { MapInteractionMode } from '@/engine/mapTypes';
import type { ReactNode } from 'react';
import { PyBotStatusPill } from './PyBotStatusPill';
import { MapModeSwitcher } from './MapModeSwitcher';
import { RecenterButton } from './RecenterButton';
import { ZoomControls } from './ZoomControls';

/** The AutoPylot status pill floating over the viewport top, or nothing when idle. */
export function PyBotOverlay({
  pybot,
  onPyBotAction,
}: {
  pybot?: PyBotPillView | null;
  onPyBotAction?: (control: PyBotPillControl) => void;
}) {
  const showPy = pybot !== null && pybot !== undefined && onPyBotAction !== undefined;
  if (!showPy) return null;
  return (
    <div className="pointer-events-none absolute inset-x-2 top-2 z-10 flex flex-col gap-1.5">
      <PyBotStatusPill view={pybot} onAction={onPyBotAction} />
    </div>
  );
}

export interface MapControlsBarProps {
  floating?: boolean;
  /** The Edit Route / Inspect switch; omitted on read-only maps. */
  mode?: MapInteractionMode;
  onModeChange?: (mode: MapInteractionMode) => void;
  locked?: boolean;
  /** A sheet is docked over the right edge: keep the controls to its left. */
  sheetDocked?: boolean;
  scale: number;
  onZoom: (factor: number) => void;
  onRecenter: () => void;
  onInspectSystem: () => void;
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

/** Top bar: the mode switch (editable maps) with zoom and re-center. Floats over the map when `floating`. */
export function MapControlsBar({
  floating = false,
  mode,
  onModeChange,
  locked = false,
  sheetDocked = false,
  scale,
  onZoom,
  onRecenter,
  onInspectSystem,
  toolbarInfo,
}: MapControlsBarProps) {
  if (floating) {
    return (
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-end p-2">
        <div className="pointer-events-auto flex items-center gap-1.5">
          <ZoomControls floating scale={scale} onZoom={onZoom} />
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        {mode && onModeChange ? (
          <MapModeSwitcher mode={mode} onModeChange={onModeChange} locked={locked} />
        ) : null}
        {toolbarInfo}
        <div className="ml-auto flex items-center gap-1.5">
          <ZoomControls scale={scale} onZoom={onZoom} />
          <InspectSystemButton floating={false} onClick={onInspectSystem} />
          <RecenterButton onClick={onRecenter} />
        </div>
      </div>
    </div>
  );
}
