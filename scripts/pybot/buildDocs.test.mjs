import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  parseMkdocstringsRefs,
  parseNavDocs,
  resolveMkdocsBin,
  resolvePythonBin,
  validateDocsLayout,
} from './buildDocs.mjs';

describe('pybot:docs layout & parser helpers', () => {
  it('validates the live mkdocs.pybot.yml, pybot-docs/, and pybot-stubs/ cleanly', () => {
    expect(validateDocsLayout()).toEqual([]);
  });

  it('extracts top-level and nested nav Markdown paths across LF and CRLF', () => {
    const yaml =
      'nav:\r\n  - Home: index.md\r\n  - Ref:\r\n      - Cmds: reference/commands.md\r\n';
    expect(parseNavDocs(yaml)).toEqual(['index.md', 'reference/commands.md']);
  });

  it('extracts mkdocstrings pybot module references', () => {
    const md = '# Ref\n\n::: pybot.v1.commands\n\n::: pybot.v1.cargo\n';
    expect(parseMkdocstringsRefs(md)).toEqual(['v1.commands', 'v1.cargo']);
  });

  it('reports missing nav files and missing stub modules', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pybot-docs-test-'));
    try {
      const docsDir = join(dir, 'docs');
      const stubsDir = join(dir, 'stubs');
      mkdirSync(docsDir);
      mkdirSync(stubsDir);
      const configPath = join(dir, 'mkdocs.pybot.yml');
      writeFileSync(configPath, 'nav:\n  - Home: index.md\n  - Missing: gone.md\n');
      writeFileSync(join(docsDir, 'index.md'), '::: pybot.ghost_module\n');

      const problems = validateDocsLayout({ configPath, docsDir, stubsDir });
      expect(problems).toContain('missing nav document: pybot-docs/gone.md');
      expect(problems).toContain(
        'pybot-docs/index.md references missing stub pybot-stubs/pybot/ghost_module.py'
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('resolves explicit env binaries before falling back to PATH', () => {
    const fakeProbe = (bin) => ({
      status: bin === '/custom/mkdocs' || bin === '/custom/py' ? 0 : 1,
    });
    expect(resolveMkdocsBin({ MKDOCS_BIN: '/custom/mkdocs' }, fakeProbe)).toBe('/custom/mkdocs');
    expect(resolvePythonBin({ PYTHON_BIN: '/custom/py' }, fakeProbe)).toBe('/custom/py');
    expect(resolveMkdocsBin({}, () => ({ status: 1 }))).toBeNull();
    expect(resolvePythonBin({}, () => ({ status: 1 }))).toBeNull();
  });
});
