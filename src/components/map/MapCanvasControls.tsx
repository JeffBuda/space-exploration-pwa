import type { ReactNode } from 'react';
import type { MapInteractionMode } from '@/engine/mapTypes';
import type { ShipFocusStep } from '@/lib/shipFocus';
import { MapControlsBar } from './MapControlsBar';
import { MapSideRail } from './MapSideRail';

export interface MapCanvasControlsProps {
  /** Desktop: the controls are a bar above the map instead of a rail beside it. */
  unifiedInteraction?: boolean;
  /** Zoom and ship button float over the map instead (read-only maps). */
  floatingControls?: boolean;
  /** Hides the Edit / View switch. */
  readOnly?: boolean;
  mode: MapInteractionMode;
  onModeChange: (mode: MapInteractionMode) => void;
  locked?: boolean;
  sheetDocked?: boolean;
  toolbarInfo?: ReactNode;
  scale: number;
  minScale: number;
  shipFocusStep: ShipFocusStep;
  onFocusShip: () => void;
  onZoom: (factor: number) => void;
  onZoomTo: (scale: number) => void;
  onFitChart: () => void;
}

function usesSideRail({ unifiedInteraction, floatingControls }: MapCanvasControlsProps): boolean {
  return unifiedInteraction !== true && floatingControls !== true;
}

/** Desktop and floating maps: the controls in a bar above the stars. */
export function MapCanvasBar(props: MapCanvasControlsProps) {
  if (usesSideRail(props)) return null;
  return (
    <MapControlsBar
      floating={props.floatingControls}
      sheetDocked={props.sheetDocked}
      scale={props.scale}
      minScale={props.minScale}
      onZoom={props.onZoom}
      shipFocusStep={props.shipFocusStep}
      onFocusShip={props.onFocusShip}
      onFitChart={props.unifiedInteraction ? props.onFitChart : undefined}
      toolbarInfo={props.toolbarInfo}
    />
  );
}

/** Every other map: the controls in a column at the map's right edge. */
export function MapCanvasRail(props: MapCanvasControlsProps) {
  if (!usesSideRail(props)) return null;
  return (
    <MapSideRail
      mode={props.readOnly ? undefined : props.mode}
      onModeChange={props.onModeChange}
      locked={props.locked}
      shipFocusStep={props.shipFocusStep}
      onFocusShip={props.onFocusShip}
      scale={props.scale}
      minScale={props.minScale}
      onZoomTo={props.onZoomTo}
    />
  );
}
