import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(process.cwd(), 'src');
const MIN_FONT_PX = 12;
const ARBITRARY_SIZE = /text-\[(\d+(?:\.\d+)?)px\]/g;

/** WI-05 rebuilds the HUD; until then these two files keep their small text. */
const TYPE_FLOOR_ALLOWLIST: readonly string[] = [
  'components/game/TopHudBar.tsx',
  'components/game/HudChips.tsx',
];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    const isSource = path.endsWith('.tsx') || path.endsWith('.ts');
    const isExcluded = /\.(test|stories)\.tsx?$/.test(path);
    return isSource && !isExcluded ? [path] : [];
  });
}

function belowFloor(file: string): string[] {
  const source = readFileSync(file, 'utf8');
  return [...source.matchAll(ARBITRARY_SIZE)]
    .filter((match) => Number(match[1]) < MIN_FONT_PX)
    .map((match) => match[0]);
}

describe('type floor', () => {
  const files = [...sourceFiles(join(SRC, 'components')), ...sourceFiles(join(SRC, 'app'))];

  it('scans the component and app sources', () => {
    expect(files.length).toBeGreaterThan(50);
  });

  it('has no text-[Npx] below 12px outside the allowlist', () => {
    const offenders = files
      .filter((file) => !TYPE_FLOOR_ALLOWLIST.includes(relative(SRC, file).split('\\').join('/')))
      .flatMap((file) => belowFloor(file).map((hit) => `${relative(SRC, file)}: ${hit}`));
    expect(offenders).toEqual([]);
  });

  it('only allowlists files that exist', () => {
    for (const allowed of TYPE_FLOOR_ALLOWLIST) {
      expect(files).toContain(join(SRC, allowed));
    }
  });
});
