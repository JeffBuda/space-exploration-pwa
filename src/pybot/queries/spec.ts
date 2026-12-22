import { lookup } from '../../lib/records';

/** One native query (API.md section 3). Every parameter is a str; `cost` is what the query charges (LANGUAGE.md section 8). */
export interface QuerySpec {
  readonly params: readonly string[];
  readonly cost: number;
}

const QUERY_SPECS: Readonly<Record<string, QuerySpec>> = Object.freeze({
  route_cost: { params: ['system_id'], cost: 10 },
  route_seconds: { params: ['system_id'], cost: 10 },
  reachable: { params: ['system_id'], cost: 10 },
  nearest_port: { params: [], cost: 20 },
  best_sell: { params: ['symbol'], cost: 10 },
  cargo_value: { params: [], cost: 5 },
  energy_for: { params: ['system_id'], cost: 10 },
  next_hop: { params: ['system_id'], cost: 10 },
  safe_reachable: { params: ['system_id'], cost: 10 },
  safe_next_hop: { params: ['system_id'], cost: 10 },
  safe_energy_for: { params: ['system_id'], cost: 10 },
  safe_route_seconds: { params: ['system_id'], cost: 10 },
  transit_expense: { params: ['system_id'], cost: 10 },
});

export function findQuery(name: string): QuerySpec | undefined {
  return lookup(QUERY_SPECS, name);
}

export function queryNames(): readonly string[] {
  return Object.keys(QUERY_SPECS);
}

export function isQueryName(name: string): boolean {
  return findQuery(name) !== undefined;
}
