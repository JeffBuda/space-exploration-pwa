/**
 * Seeded cluster specs and node placement for the universe generator:
 * 5–7 clusters (cluster 0 anchored on Sol), centroids ringing Sol at
 * ~10–15x the baseline spacing, members expanded by a seeded 1.0–3.0x
 * spacing multiplier. Pure TypeScript — zero array mutations.
 */
import { createScopedRng, randomIntInclusive, type SeededRng } from './codexNaming';
import { DISCOVERY_CONSTANTS, enforceNonOverlappingCoordinates } from './starMapDiscovery';

export interface Coord {
  readonly x: number;
  readonly y: number;
}

export interface ClusterSpec {
  readonly id: number;
  readonly center: Coord;
  readonly spacingMultiplier: number; // 1.0 .. 3.0
  readonly memberCount: number;
}

export interface RawNodeDraft extends Coord {
  readonly id: string;
  readonly clusterId: number;
  readonly radialRing: number; // 0 = Sol, 1 = inner, 2 = mid, 3 = deep sector
}

/** Baseline intra-cluster spacing every pair of systems must respect (2.8 LY). */
export const BASE_INTRA_SPACING_LY = DISCOVERY_CONSTANTS.MIN_LAYOUT_SPACING_LY;
const MIN_CLUSTER_COUNT = 5;
const MAX_CLUSTER_COUNT = 7;
/** Nominal centroid distance from Sol as a multiple of the baseline spacing. */
const INTER_CLUSTER_FACTOR_MIN = 12;
const INTER_CLUSTER_FACTOR_SPAN = 2.5; // 12.0x–14.5x nominal, ±3% jitter stays inside 10x–15x
const GOLDEN_ANGLE = 2.399963229728653;
const MAX_PLACEMENT_ATTEMPTS = 120;
const SOL_ID = 'sol';

function roundOneDecimal(value: number): number {
  const rounded = Math.round(value * 10) / 10;
  return rounded === 0 ? 0 : rounded; // normalize -0 so coordinates survive JSON round-trips
}

export function distanceBetweenCoords(a: Coord, b: Coord): number {
  return roundOneDecimal(Math.hypot(a.x - b.x, a.y - b.y));
}

// ── 1. Cluster specs (5–7 clusters, 10–15x inter-cluster spacing) ────────────

/**
 * Partitions `totalSystems` into 5–7 seeded clusters. Cluster 0 is centered on
 * Sol; the remaining centroids ring Sol at 10–15x the baseline spacing with a
 * seeded per-cluster spacing multiplier of 1.0–3.0x.
 */
export function buildClusterSpecs(
  originalSeed: string,
  totalSystems: number
): readonly ClusterSpec[] {
  const rng = createScopedRng(`${originalSeed}::cluster-specs`);
  const clusterCount = randomIntInclusive(rng, MIN_CLUSTER_COUNT, MAX_CLUSTER_COUNT);
  const interClusterFactor = INTER_CLUSTER_FACTOR_MIN + rng() * INTER_CLUSTER_FACTOR_SPAN;
  const baseAngle = rng() * Math.PI * 2;

  const centers: readonly { readonly id: number; readonly center: Coord }[] = Array.from(
    { length: clusterCount },
    (_, idx) => {
      if (idx === 0) return { id: 0, center: { x: 0, y: 0 } };
      const sectorAngle = baseAngle + (idx / clusterCount) * Math.PI * 2 + (rng() - 0.5) * 0.08;
      const radialJitter = 0.97 + rng() * 0.06;
      const dist = BASE_INTRA_SPACING_LY * interClusterFactor * radialJitter;
      return {
        id: idx,
        center: {
          x: roundOneDecimal(Math.cos(sectorAngle) * dist),
          y: roundOneDecimal(Math.sin(sectorAngle) * dist),
        },
      };
    }
  );

  const remainingSystems = Math.max(0, totalSystems - 1);
  const baseCount = Math.floor(remainingSystems / clusterCount);
  const remainder = remainingSystems % clusterCount;

  return centers.map((entry, idx) => ({
    id: entry.id,
    center: entry.center,
    spacingMultiplier: roundOneDecimal(1 + rng() * 2),
    memberCount: baseCount + (idx < remainder ? 1 : 0) + (idx === 0 ? 1 : 0),
  }));
}

