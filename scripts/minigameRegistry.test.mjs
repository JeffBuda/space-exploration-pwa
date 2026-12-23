import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import {
  discoverGames,
  gameFromSources,
  generateRegistry,
  idOfSlug,
  registryProblems,
  renderGoldens,
  renderKinds,
  REGISTRY_FILES,
  spliceBlock,
  writeRegistry,
} from './minigameRegistry.mjs';

const REPO = fileURLToPath(new URL('..', import.meta.url));

const DEF = (id, binding) => `export const ${binding} = bindMinigame({\n  kind: '${id}',\n});\n`;
const GOLDEN = (id) => `export const ${id}_GOLDEN_HASH = '00000000';\n`;
const UI = (exportName) => `export const ${exportName} = createMinigameUi(VIEW, {});\n`;

const game = (id, binding, uiModule, uiExport) => ({
  id,
  slug: id.toLowerCase().replaceAll('_', '-'),
  binding,
  golden: `${id}_GOLDEN_HASH`,
  uiModule,
  uiExport,
});

describe('idOfSlug', () => {
  it('turns a folder name into a kind', () => {
    expect(idOfSlug('mining-probe-lander')).toBe('MINING_PROBE_LANDER');
  });
});

describe('gameFromSources', () => {
  const uiFiles = [
    { name: 'landerView', source: 'export function view() {}' },
    { name: 'landerUi', source: UI('LANDER_UI') },
  ];
  const goldenSource = GOLDEN('MINING_PROBE_LANDER');

  it('finds the binding, the golden hash and the UI by their export names, not by file name', () => {
    expect(
      gameFromSources({
        slug: 'mining-probe-lander',
        defSource: `kind: 'MINING_PROBE_LANDER',\n${DEF('MINING_PROBE_LANDER', 'LANDER_BINDING')}`,
        goldenSource,
        uiFiles,
      })
    ).toEqual({
      id: 'MINING_PROBE_LANDER',
      slug: 'mining-probe-lander',
      binding: 'LANDER_BINDING',
      golden: 'MINING_PROBE_LANDER_GOLDEN_HASH',
      uiModule: 'landerUi',
      uiExport: 'LANDER_UI',
    });
  });

  it('refuses a def whose kind does not match its folder', () => {
    expect(() =>
      gameFromSources({
        slug: 'cargo-snag',
        defSource: "kind: 'CARGO_SNAP';",
        goldenSource,
        uiFiles,
      })
    ).toThrow(/must declare kind: 'CARGO_SNAG'/);
  });

  it('refuses a def with no binding export', () => {
    expect(() =>
      gameFromSources({
        slug: 'cargo-snag',
        defSource: "kind: 'CARGO_SNAG';",
        goldenSource,
        uiFiles,
      })
    ).toThrow(/no \*_BINDING/);
  });

  it('refuses a slice with no golden hash', () => {
    expect(() =>
      gameFromSources({
        slug: 'cargo-snag',
        defSource: `kind: 'CARGO_SNAG';\n${DEF('CARGO_SNAG', 'CARGO_SNAG_BINDING')}`,
        goldenSource: 'export const x = 1;',
        uiFiles,
      })
    ).toThrow(/no \*_GOLDEN_HASH/);
  });

  it('refuses a folder with no UI export', () => {
    expect(() =>
      gameFromSources({
        slug: 'cargo-snag',
        defSource: `kind: 'CARGO_SNAG';\n${DEF('CARGO_SNAG', 'CARGO_SNAG_BINDING')}`,
        goldenSource: GOLDEN('CARGO_SNAG'),
        uiFiles: [{ name: 'view', source: 'export const x = 1;' }],
      })
    ).toThrow(/no \*_UI/);
  });
});

describe('rendering', () => {
  const games = [
    game('ALPHA_GAME', 'ALPHA_GAME_BINDING', 'alphaGameUi', 'ALPHA_GAME_UI'),
    game('BETA_GAME', 'BETA_GAME_BINDING', 'betaUi', 'BETA_GAME_UI'),
  ];

  it('renders the kind list one member per line, and the union from it', () => {
    expect(renderKinds(games)).toBe(
      "export const MINIGAME_KINDS = [\n  'ALPHA_GAME',\n  'BETA_GAME',\n] as const;\nexport type MinigameKind = (typeof MINIGAME_KINDS)[number];"
    );
  });

  it('renders each game golden hash entry', () => {
    expect(renderGoldens(games)).toBe(
      '  ALPHA_GAME: ALPHA_GAME_GOLDEN_HASH,\n  BETA_GAME: BETA_GAME_GOLDEN_HASH,'
    );
  });

  it('refuses an empty registry rather than write an invalid union', () => {
    expect(() => renderKinds([])).toThrow(/no minigame folder/);
  });
});

