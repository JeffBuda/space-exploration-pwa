import { lyToCanvasPx } from '@/engine/constants';
import { cn } from '@/lib/utils';
import { lookup } from '@/lib/records';
import { badgeSummaryOf, type MapBadge, type MapBadges } from '@/lib/mapBadges';
import { nodeTag, type MapNodeTag } from '@/lib/mapNodeTags';
import type { StarMapDetail } from '@/lib/mapDetail';
import { IDENTITY_PROJECTION, type MapProjection } from '@/lib/mapProjection';
import { useId, type MouseEvent as ReactMouseEvent } from 'react';
import type { ActiveTransitVisual, StarNode } from '@/engine/mapTypes';
import { MapGlyph } from './MapGlyph';
import { StarCoreCircle } from './StarCoreCircle';
import { StarNodeBadges } from './StarNodeBadges';
import { StarNodeLabel } from './StarNodeLabel';
import { StarStatusRings, type FocusRole } from './StarStatusRings';

export interface StarNodeLayerProps {
  nodes: readonly StarNode[];
  currentLocationId: string;
  activeRoute: readonly string[];
  inspectedNodeId: string | null;
  showLabels: boolean;
  /** Touch-target edge length in screen px (>= 44). It is never zoom-scaled. */
  hitSlopSize: number;
  onNodeTap: (nodeId: string) => void;
  /** Pointer or keyboard focus entered (id) or left (null) a star: a desktop preview of its telemetry. */
  onNodeHover?: (nodeId: string | null) => void;
  /** Ship mid-lane (moving), or null when parked at `currentLocationId`. */
  activeTransit: ActiveTransitVisual | null;
  /** Zoom-aware screen projection; defaults to the 1:1 identity. */
  projection?: MapProjection;
  /** Per-star tags from the app; when omitted each star falls back to PORT / unscanned. */
  nodeTags?: Readonly<Record<string, MapNodeTag>>;
  /** Scanned systems and their bodies; without it every star reads from its own node flags. */
  detail?: StarMapDetail;
  /** Stars on the picked contract's route, ship first and destination last. */
  focusNodeIds?: readonly string[];
  /** Per-star badges: deliveries due, colonies, hacked bots and a freighter to breach. */
  nodeBadges?: MapBadges;
}

interface StarNodeMarkerProps {
  node: StarNode;
  isCurrent: boolean;
  isSelected: boolean;
  isInspected: boolean;
  isDeparted: boolean;
  isDestination: boolean;
  focus: FocusRole | null;
  showLabels: boolean;
  hitSlopSize: number;
  projection: MapProjection;
  nodeTags: Readonly<Record<string, MapNodeTag>> | undefined;
  badges: readonly MapBadge[] | undefined;
  isDimmed: boolean;
  onNodeTap: (nodeId: string) => void;
  onNodeHover?: (nodeId: string | null) => void;
}

function ariaLabelFor(props: StarNodeMarkerProps): string {
  const flags = [
    props.isCurrent ? ' (Current Location)' : '',
    props.isDeparted ? ' (Departed)' : '',
    props.isDestination ? ' (Destination, locked)' : '',
  ];
  return `${props.node.name}${flags.join('')}`;
}

/** Barren systems fade back, but the ship, planned stops and the inspected star never do. */
function markerClass(props: StarNodeMarkerProps): string {
  const essential =
    props.isCurrent ||
    props.isSelected ||
    props.isInspected ||
    props.focus !== null ||
    props.badges !== undefined;
  return cn(
    'cursor-pointer touch-none transition-opacity',
    props.isDimmed && !essential && 'opacity-40',
    props.showLabels && props.isCurrent ? 'pointer-events-auto' : undefined
  );
}

