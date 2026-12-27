import { useCallback, useState, type ReactNode } from 'react';
import { MapSelectionSheet } from '@/components/map/MapSelectionSheet';
import { StageStatusCard } from '@/components/map/MapStageParts';
import type { MapDockSlot, StarMapCanvasProps } from '@/components/map/StarMapCanvas';
import {
  bodySelection,
  selectedBodyId,
  selectedSystemId,
  systemSelection,
  type MapSelectionControl,
} from '@/lib/mapSelection';
import {
  stageSelectionViews,
  type DescribeSelection,
  type StageSelectionViews,
} from '@/lib/stageSelection';
import type { MapZoomTier } from '@/lib/mapZoomTier';
import type { ShipStatusView } from '@/lib/shipStatus';
import type { MapBadges } from '@/lib/mapBadges';

/**
 * The hub's dock mount and builder. It also learns whether the selection sheet holds the screen's
 * one primary button, so the dock's own call to action steps back to secondary.
 */
export interface StageDockSlot {
  readonly target: HTMLElement | null;
  readonly render: (tier: MapZoomTier, selectionHasAction: boolean) => ReactNode;
}

export interface StageCanvasInput {
  control: MapSelectionControl;
  describeSelection: DescribeSelection;
  dock?: StageDockSlot;
  frameSystemId?: string | null;
  shipStatus?: ShipStatusView | null;
  nodeBadges?: MapBadges;
  /** Desktop: a click also charts the course; a phone's sheet button does that instead. */
  onChartStar: (nodeId: string) => void;
  desktop: boolean;
  mapInert: boolean;
}

type SelectionCanvasProps = Pick<
  StarMapCanvasProps,
  | 'inspectedNodeId'
  | 'selectedBodyId'
  | 'onNodeTap'
  | 'onChartNode'
  | 'onBodyTap'
  | 'onPortTap'
  | 'onBackgroundTap'
  | 'onNodeHover'
  | 'revealOnSelect'
  | 'unifiedInteraction'
  | 'sheet'
  | 'overlay'
  | 'dock'
>;

/** The hub's dock builder, told whether the selection sheet already holds the one primary button. */
function withSelectionAction(
  dock: StageDockSlot | undefined,
  selectionHasAction: boolean
): MapDockSlot | undefined {
  return dock
    ? { target: dock.target, render: (tier) => dock.render(tier, selectionHasAction) }
    : undefined;
}

function useSelectionTaps(control: MapSelectionControl, frameSystemId?: string | null) {
  const { select } = control;
  const onNodeTap = useCallback((nodeId: string) => select(systemSelection(nodeId)), [select]);
  const onBodyTap = useCallback(
    (systemId: string, bodyId: string) =>
      select(
        systemId === frameSystemId ? bodySelection(systemId, bodyId) : systemSelection(systemId)
      ),
    [frameSystemId, select]
  );
  return { onNodeTap, onBodyTap };
}

/**
 * What the Star Map canvas needs from the stage's selection: which star or body is lit, how taps
 * and hovers change the selection, the phone's bottom sheet and the desktop's status card. The
 * `views` are the desktop's pinned and hovered cards, drawn beside the canvas.
 */
export function useStageCanvas(input: StageCanvasInput): {
  views: StageSelectionViews;
  canvas: SelectionCanvasProps;
} {
  const { control, desktop } = input;
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const taps = useSelectionTaps(control, input.frameSystemId);
  const views = stageSelectionViews({
    describe: input.describeSelection,
    selection: control.selection,
    hoveredId,
    desktop,
    mapInert: input.mapInert,
  });
  const selectionHasAction = (views.phone ?? views.pinned)?.action !== undefined;
  const canvas: SelectionCanvasProps = {
    inspectedNodeId: selectedSystemId(control.selection),
    selectedBodyId: selectedBodyId(control.selection),
    ...taps,
    onPortTap: taps.onNodeTap,
    onBackgroundTap: control.clear,
    onChartNode: desktop ? input.onChartStar : undefined,
    onNodeHover: desktop ? setHoveredId : undefined,
    revealOnSelect: !desktop,
    unifiedInteraction: desktop,
    dock: withSelectionAction(input.dock, selectionHasAction),
    overlay: desktop ? (
      <StageStatusCard status={input.shipStatus} nodeBadges={input.nodeBadges} />
    ) : undefined,
    sheet: views.phone ? <MapSelectionSheet view={views.phone} onClose={control.clear} /> : null,
  };
  return { views, canvas };
}
