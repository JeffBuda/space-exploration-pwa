/**
 * Playwright cannot match `display-mode: standalone`, so nothing else would notice the
 * installed-app rule in index.css being dropped (Appendix A of docs/implementation-punchlist.md).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** The checkout is CRLF on some machines (.gitattributes eol=crlf); the rules read the same either way. */
const read = (file: string): string => readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const css = read('src/index.css');
const screen = read('src/components/layout/Screen.tsx');

/** The `{ … }` body that follows `opening`, with nested braces balanced. */
function blockAfter(source: string, opening: string): string {
  const start = source.indexOf(opening);
  expect(start, `"${opening}" is in the source`).toBeGreaterThanOrEqual(0);
  const open = source.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    if (source[i] === '}') depth -= 1;
    if (depth === 0) return source.slice(open + 1, i);
  }
  throw new Error(`unbalanced braces after "${opening}"`);
}

describe('shell height CSS', () => {
  it('defaults to the dynamic viewport, so a browser tab keeps its toolbars in account', () => {
    expect(blockAfter(css, ':root {\n    --shell-height')).toContain('--shell-height: 100dvh');
  });

  it('uses the large viewport only for an installed app narrower than the desktop deck', () => {
    const media = blockAfter(css, '@media (display-mode: standalone) and (max-width: 1279.98px)');
    expect(media).toMatch(
      /@supports \(height: 100lvh\)\s*\{\s*:root\s*\{\s*--shell-height: 100lvh;/
    );
    expect(media).not.toContain('100dvh');
  });

  it('sizes html, body and #root from the variable, and the shell too', () => {
    expect(css).toMatch(/html,\s*body,\s*#root\s*\{\s*height: var\(--shell-height\);/);
    expect(screen).toContain('h-(--shell-height)');
    expect(screen).not.toContain('h-dvh ');
  });
});
