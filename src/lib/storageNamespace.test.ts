import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { withStorageNamespace } from './storageNamespace';

describe('withStorageNamespace', () => {
  it('keeps the original name without a namespace', () => {
    expect(withStorageNamespace('space_idle_db')).toBe('space_idle_db');
    expect(withStorageNamespace('space_idle_db', undefined)).toBe('space_idle_db');
    expect(withStorageNamespace('space_idle_db', '')).toBe('space_idle_db');
    expect(withStorageNamespace('space_idle_db', ' . ')).toBe('space_idle_db');
  });

  it('appends a sanitized namespace', () => {
    expect(withStorageNamespace('space_idle_db', 'dev')).toBe('space_idle_db__dev');
    expect(withStorageNamespace('space_idle_db', 'v1.2.0-rc.1')).toBe('space_idle_db__v1_2_0_rc_1');
  });

  it('gives each bundle channel its own store', () => {
    const names = ['', 'dev', 'v1.0.0', 'v1.1.0'].map((ns) =>
      withStorageNamespace('space_idle_logs', ns)
    );
    expect(new Set(names).size).toBe(names.length);
  });
});

const SRC_DIR = path.resolve(import.meta.dirname, '..');
// The PyBot IDE names its database with `ideDatabaseName` (its own test); `src/pybot` is pure.
const OWN_RULE_DIRS = ['pybot-ide', 'pybot'].map((dir) => path.join(SRC_DIR, dir) + path.sep);
const DATABASE_NAME_CONSTANT = /\bconst\s+(?:\w*DB_NAME\w*|\w+_DB)\s*=\s*(?<initializer>[^;]+);/g;

function gameSourceFiles(): readonly string[] {
  return readdirSync(SRC_DIR, { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file) && !/\.(test|stories)\.tsx?$/.test(file))
    .map((file) => path.join(SRC_DIR, file))
    .filter((file) => !OWN_RULE_DIRS.some((dir) => file.startsWith(dir)));
}

function databaseNameConstants(): readonly {
  file: string;
  declaration: string;
  initializer: string;
}[] {
  return gameSourceFiles().flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(DATABASE_NAME_CONSTANT)].map((match) => ({
      file: path.relative(SRC_DIR, file),
      declaration: match[0],
      initializer: (match.groups?.initializer ?? '').trim(),
    }))
  );
}

describe("the game's IndexedDB names", () => {
  it('finds the database name constants it guards', () => {
    expect(databaseNameConstants().length).toBeGreaterThanOrEqual(5);
  });

  it('puts every one through withStorageNamespace, so no bundle shares a database', () => {
    const unnamespaced = databaseNameConstants()
      .filter(({ initializer }) => !initializer.startsWith('withStorageNamespace('))
      .map(({ file, declaration }) => `${file}: ${declaration}`);
    expect(unnamespaced).toEqual([]);
  });
});
