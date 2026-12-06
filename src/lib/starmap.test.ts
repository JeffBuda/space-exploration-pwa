import { describe, it, expect } from 'vitest';
import {
  STAR_CLUSTER,
  ROUTE_EDGES,
  getStarNode,
  getStarName,
  findEdgeBetween,
  buildRouteHops,
  type StarNode,
  type RouteEdge,
  type RouteHop,
} from './starmap';

describe('starmap', () => {
  describe('STAR_CLUSTER', () => {
    it('contains 7 star systems', () => {
      expect(STAR_CLUSTER).toHaveLength(7);
    });

    it('includes Sol as the starting system', () => {
      const sol = STAR_CLUSTER.find((n) => n.id === 'sol');
      expect(sol).toBeDefined();
      if (sol) {
        expect(sol.name).toBe('Sol');
        expect(sol.hasSpaceport).toBe(true);
        expect(sol.status).toBe('current');
      }
    });

    it('includes Proxima Centauri with spaceport', () => {
      const proxima = STAR_CLUSTER.find((n) => n.id === 'proxima');
      expect(proxima).toBeDefined();
      if (proxima) {
        expect(proxima.name).toBe('Proxima Centauri');
        expect(proxima.hasSpaceport).toBe(true);
        expect(proxima.status).toBe('discovered');
      }
    });

    it('includes unknown systems without spaceports', () => {
      const unknownSystems = STAR_CLUSTER.filter((n) => n.status === 'unknown');
      expect(unknownSystems.length).toBeGreaterThan(0);
      unknownSystems.forEach((sys) => {
        expect(sys.hasSpaceport).toBe(false);
      });
    });

    it('all systems have position coordinates', () => {
      STAR_CLUSTER.forEach((sys) => {
        expect(typeof sys.x).toBe('number');
        expect(typeof sys.y).toBe('number');
        expect(sys.x).toBeGreaterThanOrEqual(0);
        expect(sys.x).toBeLessThanOrEqual(100);
        expect(sys.y).toBeGreaterThanOrEqual(0);
        expect(sys.y).toBeLessThanOrEqual(100);
      });
    });

    it('all systems have bodyCount and resourceHints', () => {
      STAR_CLUSTER.forEach((sys) => {
        expect(typeof sys.bodyCount).toBe('number');
        expect(sys.bodyCount).toBeGreaterThanOrEqual(0);
        expect(Array.isArray(sys.resourceHints)).toBe(true);
      });
    });
  });

  describe('ROUTE_EDGES', () => {
    it('contains 10 route edges', () => {
      expect(ROUTE_EDGES).toHaveLength(10);
    });

    it('each edge has required properties', () => {
      ROUTE_EDGES.forEach((edge) => {
        expect(edge.id).toBeDefined();
        expect(edge.sourceId).toBeDefined();
        expect(edge.targetId).toBeDefined();
        expect(typeof edge.distanceLY).toBe('number');
        expect(typeof edge.travelSeconds).toBe('number');
        expect(typeof edge.energyCost).toBe('number');
        expect(edge.distanceLY).toBeGreaterThan(0);
        expect(edge.travelSeconds).toBeGreaterThan(0);
        expect(edge.energyCost).toBeGreaterThan(0);
      });
    });

    it('edge ids follow source-target pattern', () => {
      ROUTE_EDGES.forEach((edge) => {
        const expectedId = `${edge.sourceId}-${edge.targetId}`;
        expect(edge.id).toBe(expectedId);
      });
    });

    it('connects known star systems', () => {
      const systemIds = new Set(STAR_CLUSTER.map((s) => s.id));
      ROUTE_EDGES.forEach((edge) => {
        expect(systemIds.has(edge.sourceId)).toBe(true);
        expect(systemIds.has(edge.targetId)).toBe(true);
      });
    });
  });

  describe('getStarNode', () => {
    it('returns star node for valid id', () => {
      const node = getStarNode('sol');
      expect(node).toBeDefined();
      if (node) {
        expect(node.id).toBe('sol');
      }
    });

    it('returns undefined for invalid id', () => {
      const node = getStarNode('invalid-id');
      expect(node).toBeUndefined();
    });
  });

  describe('getStarName', () => {
    it('returns star name for valid id', () => {
      const name = getStarName('proxima');
      expect(name).toBe('Proxima Centauri');
    });

    it('returns id for invalid id', () => {
      const name = getStarName('invalid-id');
      expect(name).toBe('invalid-id');
    });
  });

  describe('findEdgeBetween', () => {
    it('finds edge between directly connected systems', () => {
      const edge = findEdgeBetween('sol', 'proxima');
      expect(edge).toBeDefined();
      if (edge) {
        expect(edge.sourceId).toBe('sol');
        expect(edge.targetId).toBe('proxima');
      }
    });

    it('finds edge regardless of order', () => {
      const edge1 = findEdgeBetween('sol', 'proxima');
      const edge2 = findEdgeBetween('proxima', 'sol');
      expect(edge1).toEqual(edge2);
    });

    it('returns undefined for non-connected systems', () => {
      const edge = findEdgeBetween('sol', 'cygnus');
      expect(edge).toBeUndefined();
    });

    it('returns undefined for invalid system ids', () => {
      const edge = findEdgeBetween('invalid', 'sol');
      expect(edge).toBeUndefined();
    });
  });

  describe('buildRouteHops', () => {
    it('builds hops for valid route', () => {
      const route = ['sol', 'proxima', 'tauceti'];
      const hops = buildRouteHops(route);
      expect(hops).toHaveLength(2);
      expect(hops[0].fromId).toBe('sol');
      expect(hops[0].toId).toBe('proxima');
      expect(hops[1].fromId).toBe('proxima');
      expect(hops[1].toId).toBe('tauceti');
    });

    it('includes edge data in hops', () => {
      const route = ['sol', 'proxima'];
      const hops = buildRouteHops(route);
      expect(hops[0].edge).toBeDefined();
      expect(hops[0].distanceLY).toBe(4.2);
      expect(hops[0].travelSeconds).toBe(126);
      expect(hops[0].energyCost).toBe(42);
    });

    it('returns empty array for route with missing edge', () => {
      const route = ['sol', 'cygnus']; // No direct connection
      const hops = buildRouteHops(route);
      expect(hops).toEqual([]);
    });

    it('returns empty array for single system route', () => {
      const route = ['sol'];
      const hops = buildRouteHops(route);
      expect(hops).toEqual([]);
    });

    it('returns empty array for empty route', () => {
      const route: string[] = [];
      const hops = buildRouteHops(route);
      expect(hops).toEqual([]);
    });

    it('handles longer routes correctly', () => {
      const route = ['sol', 'epsilon', 'kepler', 'barnard'];
      const hops = buildRouteHops(route);
      expect(hops).toHaveLength(3);
      expect(hops[0].fromId).toBe('sol');
      expect(hops[0].toId).toBe('epsilon');
      expect(hops[1].fromId).toBe('epsilon');
      expect(hops[1].toId).toBe('kepler');
      expect(hops[2].fromId).toBe('kepler');
      expect(hops[2].toId).toBe('barnard');
    });
  });

  describe('type exports', () => {
    it('exports StarNode type', () => {
      const node: StarNode = {
        id: 'test',
        name: 'Test',
        x: 50,
        y: 50,
        status: 'discovered',
        hasSpaceport: false,
        bodyCount: 3,
        resourceHints: ['H', 'He'],
      };
      expect(node.id).toBe('test');
    });

    it('exports RouteEdge type', () => {
      const edge: RouteEdge = {
        id: 'a-b',
        sourceId: 'a',
        targetId: 'b',
        distanceLY: 5,
        travelSeconds: 100,
        energyCost: 50,
      };
      expect(edge.distanceLY).toBe(5);
    });

    it('exports RouteHop type', () => {
      const hop: RouteHop = {
        fromId: 'a',
        toId: 'b',
        edge: {
          id: 'a-b',
          sourceId: 'a',
          targetId: 'b',
          distanceLY: 5,
          travelSeconds: 100,
          energyCost: 50,
        },
        distanceLY: 5,
        travelSeconds: 100,
        energyCost: 50,
      };
      expect(hop.fromId).toBe('a');
    });
  });
});
