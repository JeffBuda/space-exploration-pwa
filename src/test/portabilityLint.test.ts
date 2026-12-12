import { createRequire } from 'node:module';
import { Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';

interface PortabilityModule {
  readonly blocks: readonly Linter.Config[];
  readonly elementBlocks: readonly Linter.Config[];
  readonly LIB_PLATFORM_ADAPTERS: readonly string[];
}

const loaded = createRequire(import.meta.url)(
  '../../eslint-rules/portableLayers.cjs'
) as PortabilityModule;

const linter = new Linter({ configType: 'flat' });
const config: Linter.Config[] = [
  { files: ['**/*.{ts,tsx}'], languageOptions: { parser: tseslint.parser } },
  ...loaded.blocks,
  ...loaded.elementBlocks,
];

function verify(code: string, filename: string) {
  return linter.verify(code, config, { filename });
}

function ruleIds(code: string, filename: string): readonly string[] {
  return verify(code, filename).map((message) => message.ruleId ?? 'parse-error');
}

const DEVICE_PROBE = `
export const a = window.innerWidth;
export const b = document.title;
export const c = navigator.userAgent;
export const d = localStorage.getItem('x');
export const e = indexedDB.open('x');
export const f = requestAnimationFrame(() => 1);
export const g = new Date().getTime();
export const h = setInterval(() => 1, 1);
`;

describe.each([['src/engine'], ['src/utils']])('portable layers in %s', (dir) => {
  it('flags browser and device globals, react-dom and in-place mutation', () => {
    const messages = verify(DEVICE_PROBE, `${dir}/probe.ts`);
    expect(messages.filter((m) => m.ruleId === 'no-restricted-globals')).toHaveLength(8);
    expect(messages.some((m) => m.message.includes('React Native'))).toBe(true);
    const ids = ruleIds(
      `import { createRoot } from 'react-dom';
       export function grow(items: number[]): number { items.push(1); return items.length; }`,
      `${dir}/probe.ts`
    );
    expect(ids).toContain('no-restricted-imports');
    expect(ids).toContain('no-restricted-syntax');
    expect(ruleIds('export const r = Math.random();', `${dir}/probe.ts`)).toContain(
      'no-restricted-properties'
    );
  });

  it('accepts pure code and leaves tests alone', () => {
    expect(
      ruleIds('export const sum = (a: number, b: number): number => a + b;', `${dir}/ok.ts`)
    ).toEqual([]);
    expect(ruleIds(DEVICE_PROBE, `${dir}/probe.test.ts`)).toEqual([]);
  });
});

describe('pure lib helpers', () => {
  it('flags browser globals outside the named platform adapters', () => {
    const ids = ruleIds(DEVICE_PROBE, 'src/lib/probe.ts');
    expect(ids.filter((id) => id === 'no-restricted-globals')).toHaveLength(8);
    for (const adapter of loaded.LIB_PLATFORM_ADAPTERS) {
      expect(ruleIds(DEVICE_PROBE, adapter)).toEqual([]);
    }
  });
});

describe('shared element primitives', () => {
  it('flags DOM and timer globals in components but not in their tests', () => {
    const ids = ruleIds(DEVICE_PROBE, 'src/components/elements/Probe.tsx');
    expect(ids.filter((id) => id === 'no-restricted-globals')).toHaveLength(8);
    expect(ruleIds(DEVICE_PROBE, 'src/components/elements/Probe.test.tsx')).toEqual([]);
  });
});