// ── 2. Node placement within clusters (1–3x expanded spacing) ────────────────

export function radialRingForPosition(coord: Coord): number {
  const distFromSol = Math.hypot(coord.x, coord.y);
  return distFromSol < 14 ? 1 : distFromSol < 30 ? 2 : 3;
}

function placeClusterMember(
  rng: SeededRng,
  cluster: ClusterSpec,
  memberSlot: number,
  nodeIndex: number,
  placed: readonly RawNodeDraft[]
): RawNodeDraft {
  if (nodeIndex === 0) return { id: SOL_ID, x: 0, y: 0, clusterId: 0, radialRing: 0 };

  const minSpacing = BASE_INTRA_SPACING_LY * cluster.spacingMultiplier;
  const spreadRadius = Math.max(
    minSpacing * 1.4,
    Math.sqrt(Math.max(1, cluster.memberCount)) * minSpacing * 0.72
  );
  const radialFactor = Math.min(1, (memberSlot + 0.5) / Math.max(1, cluster.memberCount));

  // Cluster 0's first member anchors Sol's starter horizon: keep it within
  // Recon probe range (10 LY) even when the cluster's spacing multiplier is 3x.
  const slotRadius =
    cluster.id === 0 && memberSlot === 1
      ? minSpacing * 1.15
      : spreadRadius * (0.35 + 0.65 * Math.sqrt(radialFactor));

  let bestCoord: Coord = { x: cluster.center.x, y: cluster.center.y };
  let bestClearance = -Number.POSITIVE_INFINITY;
  for (let attempt = 0; attempt < MAX_PLACEMENT_ATTEMPTS; attempt++) {
    const angle = memberSlot * GOLDEN_ANGLE + attempt * 0.55 + rng() * 0.35;
    const radius = slotRadius + attempt * minSpacing * 0.3;
    const candidate: Coord = {
      x: roundOneDecimal(cluster.center.x + Math.cos(angle) * radius),
      y: roundOneDecimal(cluster.center.y + Math.sin(angle) * radius),
    };
    const clearance = placed.reduce<number>((minClearance, existing) => {
      const required = existing.clusterId === cluster.id ? minSpacing : BASE_INTRA_SPACING_LY;
      return Math.min(minClearance, distanceBetweenCoords(existing, candidate) - required);
    }, Number.POSITIVE_INFINITY);
    if (clearance > bestClearance) {
      bestCoord = candidate;
      bestClearance = clearance;
    }
    if (clearance >= 0) break;
  }

  return {
    id: `sys-${String(nodeIndex).padStart(3, '0')}`,
    x: bestCoord.x,
    y: bestCoord.y,
    clusterId: cluster.id,
    radialRing: radialRingForPosition(bestCoord),
  };
}

/**
 * Generates deterministic, non-overlapping star system coordinates grouped
 * into seeded clusters around Sol. A final relaxation pass guarantees every
 * pair is at least `MIN_LAYOUT_SPACING_LY` apart.
 */
export function generateNodeCoordinates(
  originalSeed: string,
  totalSystems: number
): readonly RawNodeDraft[] {
  const rng = createScopedRng(`${originalSeed}::clustered-coords`);
  const clusters = buildClusterSpecs(originalSeed, totalSystems);
  const slots = clusters.flatMap((cluster) =>
    Array.from({ length: cluster.memberCount }, (_, memberIdx) => ({ cluster, memberIdx }))
  );
  const placed = slots.reduce<readonly RawNodeDraft[]>(
    (acc, slot, globalIdx) => [
      ...acc,
      placeClusterMember(rng, slot.cluster, slot.memberIdx, globalIdx, acc),
    ],
    []
  );
  const spaced = enforceNonOverlappingCoordinates(
    Object.fromEntries(placed.map((draft) => [draft.id, draft]))
  );
  return placed.map((draft) => spaced[draft.id]);
}
