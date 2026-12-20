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

const API_PATH = join(process.cwd(), 'docs', 'pybot', 'API.md');

interface ApiQuery {
  readonly name: string;
  readonly params: readonly string[];
  readonly cost: number;
}

/** The rows of the "Native queries" table: a code span `name(params)` in the first column and the cost last. */
function apiQueries(): readonly ApiQuery[] {
  const text = readFileSync(API_PATH, 'utf8');
  const section = text.split('### Native queries')[1]?.split('All queries obey fog')[0] ?? '';
  const rows = section.split('\n').filter((line) => line.startsWith('| `'));
  return rows.map((row): ApiQuery => {
    const cells = row.split('|').map((cell) => cell.trim());
    const signature = /`([a-z_]+)\(([^)]*)\)`/.exec(cells[1] ?? '');
    const params = (signature?.[2] ?? '')
      .split(',')
      .map((param) => param.trim())
      .filter((param) => param.length > 0);
    return { name: signature?.[1] ?? '', params, cost: Number(cells[3]) };
  });
}

describe('charter S3-3: the query table matches API.md section 3', () => {
  it('reads eight queries from the API reference, so the test is not comparing nothing', () => {
    expect(apiQueries().map((query) => query.name)).toEqual([
      'route_cost',
      'route_seconds',
      'reachable',
      'nearest_port',
      'best_sell',
      'cargo_value',
      'energy_for',
      'next_hop',
    ]);
  });

  it.each(apiQueries())('$name has the documented parameters and cost', (query) => {
    const spec = findQuery(query.name);
    expect(spec?.params).toEqual(query.params);
    expect(spec?.cost).toBe(query.cost);
  });

  it.each(apiQueries())('$name is a query name the VM can import', (query) => {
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
