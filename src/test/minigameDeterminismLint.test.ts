import { createRequire } from 'node:module';
import { Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';

interface DeterminismModule {
  readonly blocks: readonly Linter.Config[];
}

const { blocks } = createRequire(import.meta.url)(
  '../../eslint-rules/minigameDeterminism.cjs'
) as DeterminismModule;

const linter = new Linter({ configType: 'flat' });
const config: Linter.Config[] = [
  { files: ['**/*.ts'], languageOptions: { parser: tseslint.parser } },
  ...blocks,
];

function ruleIds(code: string, filename: string): readonly string[] {
  return linter
    .verify(code, config, { filename })
    .map((message) => message.ruleId ?? 'parse-error');
}

const SIM_PROBE = `
export const a = window.innerWidth;
export const b = localStorage.getItem('x');
export const c = document.title;
export const d = navigator.userAgent;
export const e = (1234.5).toLocaleString();
export const f = Math.sin(1);
`;

describe.each([['src/engine/minigames'], ['src/minigames']])('lint the linter in %s', (dir) => {
  it('flags a sim that reads the device, formats a locale or uses trigonometry', () => {
    const ids = ruleIds(SIM_PROBE, `${dir}/probe.sim.ts`);
    expect(ids.filter((id) => id === 'no-restricted-globals')).toHaveLength(4);
    expect(ids).toContain('no-restricted-properties');
    expect(ids).toContain('no-restricted-syntax');
  });

  it('flags trig, `**` and Date in a binding, but allows an oracle loop', () => {
    const code = `export const a = Math.cos(1) + 2 ** 2 + new Date().getTime();
      export function oracle() { while (true) { break; } }`;
    const messages = linter.verify(code, config, { filename: `${dir}/probe.binding.ts` });
    expect(messages.map((m) => m.ruleId)).toEqual(
      expect.arrayContaining(['no-restricted-properties', 'no-restricted-syntax'])
    );
    expect(messages.filter((m) => m.message.includes('terminate'))).toHaveLength(0);
    expect(messages.some((m) => m.message.includes('Date'))).toBe(true);
  });

  it('flags a shared helper that is not named *.sim.ts', () => {
    const ids = ruleIds(
      'export const a = Math.sin(1) + Math.exp(1) + Math.random();',
      `${dir}/physics.ts`
    );
    expect(ids.filter((id) => id === 'no-restricted-properties')).toHaveLength(3);
  });

  it('flags a sim in a nested game folder, and an unbounded loop in it', () => {
    const code = 'export const a = Math.sin(1); export function f() { while (true) { break; } }';
    const messages = linter.verify(code, config, { filename: `${dir}/probekit/other.sim.ts` });
    expect(messages.some((m) => m.message.includes('Math.sin'))).toBe(true);
    expect(messages.some((m) => m.message.includes('terminate'))).toBe(true);
  });

  it('flags a loop in the kit but leaves tests alone', () => {
    const loop = 'export function f() { while (true) { break; } }';
    expect(ruleIds(loop, `${dir}/kit/rng.ts`)).toContain('no-restricted-syntax');
    expect(ruleIds('export const a = Math.sin(1);', `${dir}/probe.sim.test.ts`)).toEqual([]);
  });

  it('accepts integer math', () => {
    const code = 'export const a = Math.floor(7 / 2) + Math.abs(-1) + Math.max(1, 2);';
    expect(ruleIds(code, `${dir}/ok.sim.ts`)).toEqual([]);
  });
});
