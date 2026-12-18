import { createRequire } from 'node:module';
import { ESLint, Linter } from 'eslint';
import reactPlugin from 'eslint-plugin-react';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';

interface PyBotLintModule {
  readonly blocks: readonly Linter.Config[];
}

const pybot = createRequire(import.meta.url)('../../eslint-rules/pybot.cjs') as PyBotLintModule;

const linter = new Linter({ configType: 'flat' });
const config: Linter.Config[] = [
  {
    files: ['**/*.{ts,tsx}'],
    plugins: { '@typescript-eslint': tseslint.plugin, react: reactPlugin },
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        ecmaFeatures: { jsx: true },
        projectService: {
          allowDefaultProject: [
            'src/pybot/*.ts',
            'src/pybot/*/*.ts',
            'src/pybot-ide/*.tsx',
            'src/pybot-ide/*/*.ts',
          ],
          defaultProject: 'tsconfig.json',
        },
      },
    },
  },
  ...pybot.blocks,
];

/** Type-aware linting builds a TypeScript program on first use, which can pass the 30 s default on a loaded machine. */
const LINT_SUITE = { timeout: 120_000 };

const CORE = 'src/pybot/probe.ts';
const IDE = 'src/pybot-ide/Probe.tsx';
const SHELL = 'src/pybot-ide/io/probe.ts';

function verify(code: string, filename: string): Linter.LintMessage[] {
  return linter.verify(code, config, { filename });
}

function ruleIds(code: string, filename: string): string[] {
  const messages = verify(code, filename);
  const parseErrors = messages.filter((message) => message.fatal === true);
  if (parseErrors.length > 0) throw new Error(`fixture does not parse: ${parseErrors[0]?.message}`);
  return messages.map((message) => message.ruleId ?? '');
}

interface Case {
  readonly rule: string;
  readonly file: string;
  readonly fail: string;
  readonly pass: string;
}

const lines = (count: number, line: (index: number) => string): string =>
  Array.from({ length: count }, (_, index) => line(index)).join('\n');

const FUNCTIONAL_CASES: readonly Case[] = [
  {
    rule: 'functional/no-let',
    file: CORE,
    fail: 'export function f(): number { let n = 1; return n; }',
    pass: 'export function f(): number { const n = 1; return n; }',
  },
  {
    rule: 'functional/immutable-data',
    file: CORE,
    fail: 'export function f(): number[] { const a = [1]; a.push(2); return a; }',
    pass: 'export function f(): readonly number[] { const a = [1]; return [...a, 2]; }',
  },
  {
    rule: 'functional/prefer-readonly-type',
    file: CORE,
    fail: 'export type Point = { x: number };',
    pass: 'export type Point = { readonly x: number };',
  },
  {
    rule: 'functional/prefer-immutable-types',
    file: CORE,
    fail: 'export function count(xs: string[]): number { return xs.length; }',
    pass: 'export function count(xs: readonly string[]): number { return xs.length; }',
  },
  {
    rule: 'functional/no-classes',
    file: CORE,
    fail: 'export class Meter {}',
    pass: 'export const meter = { count: 0 } as const;',
  },
  {
    rule: 'functional/no-this-expressions',
    file: CORE,
    fail: 'export const o = { f() { return this; } };',
    pass: 'export const o = { f: (): number => 1 };',
  },
  {
    rule: 'functional/no-throw-statements',
    file: CORE,
    fail: "export function f(): number { throw new Error('x'); }",
    pass: 'export function f(): number { return 1; }',
  },
  {
    rule: 'functional/no-try-statements',
    file: CORE,
    fail: 'export function f(): number { try { return 1; } catch { return 2; } }',
    pass: 'export function f(): number { return 1; }',
  },
  {
    rule: 'functional/no-loop-statements',
    file: CORE,
    fail: 'export function f(xs: readonly number[]): void { for (const x of xs) { void x; } }',
    pass: 'export function f(xs: readonly number[]): number { return xs.length; }',
  },
];

interface Confined {
  readonly rule: string;
  readonly file: string;
  readonly exempt: string;
}

/** Each confined file is exempt from one rule (PB-113, PB-115, PB-117 scope); the rule still applies elsewhere. */
const CONFINED_CASES: readonly Confined[] = [
  {
    rule: 'functional/no-let',
    file: 'src/pybot/vm/meter.ts',
    exempt: 'export function f(): number { let n = 1; n = n + 1; return n; }',
  },
  {
    rule: 'functional/immutable-data',
    file: 'src/pybot/vm/meter.ts',
    exempt: 'export function f(): number { const a = [1]; a.push(2); return a.length; }',
  },
  {
    rule: 'functional/no-throw-statements',
    file: 'src/pybot/vm/fault.ts',
    exempt: "export function raise(): never { throw new Error('fault'); }",
  },
  {
    rule: 'functional/no-try-statements',
    file: 'src/pybot/vm/run.ts',
    exempt:
      'export function f(g: () => number): number { try { return g(); } catch { return 2; } }',
  },
  {
    rule: 'functional/no-loop-statements',
    file: 'src/pybot/vm/eval.ts',
    exempt: 'export function f(xs: readonly number[]): void { for (const x of xs) { void x; } }',
  },
];