/** One star: an unscaled touch target at the projected position, glyphs at a clamped size. */
function StarNodeMarker(props: StarNodeMarkerProps) {
  const {
    node,
    isCurrent,
    isSelected,
    isInspected,
    isDeparted,
    isDestination,
    projection,
    hitSlopSize,
  } = props;
  const at = projection.project({ x: lyToCanvasPx(node.x), y: lyToCanvasPx(node.y) });
  const tag = props.nodeTags
    ? (lookup(props.nodeTags, node.id) ?? null)
    : nodeTag(node, [], isCurrent);
  const descriptionId = useId();
  const summary = badgeSummaryOf(props.badges);
  const handleClick = (event: ReactMouseEvent<SVGGElement>) => {
    event.stopPropagation();
    props.onNodeTap(node.id);
  };
  return (
    <g
      transform={`translate(${at.x}, ${at.y})`}
      onClick={handleClick}
      onPointerEnter={() => props.onNodeHover?.(node.id)}
      onPointerLeave={() => props.onNodeHover?.(null)}
      onFocus={() => props.onNodeHover?.(node.id)}
      onBlur={() => props.onNodeHover?.(null)}
      data-spaceport={node.hasSpaceport}
      className={markerClass(props)}
      role="button"
      aria-label={ariaLabelFor(props)}
      aria-describedby={summary ? descriptionId : undefined}
    >
      {summary ? <desc id={descriptionId}>{summary}</desc> : null}
      {/* Screen-px >=44x44 invisible iOS thumb hitbox: zoom never shrinks or grows it. */}
      <rect
        x={-hitSlopSize / 2}
        y={-hitSlopSize / 2}
        width={hitSlopSize}
        height={hitSlopSize}
        fill="transparent"
      />
      <MapGlyph scale={projection.glyphScale}>
        <StarStatusRings
          node={node}
          isCurrent={isCurrent}
          isInspected={isInspected}
          isDeparted={isDeparted}
          isDestination={isDestination}
          focus={props.focus}
        />
        <StarCoreCircle node={node} isCurrent={isCurrent} isSelected={isSelected} />
        {props.badges ? <StarNodeBadges badges={props.badges} /> : null}
        {props.showLabels ? (
          <StarNodeLabel
            node={node}
            isCurrent={isCurrent}
            isSelected={isSelected}
            onFocusPath={props.focus !== null}
            tag={tag}
          />
        ) : null}
      </MapGlyph>
    </g>
  );
}

/** Where a star sits on the picked contract's route: on it, at its end, or off it. */
function focusRoleOf(focusNodeIds: readonly string[], nodeId: string): FocusRole | null {
  if (!focusNodeIds.includes(nodeId)) return null;
  return focusNodeIds.at(-1) === nodeId ? 'destination' : 'path';
}

/** A scanned system with nothing to mine fades back so worthwhile systems stand out. */
function isBarren(node: StarNode, detail: StarMapDetail | undefined): boolean {
  return detail !== undefined && lookup(detail.systems, node.id)?.hasMineable === false;
}

/** Without scan data a star keeps its own frontier flag; with it, unscanned means needs-scan. */
function withScanState(node: StarNode, detail: StarMapDetail | undefined): StarNode {
  if (!detail) return node;
  return { ...node, isFrontier: lookup(detail.systems, node.id) === undefined };
}

export function StarNodeLayer({
  nodes,
  currentLocationId,
  activeRoute,
  inspectedNodeId,
  showLabels,
  hitSlopSize,
  onNodeTap,
  onNodeHover,
  activeTransit,
  projection = IDENTITY_PROJECTION,
  nodeTags,
  detail,
  focusNodeIds = [],
  nodeBadges,
}: StarNodeLayerProps) {
  return (
    <>
      {nodes.map((node) => (
        <StarNodeMarker
          key={node.id}
          node={withScanState(node, detail)}
          // While flying, the TransitMarker is the ship; no system is "current".
          isCurrent={node.id === currentLocationId && activeTransit === null}
          isSelected={activeRoute.includes(node.id)}
          isInspected={node.id === inspectedNodeId}
          isDeparted={activeTransit?.fromNodeId === node.id}
          isDestination={activeTransit?.toNodeId === node.id}
          focus={focusRoleOf(focusNodeIds, node.id)}
          showLabels={showLabels}
          hitSlopSize={hitSlopSize}
          projection={projection}
          nodeTags={nodeTags}
          badges={nodeBadges ? lookup(nodeBadges, node.id) : undefined}
          isDimmed={isBarren(node, detail)}
          onNodeTap={onNodeTap}
          onNodeHover={onNodeHover}
        />
      ))}
    </>
  );
}
