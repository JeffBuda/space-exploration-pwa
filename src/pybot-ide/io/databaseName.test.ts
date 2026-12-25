import { describe, expect, it } from 'vitest';
import { withStorageNamespace } from '@/lib/storageNamespace';
import { ideDatabaseName } from './databaseName';

describe('ideDatabaseName', () => {
  it('keeps the original name without a namespace', () => {
    expect(ideDatabaseName('pybot-ide')).toBe('pybot-ide');
    expect(ideDatabaseName('pybot-ide', '')).toBe('pybot-ide');
  });

  it('appends a sanitized namespace', () => {
    expect(ideDatabaseName('pybot-ide', 'dev')).toBe('pybot-ide__dev');
    expect(ideDatabaseName('pybot-ide', 'v1.2.0-rc.1')).toBe('pybot-ide__v1_2_0_rc_1');
  });

  it('names stores exactly as the game does', () => {
    for (const namespace of [undefined, '', 'dev', 'v1.2.0', ' . ']) {
      expect(ideDatabaseName('x', namespace)).toBe(withStorageNamespace('x', namespace));
    }
  });
});