const BUDGET_CASES: readonly Case[] = [
  {
    rule: 'max-lines-per-function',
    file: CORE,
    fail: `export function big(): number {\n${lines(39, (i) => `  const v${i} = ${i};`)}\n  return 0;\n}`,
    pass: `export function big(): number {\n${lines(37, (i) => `  const v${i} = ${i};`)}\n  return 0;\n}`,
  },
  {
    rule: 'complexity',
    file: CORE,
    fail: `export function score(x: boolean): number {\n${lines(8, (i) => `  const a${i} = x ? ${i} : 0;`)}\n  return 0;\n}`,
    pass: `export function score(x: boolean): number {\n${lines(7, (i) => `  const a${i} = x ? ${i} : 0;`)}\n  return 0;\n}`,
  },
  {
    rule: 'max-depth',
    file: CORE,
    fail: 'export function f(a: boolean, b: boolean, c: boolean, d: boolean): number { if (a) { if (b) { if (c) { if (d) { return 1; } } } } return 0; }',
    pass: 'export function f(a: boolean, b: boolean, c: boolean): number { if (a) { if (b) { if (c) { return 1; } } } return 0; }',
  },
  {
    rule: 'max-lines',
    file: CORE,
    fail: lines(251, (i) => `export const v${i} = ${i};`),
    pass: lines(250, (i) => `export const v${i} = ${i};`),
  },
  {
    rule: 'max-params',
    file: CORE,
    fail: 'export function f(a: number, b: number, c: number, d: number, e: number): number { return a + b + c + d + e; }',
    pass: 'export function f(a: number, b: number, c: number, d: number): number { return a + b + c + d; }',
  },
  {
    rule: 'no-nested-ternary',
    file: CORE,
    fail: 'export const z = (a: boolean, b: boolean): number => (a ? (b ? 1 : 2) : 3);',
    pass: 'export const z = (a: boolean, b: boolean): number => (a ? 1 : 3) + (b ? 1 : 0);',
  },
  {
    rule: 'no-param-reassign',
    file: CORE,
    fail: 'export function f(o: { a: number }): void { o.a = 1; }',
    pass: 'export function f(o: { readonly a: number }): number { return o.a; }',
  },
];

const HARD_ZERO_CASES: readonly Case[] = [
  {
    rule: '@typescript-eslint/consistent-type-assertions',
    file: CORE,
    fail: 'export const n = 1 as number;',
    pass: 'export const t = [1, 2] as const;',
  },
  {
    rule: '@typescript-eslint/no-non-null-assertion',
    file: CORE,
    fail: 'declare const m: string | undefined;\nexport const n = m!;',
    pass: "declare const m: string | undefined;\nexport const n = m ?? '';",
  },
  {
    rule: '@typescript-eslint/no-explicit-any',
    file: CORE,
    fail: 'export const x: any = 1;',
    pass: 'export const x: unknown = 1;',
  },
  {
    rule: '@typescript-eslint/ban-ts-comment',
    file: CORE,
    fail: '// @ts-expect-error the reason is not enough here\nexport const x = 1;',
    pass: '// an ordinary comment\nexport const x = 1;',
  },
  {
    rule: 'pybot/no-suppressions',
    file: CORE,
    fail: '// eslint-disable-next-line functional/no-let -- reason\nexport const x = 1;',
    pass: '// the cost of one copy is bounded\nexport const x = 1;',
  },
  {
    rule: '@typescript-eslint/switch-exhaustiveness-check',
    file: CORE,
    fail: "type K = 'a' | 'b';\nexport function f(k: K): number { switch (k) { case 'a': return 1; } return 0; }",
    pass: "type K = 'a' | 'b';\nexport function f(k: K): number { switch (k) { case 'a': return 1; case 'b': return 2; } }",
  },
  {
    rule: 'no-restricted-syntax',
    file: CORE,
    fail: 'export enum Kind { A }',
    pass: "export const Kind = { A: 'A' } as const;",
  },
  {
    rule: 'no-restricted-syntax',
    file: CORE,
    fail: 'export default 1;',
    pass: 'export const one = 1;',
  },
];

