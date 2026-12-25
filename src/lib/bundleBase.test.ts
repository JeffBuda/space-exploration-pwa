import { describe, expect, it } from 'vitest';
import { resolveBundleBase } from './bundleBase';

describe('resolveBundleBase', () => {
  it('keeps the fallback when no base is requested', () => {
    expect(resolveBundleBase(undefined, '/app/')).toBe('/app/');
    expect(resolveBundleBase('', '/app/')).toBe('/app/');
  });

  it.each(['/', '/space-exploration-pwa/', '/space-exploration-pwa/prod/1.2.0-rc.1/'])(
    'accepts %s',
    (base) => {
      expect(resolveBundleBase(base, '/fallback/')).toBe(base);
    }
  );

  it.each([
    'no-leading-slash/',
    '/no-trailing-slash',
    '/a//b/',
    '/a/../b/',
    '/a/./b/',
    '/.hidden/',
    '/with space/',
    '/query?x=1/',
    'https://example.com/',
  ])('rejects %s', (base) => {
    expect(() => resolveBundleBase(base, '/fallback/')).toThrow(/Invalid BUNDLE_BASE/);
  });
});
