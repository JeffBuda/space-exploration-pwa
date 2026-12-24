import { useMemo } from 'react';
import { layoutSystemOrbits } from '@/engine/systemOrbitLayout';
import type { StarNode } from '@/engine/mapTypes';
import type { MapSystemDetail, StarMapDetail } from '@/lib/mapDetail';
import {
  BODY_LABEL_GAP_PX,
  PORT_BLOCK_TOP_PX,
  bodyRadiusPx,
  planExpansions,
  planReadouts,
  type PlannedSystem,
  type Viewport,
} from '@/lib/mapExpansionPlan';
import { nearestNeighbourLY } from '@/lib/mapLabelPlacement';
import type { MapProjection } from '@/lib/mapProjection';
import { READOUT_FONT_PX, bodyReadout, portReadout } from '@/lib/mapReadoutText';
import type { MapZoomTier } from '@/lib/mapZoomTier';
import { MapReadoutText } from './MapReadoutText';
import { SystemOrbits } from './SystemOrbits';

export interface SystemExpansionLayerProps {
  nodes: readonly StarNode[];
  detail: StarMapDetail;
  projection: MapProjection;
  zoom: number;
  tier: MapZoomTier;
  viewport: Viewport;
  /** Body the player picked for details; its ring lights up and the rest dim. */
  selectedBodyId?: string | null;
  /** Touch-target edge in screen px (>= 44); planets and ports are tappable from the system tier, moons at the deep tier. */
  hitSize?: number;
  /** Inspect-first: a tapped body opens its card; nothing about the game changes. */
  onBodyTap?: (systemId: string, bodyId: string) => void;
  onPortTap?: (systemId: string) => void;
}

/** Scanned systems expanded into star, planets and moons; deep zoom adds crisp element text. */
export function SystemExpansionLayer({
  nodes,
  detail,
  projection,
  zoom,
  tier,
  viewport,
  selectedBodyId,
  hitSize = 44,
  onBodyTap,
  onPortTap,
}: SystemExpansionLayerProps) {
  const layouts = useMemo(
    () =>
      Object.fromEntries(
        Object.values(detail.systems).map((system) => [
          system.systemId,
          layoutSystemOrbits(detail.originalSeed, system.bodies),
        ])
      ),
    [detail]
  );
  const nearestLY = useMemo(() => nearestNeighbourLY(nodes), [nodes]);
  const planned = planExpansions({
    nodes,
    systems: detail.systems,
    layouts,
    nearestLY,
    projection,
    zoom,
    viewport,
  });
  const deep = tier === 'deep';
  const readouts = deep ? planReadouts(planned, detail.systems, viewport) : new Set<string>();
  return (
    <g data-testid="system-expansion-layer" pointerEvents="none">
      {planned.map((system) => {
        const systemDetail = detail.systems[system.node.id];
        return (
          <g key={system.node.id}>
            <SystemOrbits
              planned={system}
              originalSeed={detail.originalSeed}
              bodies={systemDetail.bodies}
              detailed={deep}
              selectedBodyId={selectedBodyId}
            />
            {readouts.has(`port:${system.node.id}`) && systemDetail.port ? (
              <MapReadoutText
                block={portReadout(systemDetail.port)}
                testId={`port-readout-${system.node.id}`}
                x={system.center.x}
                y={system.center.y + PORT_BLOCK_TOP_PX + READOUT_FONT_PX}
              />
            ) : null}
            <BodyReadouts system={system} detail={systemDetail} readouts={readouts} />
            <SystemHitTargets
              system={system}
              detail={systemDetail}
              hitSize={hitSize}
              includeMoons={deep}
              onBodyTap={onBodyTap}
              onPortTap={onPortTap}
            />
          </g>
        );
      })}
    </g>
  );
}

function BodyReadouts({
  system,
  detail,
  readouts,
}: {
  system: PlannedSystem;
  detail: MapSystemDetail;
  readouts: ReadonlySet<string>;
}) {
  return system.layout.placements.map((placement) => {
    const body = detail.bodies.find((b) => b.id === placement.bodyId);
    if (!body || !readouts.has(`body:${body.id}`)) return null;
    const radius = bodyRadiusPx(body.kind === 'moon', system.unitPx);
    return (
      <MapReadoutText
        key={body.id}
        block={bodyReadout(body)}
        testId={`body-readout-${body.id}`}
        x={system.center.x + placement.x * system.unitPx}
        y={
          system.center.y +
          placement.y * system.unitPx +
          radius +
          BODY_LABEL_GAP_PX +
          READOUT_FONT_PX
        }
      />
    );
  });
}

interface SystemHitTargetsProps {
  system: PlannedSystem;
  detail: MapSystemDetail;
  hitSize: number;
  /** Moons sit too close together to tap before the deep tier. */
  includeMoons: boolean;
  onBodyTap?: (systemId: string, bodyId: string) => void;
  onPortTap?: (systemId: string) => void;
}

function HitRect({
  x,
  y,
  size,
  label,
  onTap,
}: {
  x: number;
  y: number;
  size: number;
  label: string;
  onTap: () => void;
}) {
  return (
    <g
      role="button"
      aria-label={label}
      pointerEvents="auto"
      className="cursor-pointer touch-none"
      onClick={(event) => {
        event.stopPropagation();
        onTap();
      }}
    >
      <rect
        x={x - size / 2}
        y={y - size / 2}
        width={size}
        height={size}
        fill="transparent"
        data-testid="map-hit-target"
      />
    </g>
  );
}

/** Screen-px touch targets over each body (moons last, so they win overlaps) and the port. */
function SystemHitTargets({
  system,
  detail,
  hitSize,
  includeMoons,
  onBodyTap,
  onPortTap,
}: SystemHitTargetsProps) {
  const placements = system.layout.placements
    .filter((placement) => includeMoons || placement.parentBodyId === null)
    .sort((a, b) => Number(a.parentBodyId !== null) - Number(b.parentBodyId !== null));
  const systemId = system.node.id;
  return (
    <>
      {onBodyTap
        ? placements.map((placement) => {
            const body = detail.bodies.find((b) => b.id === placement.bodyId);
            if (!body) return null;
            return (
              <HitRect
                key={body.id}
                x={system.center.x + placement.x * system.unitPx}
                y={system.center.y + placement.y * system.unitPx}
                size={hitSize}
                label={`Inspect ${body.name}`}
                onTap={() => onBodyTap(systemId, body.id)}
              />
            );
          })
        : null}
      {onPortTap && detail.port ? (
        <HitRect
          x={system.center.x}
          y={system.center.y + PORT_BLOCK_TOP_PX}
          size={hitSize}
          label={`Inspect ${system.node.name} Spaceport`}
          onTap={() => onPortTap(systemId)}
        />
      ) : null}
    </>
  );
}
