/** G-20: moving a game must not silently drop it from a tool. Each config below must name `src/minigames`. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const read = (file: string): string => readFileSync(file, 'utf8');
const load = createRequire(import.meta.url);

const SIM = 'src/minigames/probe/sim.ts';
const STORY = 'src/stories/03-Minigames/Probe.stories.tsx';
const BACKSLASH = '\\';

interface FilesBlock {
  readonly files?: readonly string[];
}

/** The few glob forms these configs use: `**`, `*`, `{a,b}` and `@(a|b)`. */
function globToRegExp(glob: string): RegExp {
  const body = glob
    .replace(/^\.\.\//, '')
    .replace(/\./g, `${BACKSLASH}.`)
    .replace(/@\(([^)]*)\)/g, '(?:$1)')
    .replace(/\{([^}]*)\}/g, (_match, list: string) => `(?:${list.split(',').join('|')})`)
    .replace(/\*\*\//g, '(?:.*/)?')
    .replace(/\*\*/g, '.*')
    .replace(/(?<![.)])\*/g, '[^/]*');
  return new RegExp(`^${body}$`);
}

const matchesAny = (globs: readonly string[] | undefined, file: string): boolean =>
  (globs ?? []).some((glob) => !glob.startsWith('!') && globToRegExp(glob).test(file));

const covered = (blocks: readonly FilesBlock[], file: string): boolean =>
  blocks.some((block) => matchesAny(block.files, file));

describe('tool scope: every tool reaches src/minigames', () => {
  it('Stryker mutates the sims and defs', () => {
    expect(read('stryker.config.mjs')).toContain("'src/minigames/**/*.ts'");
  });

  it('coverage floors and the jsdom project name the new tree', () => {
    const text = read('vite.config.ts');
    expect(text).toContain("'src/minigames/index.ts'");
    expect(text).toContain("'src/minigames/*/{sim,def,types,constants}.ts'");
    const jsdom = text.slice(text.indexOf("name: 'jsdom'"));
    expect(jsdom).toContain("'src/minigames/**/*.test.tsx'");
  });

  it('the determinism lint covers a sim, a def and the kit in the new tree', () => {
    const { blocks } = load('../../eslint-rules/minigameDeterminism.cjs') as {
      blocks: readonly FilesBlock[];
    };
    expect(covered(blocks, SIM)).toBe(true);
    expect(covered(blocks, 'src/minigames/probe/def.ts')).toBe(true);
    expect(covered(blocks, 'src/minigames/kit/rng.ts')).toBe(true);
  });

  it('the UI timer ban covers a game ui folder', () => {
    const { blocks } = load('../../eslint-rules/minigameUiBans.cjs') as {
      blocks: readonly FilesBlock[];
    };
    expect(covered(blocks, 'src/minigames/probe/ui/View.tsx')).toBe(true);
  });

  it('depcruise closes a sim in the new tree', () => {
    const { forbidden } = load('../../.dependency-cruiser.cjs') as {
      forbidden: readonly { name: string; from: { path?: string } }[];
    };
    const sim = forbidden.find((rule) => rule.name === 'minigame-sim-closed');
    expect(new RegExp(sim?.from.path ?? '$^').test(SIM)).toBe(true);
  });

  it('knip sees the new tree and its stories', () => {
    const knip = JSON.parse(read('knip.json')) as { project: string[]; entry: string[] };
    const prod = JSON.parse(read('knip.production.json')) as { project: string[] };
    expect(matchesAny(knip.project, SIM)).toBe(true);
    expect(matchesAny(prod.project, SIM)).toBe(true);
    expect(matchesAny(knip.entry, STORY)).toBe(true);
  });

  it('Storybook finds stories in the new tree and in src/stories', () => {
    const glob =
      /'(\.\.\/src\/\*\*\/\*\.stories[^']*)'/.exec(read('.storybook/main.ts'))?.[1] ?? '';
    expect(globToRegExp(glob).test('src/minigames/probe/ui/View.stories.tsx')).toBe(true);
    expect(globToRegExp(glob).test(STORY)).toBe(true);
  });
});
