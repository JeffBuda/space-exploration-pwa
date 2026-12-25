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
