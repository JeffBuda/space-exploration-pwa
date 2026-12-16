import { useMemo } from 'react';
import { layoutSystemOrbits } from '@/engine/systemOrbitLayout';
import type { StarNode } from '@/engine/mapTypes';
import type { MapSystemDetail, StarMapDetail } from '@/lib/mapDetail';
import {
  BODY_LABEL_GAP_PX,
  MAP_LAYOUT_RADIUS,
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
}

/** Scanned systems expanded into star, planets and moons; deep zoom adds crisp element text. */
export function SystemExpansionLayer({
  nodes,
  detail,
  projection,
  zoom,
  tier,
  viewport,
}: SystemExpansionLayerProps) {
  const layouts = useMemo(
    () =>
      Object.fromEntries(
        Object.values(detail.systems).map((system) => [
          system.systemId,
          layoutSystemOrbits(detail.originalSeed, system.bodies, MAP_LAYOUT_RADIUS),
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
