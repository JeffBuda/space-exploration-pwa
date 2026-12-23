import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findQuery, isQueryName } from './spec';

/**
 * Charter S3-3, the native query table (API.md section 3, LANGUAGE.md section 8): every query API.md documents is
 * runnable with the documented parameters and cost, and nothing else is a query. Oracle: the API reference file
 * itself, so the table cannot drift from it. Hostile: a helper name (`trade_step`), an inherited object key
 * (`constructor`) and a verb name are not queries.
 */

const STUBS_PATH = join(process.cwd(), 'pybot-stubs', 'pybot', 'v1', 'queries.py');

interface StubQuery {
  readonly name: string;
  readonly params: readonly string[];
}

/** The `def name(params)` signatures in `pybot-stubs/pybot/v1/queries.py`. */
function stubQueries(): readonly StubQuery[] {
  const text = readFileSync(STUBS_PATH, 'utf8');
  return [...text.matchAll(/^def ([a-z_]+)\(([^)]*)\)/gm)].map((match) => ({
    name: match[1] ?? '',
    params: (match[2] ?? '')
      .split(',')
      .map((param) => param.split(':')[0]?.trim() ?? '')
      .filter((param) => param.length > 0),
  }));
}

describe('charter S3-3: the query table matches pybot-stubs/pybot/v1/queries.py', () => {
  it('reads all thirteen queries from the stubs file, so the test is not comparing nothing', () => {
    expect(stubQueries().map((query) => query.name)).toEqual([
      'route_cost',
      'route_seconds',
      'reachable',
      'nearest_port',
      'best_sell',
      'cargo_value',
      'energy_for',
      'next_hop',
      'safe_reachable',
      'safe_next_hop',
      'safe_energy_for',
      'safe_route_seconds',
      'transit_expense',
    ]);
  });

  it.each(stubQueries())('$name has the documented parameters and positive cost', (query) => {
    const spec = findQuery(query.name);
    expect(spec?.params).toEqual(query.params);
    expect(spec?.cost).toBeGreaterThan(0);
  });

  it.each(stubQueries())('$name is a query name the VM can import', (query) => {
    expect(isQueryName(query.name)).toBe(true);
  });
});

describe('charter S3-3: names that are not queries', () => {
  it.each(['trade_step', 'warp', 'constructor', 'toString', 'universe', 'route', ''])(
    'does not treat %j as a query',
    (name) => {
      expect(findQuery(name)).toBeUndefined();
      expect(isQueryName(name)).toBe(false);
    }
  );
});
