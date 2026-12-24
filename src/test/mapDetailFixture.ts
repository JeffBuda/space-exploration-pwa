import { buildSectorBackdrop } from '@/engine/sectorBackdrop';
import type { MapBodyDetail, MapSystemDetail, StarMapDetail } from '@/lib/mapDetail';

/** Vitest-only builders for Star Map zoom-tier detail. */
export function bodyDetail(
  extra: Partial<MapBodyDetail> & Pick<MapBodyDetail, 'id'>
): MapBodyDetail {
  return {
    name: extra.id.toUpperCase(),
    kind: 'planet',
    parentBodyId: null,
    scanned: true,
    unsafe: false,
    elements: [],
    colony: null,
    ...extra,
  };
}

export function systemDetail(
  systemId: string,
  bodies: readonly MapBodyDetail[],
  extra: Partial<MapSystemDetail> = {}
): MapSystemDetail {
  return {
    systemId,
    bodies,
    hasMineable: bodies.some((body) => body.elements.length > 0),
    port: null,
    ...extra,
  };
}

export function starMapDetail(
  systems: readonly MapSystemDetail[],
  contractEdgeIds: readonly string[] = []
): StarMapDetail {
  return {
    originalSeed: 'tier-seed',
    backdrop: buildSectorBackdrop('tier-seed'),
    systems: Object.fromEntries(systems.map((system) => [system.systemId, system])),
    contractEdgeIds,
  };
}

/** A system with a planet, its moon, an unsafe planet and one barren planet, a port with stock. */
export function richSystem(systemId: string): MapSystemDetail {
  return systemDetail(
    systemId,
    [
      bodyDetail({
        id: `${systemId}-a`,
        name: 'Aster',
        elements: [
          { symbol: 'Fe', knowledge: 'held' },
          { symbol: 'Au', knowledge: 'discovered' },
          { symbol: 'Xe', knowledge: 'undiscovered' },
        ],
      }),
      bodyDetail({
        id: `${systemId}-a1`,
        name: 'Aster I',
        kind: 'moon',
        parentBodyId: `${systemId}-a`,
        elements: [{ symbol: 'Ti', knowledge: 'discovered' }],
      }),
      bodyDetail({ id: `${systemId}-b`, name: 'Brine', unsafe: true }),
      bodyDetail({ id: `${systemId}-c`, name: 'Cinder', scanned: false }),
    ],
    {
      port: {
        elements: [
          { symbol: 'Fe', knowledge: 'held', bid: 14 },
          { symbol: 'Au', knowledge: 'discovered', bid: 90 },
        ],
        hiddenCount: 3,
      },
    }
  );
}