describe('spliceBlock', () => {
  const source = 'a\n// BEGIN GENERATED: X\nold\n// END GENERATED: X\nz\n';

  it('replaces only the body between the markers', () => {
    expect(spliceBlock(source, 'X', 'new one\nnew two')).toBe(
      'a\n// BEGIN GENERATED: X\nnew one\nnew two\n// END GENERATED: X\nz\n'
    );
  });

  it('throws when the block is missing', () => {
    expect(() => spliceBlock(source, 'Y', 'b')).toThrow(/cannot find the generated block Y/);
  });
});

describe('a registry on disk', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'minigame-registry-'));
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  const write = (file, text) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  };

  const block = (name) => `// BEGIN GENERATED: ${name}\n// END GENERATED: ${name}\n`;

  write(REGISTRY_FILES.kinds, `export type MinigameKind = 'STALE';\n${block('MINIGAME_KINDS')}`);
  write(
    REGISTRY_FILES.index,
    `${block('MINIGAME_IMPORTS')}export const MINIGAME_DEFS = {\n${block('MINIGAME_DEFS')}};\n` +
      `export const MINIGAME_GOLDEN_HASHES = {\n${block('MINIGAME_GOLDENS')}};\n`
  );
  write(REGISTRY_FILES.ui, `export const MINIGAME_UIS = {\n${block('MINIGAME_UIS')}};\n`);
  write(
    'src/minigames/beta-game/def.ts',
    `kind: 'BETA_GAME';\n${DEF('BETA_GAME', 'BETA_GAME_BINDING')}`
  );
  write('src/minigames/beta-game/golden.ts', GOLDEN('BETA_GAME'));
  write('src/minigames/beta-game/ui/betaUi.ts', UI('BETA_GAME_UI'));
  write('src/minigames/beta-game/ui/betaUi.test.ts', 'export const NOT_A_UI = 1;');
  write('src/minigames/host/README.md', 'the shell, not a game');

  it('finds the game folders, sorted by ID, and skips the shell', () => {
    expect(discoverGames(root).map((found) => found.id)).toEqual(['BETA_GAME']);
  });

  it('reports a stale block, then the rewrite makes it current', async () => {
    expect(await registryProblems(root)).toHaveLength(3);
    expect(await writeRegistry(root)).toHaveLength(3);
    expect(await registryProblems(root)).toEqual([]);
    const kinds = readFileSync(path.join(root, REGISTRY_FILES.kinds), 'utf8');
    expect(kinds).toContain("'BETA_GAME'");
    expect(kinds).toContain('export type MinigameKind = (typeof MINIGAME_KINDS)[number];');
    expect(readFileSync(path.join(root, REGISTRY_FILES.index), 'utf8')).toContain(
      "import { BETA_GAME_GOLDEN_HASH } from '@/minigames/beta-game/golden';"
    );
  });

  it('keeps the file end-of-line style', async () => {
    writeFileSync(
      path.join(root, REGISTRY_FILES.ui),
      'export const MINIGAME_UIS = {\r\n' + block('MINIGAME_UIS').replace(/\n/g, '\r\n') + '};\r\n'
    );
    await writeRegistry(root);
    expect(readFileSync(path.join(root, REGISTRY_FILES.ui), 'utf8')).toMatch(/\r\n/);
  });
});

describe('generateRegistry', () => {
  it('writes every generated block from the same game list', () => {
    const sources = {
      [REGISTRY_FILES.kinds]:
        '// BEGIN GENERATED: MINIGAME_KINDS\n// END GENERATED: MINIGAME_KINDS',
      [REGISTRY_FILES.index]:
        '// BEGIN GENERATED: MINIGAME_IMPORTS\n// END GENERATED: MINIGAME_IMPORTS\n' +
        '// BEGIN GENERATED: MINIGAME_DEFS\n// END GENERATED: MINIGAME_DEFS\n' +
        '// BEGIN GENERATED: MINIGAME_GOLDENS\n// END GENERATED: MINIGAME_GOLDENS',
      [REGISTRY_FILES.ui]: '// BEGIN GENERATED: MINIGAME_UIS\n// END GENERATED: MINIGAME_UIS',
    };
    const games = [game('ALPHA_GAME', 'ALPHA_GAME_BINDING', 'alphaUi', 'ALPHA_GAME_UI')];
    const out = generateRegistry(sources, games);
    expect(out[REGISTRY_FILES.index]).toContain(
      "import { ALPHA_GAME_BINDING } from '@/minigames/alpha-game/def';"
    );
    expect(out[REGISTRY_FILES.index]).toContain(
      "import { ALPHA_GAME_GOLDEN_HASH } from '@/minigames/alpha-game/golden';"
    );
    expect(out[REGISTRY_FILES.index]).toContain('  ALPHA_GAME: ALPHA_GAME_BINDING,');
    expect(out[REGISTRY_FILES.index]).toContain('  ALPHA_GAME: ALPHA_GAME_GOLDEN_HASH,');
    expect(out[REGISTRY_FILES.ui]).toContain("import('@/minigames/alpha-game/ui/alphaUi')");
  });
});

describe('the committed registry', () => {
  it('matches the game folders', async () => {
    expect(await registryProblems(REPO)).toEqual([]);
  });
});