const DETERMINISM_CASES: readonly Case[] = [
  {
    rule: 'no-restricted-globals',
    file: CORE,
    fail: 'export const now = Date.now();',
    pass: 'export const now = 0;',
  },
  {
    rule: 'no-restricted-globals',
    file: CORE,
    fail: 'export const later = setTimeout(() => 1, 10);',
    pass: 'export const later = 10;',
  },
  {
    rule: 'no-restricted-globals',
    file: CORE,
    fail: 'export const w = window;',
    pass: 'export const w = 1;',
  },
  {
    rule: 'no-restricted-properties',
    file: CORE,
    fail: 'export const r = Math.random();',
    pass: 'export const r = 0.5;',
  },
  {
    rule: 'no-eval',
    file: CORE,
    fail: "export const e = eval('1');",
    pass: 'export const e = 1;',
  },
  {
    rule: 'no-restricted-syntax',
    file: CORE,
    fail: 'export async function f(): Promise<number> { return 1; }',
    pass: 'export function f(): number { return 1; }',
  },
  {
    rule: 'no-restricted-syntax',
    file: CORE,
    fail: "export const later = import('node:fs');",
    pass: 'export const later = 1;',
  },
  {
    rule: 'no-restricted-syntax',
    file: SHELL,
    fail: 'export enum Kind { A }',
    pass: 'export async function load(): Promise<number> { return 1; }',
  },
];

const IMPORT_CASES: readonly Case[] = [
  {
    rule: 'no-restricted-imports',
    file: CORE,
    fail: "import { useState } from 'react';\nexport const s = useState;",
    pass: "import type { Kind } from '@/engine/commands';\nexport type K = Kind;",
  },
  {
    rule: 'no-restricted-imports',
    file: CORE,
    fail: "import { useGame } from '@/hooks/useGame';\nexport const g = useGame;",
    pass: "import { PHASES } from '@/engine/constants';\nexport const p = PHASES;",
  },
  {
    rule: 'no-restricted-imports',
    file: CORE,
    fail: "import { reduce } from '@/engine/gameStateMachine';\nexport const r = reduce;",
    pass: "import type { GameState } from '@/engine/gameStateMachine.types';\nexport type G = GameState;",
  },
  {
    rule: 'no-restricted-imports',
    file: CORE,
    fail: "import { save } from '@/lib/persistence';\nexport const s = save;",
    pass: "import { lookup } from '@/lib/records';\nexport const l = lookup;",
  },
  {
    rule: 'no-restricted-imports',
    file: CORE,
    fail: "import { x } from 'lodash';\nexport const y = x;",
    pass: "import { y } from './helpers';\nexport const z = y;",
  },
  {
    rule: 'no-restricted-imports',
    file: CORE,
    fail: "import { readFileSync } from 'node:fs';\nexport const f = readFileSync;",
    pass: "import { pick } from '@/playkit/autopilot';\nexport const p = pick;",
  },
  {
    rule: 'no-restricted-imports',
    file: CORE,
    fail: "import { Probe } from '@/pybot-ide/Probe';\nexport const p = Probe;",
    pass: "import { Probe } from './Probe';\nexport const p = Probe;",
  },
  {
    rule: 'no-restricted-imports',
    file: IDE,
    fail: "import { useEffect } from 'react';\nexport const e = useEffect;",
    pass: "import { useReducer, useState, useId, use } from 'react';\nexport const h = [useReducer, useState, useId, use];",
  },
  {
    rule: 'no-restricted-imports',
    file: IDE,
    fail: "import { memo } from 'react';\nexport const m = memo;",
    pass: "import { Suspense } from 'react';\nexport const s = Suspense;",
  },
  {
    rule: 'no-restricted-imports',
    file: IDE,
    fail: "import { createContext } from 'react';\nexport const c = createContext;",
    pass: "import type { ReactNode } from 'react';\nexport type N = ReactNode;",
  },
  {
    rule: 'no-restricted-imports',
    file: IDE,
    fail: "import { useMemo } from 'react';\nexport const m = useMemo;",
    pass: "import { createRoot } from 'react-dom/client';\nexport const c = createRoot;",
  },
  {
    rule: 'no-restricted-imports',
    file: IDE,
    fail: "import { Subject } from 'rxjs';\nexport const s = Subject;",
    pass: "import { EditorView } from '@codemirror/view';\nexport const v = EditorView;",
  },
  {
    rule: 'no-restricted-imports',
    file: IDE,
    fail: "import { ActionScreen } from '@/components/screens/ActionScreen';\nexport const a = ActionScreen;",
    pass: "import { ActionButton } from '@/components/elements/ActionButton';\nexport const a = ActionButton;",
  },
  {
    rule: 'no-restricted-imports',
    file: IDE,
    fail: "import { useGameState } from '@/hooks/useGameState';\nexport const g = useGameState;",
    pass: "import { gameReducer } from '@/game/gameReducer';\nexport const g = gameReducer;",
  },
  {
    rule: 'no-restricted-imports',
    file: IDE,
    fail: "import { createGameReducer } from '@/game/gameStateMachine';\nexport const c = createGameReducer;",
    pass: "import { check } from '@/pybot/check/check';\nexport const c = check;",
  },
  {
    rule: 'no-restricted-imports',
    file: IDE,
    fail: "import { PLAYKIT } from '@/playkit/index';\nexport const p = PLAYKIT;",
    pass: "import { loadScripts } from '@/lib/persistence';\nexport const l = loadScripts;",
  },
  {
    rule: 'no-restricted-syntax',
    file: IDE,
    fail: "import React from 'react';\nexport const r = React;",
    pass: "import { Fragment } from 'react';\nexport const f = Fragment;",
  },
  {
    rule: 'no-restricted-syntax',
    file: IDE,
    fail: "import * as R from 'react';\nexport const r = R;",
    pass: "import type { ReactNode } from 'react';\nexport type N = ReactNode;",
  },
  {
    rule: 'no-restricted-syntax',
    file: IDE,
    fail: "import { useState } from 'react';\nexport const s = React.useState;",
    pass: "import { useState } from 'react';\nexport const s = useState;",
  },
  {
    rule: 'no-restricted-imports',
    file: SHELL,
    fail: "import { useEffect } from 'react';\nexport const e = useEffect;",
    pass: "import { createRoot } from 'react-dom/client';\nexport const c = createRoot;",
  },
];

const IDE_CASES: readonly Case[] = [
  {
    rule: 'no-restricted-globals',
    file: IDE,
    fail: 'export const t = document.title;',
    pass: 'export const t = "PyBot";',
  },
  {
    rule: 'no-restricted-globals',
    file: SHELL,
    fail: 'export const t = Date.now();',
    pass: 'export const t = document.title;',
  },
  {
    rule: 'react/no-array-index-key',
    file: IDE,
    fail: 'export const L = (xs: readonly string[]) => xs.map((x, i) => <li key={i}>{x}</li>);',
    pass: 'export const L = (xs: readonly string[]) => xs.map((x) => <li key={x}>{x}</li>);',
  },
  {
    rule: 'react/no-danger',
    file: IDE,
    fail: 'export const H = (s: string) => <div dangerouslySetInnerHTML={{ __html: s }} />;',
    pass: 'export const H = (s: string) => <div>{s}</div>;',
  },
  {
    rule: 'react/jsx-no-useless-fragment',
    file: IDE,
    fail: 'export const F = () => <><div /></>;',
    pass: 'export const F = () => <><div /><div /></>;',
  },
];

const ALL_CASES: readonly Case[] = [
  ...FUNCTIONAL_CASES,
  ...BUDGET_CASES,
  ...HARD_ZERO_CASES,
  ...DETERMINISM_CASES,
  ...IMPORT_CASES,
  ...IDE_CASES,
];

describe('PyBot lint rules (docs/pybot/QUALITY.md)', LINT_SUITE, () => {
  it.each(ALL_CASES)('$rule flags $file when the fixture breaks it', ({ rule, file, fail }) => {
    expect(ruleIds(fail, file)).toContain(rule);
  });

  it.each(ALL_CASES)('$rule passes $file when the fixture keeps it', ({ rule, file, pass }) => {
    expect(ruleIds(pass, file)).not.toContain(rule);
  });
});

describe('PyBot confined exceptions (docs/pybot/QUALITY.md)', LINT_SUITE, () => {
  it.each(CONFINED_CASES)('$rule is off in $file', ({ rule, file, exempt }) => {
    expect(ruleIds(exempt, file)).not.toContain(rule);
  });

  it.each(CONFINED_CASES)('$rule still applies to an ordinary core file', ({ rule, exempt }) => {
    expect(ruleIds(exempt, CORE)).toContain(rule);
  });
});

describe('PyBot lint scope', LINT_SUITE, () => {
  it('leaves an ordinary engine file alone', () => {
    expect(
      ruleIds('export function f(): number { let n = 1; return n; }', 'src/engine/mining.ts')
    ).toHaveLength(0);
  });

  it('ignores the generated parser by path', async () => {
    const eslint = new ESLint();
    expect(await eslint.isPathIgnored('src/pybot/grammar/parser.generated.ts')).toBe(true);
    expect(await eslint.isPathIgnored('src/pybot/probe.ts')).toBe(false);
  });
});
