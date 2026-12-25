import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PROBE_TIER_IDS } from '@/engine/probeBearing';
import { checkSource } from './check/check';
import { ALLOWED_BUILTINS, HOST_GLOBALS, UNAVAILABLE_BUILTINS } from './check/names';
import { ENUM_MODULE_MEMBERS, ENUM_NAMES, enumMemberValue } from './check/enums';
import { V1_SUBMODULES } from './check/fluentNames';
import { KEYWORDS } from './grammar/keywords';
import { DEFAULT_VM_LIMITS, PROBE_VM_LIMITS } from './limits';
import { queryNames } from './queries/spec';
import { VERB_SPECS } from './verbs/table';
import type { ErrorKind } from './vm/errors';

const ROOT = process.cwd();
const DOCS_DIR = join(ROOT, 'pybot-docs');
const STUBS_DIR = join(ROOT, 'pybot-stubs', 'pybot');
const MKDOCS_CONFIG = readFileSync(join(ROOT, 'mkdocs.pybot.yml'), 'utf8');

const ALL_ERROR_KINDS: readonly ErrorKind[] = Object.freeze([
  'NameError',
  'UnboundLocalError',
  'TypeError',
  'ValueError',
  'IndexError',
  'KeyError',
  'AttributeError',
  'ZeroDivisionError',
  'OverflowError',
  'RecursionError',
  'SyntaxError',
  'ImportError',
  'ReturnTypeError',
  'BudgetExceeded',
  'AllocationLimit',
  'MemoryLimit',
  'MemoryTypeError',
  'CommandRejected',
  'NotYetSupported',
]);

function readDoc(relativePath: string): string {
  return readFileSync(join(DOCS_DIR, relativePath), 'utf8');
}

function collectFiles(dir: string, suffix: string): readonly string[] {
  return readdirSync(dir)
    .sort((a, b) => a.localeCompare(b))
    .flatMap((entry) => {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) {
        return collectFiles(full, suffix);
      }
      return entry.endsWith(suffix) ? [full] : [];
    });
}

interface ExampleBlock {
  readonly file: string;
  readonly index: number;
  readonly code: string;
}

function extractRunnableExamples(files: readonly string[]): readonly ExampleBlock[] {
  return files.flatMap((fullPath) => {
    const relative = fullPath.slice(ROOT.length + 1).replace(/\\/g, '/');
    const text = readFileSync(fullPath, 'utf8').replace(/\r\n/g, '\n');
    const matches = [...text.matchAll(/```python\n([\s\S]*?)```/g)];
    return matches
      .map((match, index) => ({ file: relative, index: index + 1, code: match[1] ?? '' }))
      .filter((block) => block.code.includes('def main():'));
  });
}

const ALL_DOC_FILES = collectFiles(DOCS_DIR, '.md');
const RUNNABLE_EXAMPLES = extractRunnableExamples(ALL_DOC_FILES);

describe('PyBot docs site configuration & IDE deep links', () => {
  it('configures mkdocs.pybot.yml to build pybot-docs/ with mkdocstrings from pybot-stubs/', () => {
    expect(MKDOCS_CONFIG).toContain('docs_dir: pybot-docs');
    expect(MKDOCS_CONFIG).toContain('site_dir: dist-pybot-docs');
    expect(MKDOCS_CONFIG).toContain(
      "site_url: !ENV [PYBOT_DOCS_SITE_URL, 'https://jeffbuda.github.io/space-exploration-pwa/pybot-docs/']"
    );
    expect(MKDOCS_CONFIG).toContain('mkdocstrings');
    expect(MKDOCS_CONFIG).toContain('paths: [pybot-stubs]');
  });

  it('keeps every nav Markdown target and mkdocstrings stub present on disk', () => {
    const navPaths = [
      ...MKDOCS_CONFIG.replace(/\r\n/g, '\n').matchAll(/:\s+([A-Za-z0-9_/-]+\.md)\s*$/gm),
    ].map((match) => match[1] ?? '');
    expect(navPaths.length).toBeGreaterThanOrEqual(9);
    for (const navPath of navPaths) {
      expect(existsSync(join(DOCS_DIR, navPath))).toBe(true);
      const content = readDoc(navPath);
      const refs = [
        ...content.replace(/\r\n/g, '\n').matchAll(/^:::\s+pybot\.([a-z0-9_.]+)\s*$/gm),
      ].map((match) => match[1] ?? '');
      for (const mod of refs) {
        const relPath = mod.split('.').join('/');
        expect(existsSync(join(STUBS_DIR, `${relPath}.py`))).toBe(true);
      }
    }
  });

  it('preserves every URL and heading anchor that PyBotIDE links to', () => {
    expect(existsSync(join(DOCS_DIR, 'index.md'))).toBe(true);
    expect(existsSync(join(DOCS_DIR, 'LANGUAGE.md'))).toBe(true);
    expect(existsSync(join(DOCS_DIR, 'API.md'))).toBe(true);
    expect(readDoc('LANGUAGE.md')).toContain('## 10. The ladder (after v1)');
  });
});

describe('PyBot docs example scripts pass live static Check with explicit imports', () => {
  it('verifies at least eight runnable Python scripts across pybot-docs/', () => {
    expect(RUNNABLE_EXAMPLES.length).toBeGreaterThanOrEqual(8);
  });

  it.each(RUNNABLE_EXAMPLES)('$file example #$index passes checkSource()', ({ code }) => {
    const outcome = checkSource(code);
    expect(outcome.ok ? [] : outcome.diagnostics).toEqual([]);
    expect(outcome.ok).toBe(true);
    expect(code).not.toContain('import *');
  });

  it('contains zero wildcard imports or lambda calls in pybot-stubs/pybot/', () => {
    const stubFiles = collectFiles(STUBS_DIR, '.py');
    expect(stubFiles.length).toBeGreaterThan(0);
    for (const file of stubFiles) {
      const content = readFileSync(file, 'utf8');
      expect(content).not.toContain('import *');
      expect(content).not.toMatch(/\blambda\b/);
    }
  });
});

describe('PyBot docs cover 100% of live language, VM, PlayKit, and probe surfaces', () => {
  const languageDoc = readDoc('LANGUAGE.md');
  const vmDoc = readDoc('VM.md');
  const apiDoc = readDoc('API.md');
  const ideDoc = readDoc('IDE.md');

  it('documents every Python 3.12 keyword from src/pybot/grammar/keywords.ts', () => {
    for (const keyword of KEYWORDS) {
      expect(languageDoc).toContain(`\`${keyword}\``);
    }
  });

  it('documents every allowed and unavailable builtin from src/pybot/check/names.ts', () => {
    for (const builtin of [...ALLOWED_BUILTINS, ...UNAVAILABLE_BUILTINS]) {
      expect(languageDoc).toContain(`\`${builtin}\``);
    }
  });

  it('documents every host global and PyBot virtual submodule', () => {
    for (const globalName of HOST_GLOBALS) {
      expect(apiDoc).toContain(`\`${globalName}\``);
      expect(languageDoc).toContain(`\`${globalName}\``);
    }
    for (const sub of V1_SUBMODULES.filter((name) => !ENUM_NAMES.includes(name))) {
      expect(languageDoc).toContain(`\`pybot.v1.${sub}\``);
    }
  });

  it('documents every ship verb, native query, and Recon Probe tier', () => {
    for (const spec of VERB_SPECS) {
      expect(apiDoc).toContain(`\`${spec.name}(`);
    }
    for (const query of queryNames()) {
      expect(apiDoc).toContain(`\`${query}(`);
    }
    for (const tier of PROBE_TIER_IDS) {
      expect(apiDoc).toContain(`\`${tier}\``);
    }
  });

  it('documents every VM error kind, ship/probe instruction caps, and PyBot IDE controls', () => {
    for (const kind of ALL_ERROR_KINDS) {
      expect(vmDoc).toContain(`\`${kind}\``);
    }
    expect(vmDoc).toContain(DEFAULT_VM_LIMITS.instructions.toLocaleString('en-US'));
    expect(vmDoc).toContain(PROBE_VM_LIMITS.instructions.toLocaleString('en-US'));
    expect(ideDoc).toContain('Trial run');
    expect(ideDoc).toContain('Load game save');
    expect(ideDoc).toContain('What the script sees');
    expect(ideDoc).toContain('Engine truth');
  });
});

/** The enum classes in the public stub: each class name, and its members as `[name, value]` in declaration order. */
function stubEnumClasses(
  source: string
): ReadonlyMap<string, readonly (readonly [string, string])[]> {
  const classes = new Map<string, (readonly [string, string])[]>();
  let current: (readonly [string, string])[] | undefined;
  for (const line of source.split('\n')) {
    const header = /^class (\w+)\(StrEnum\):/.exec(line);
    if (header?.[1] !== undefined) {
      current = [];
      classes.set(header[1], current);
    } else if (line.startsWith('class ')) {
      current = undefined;
    } else {
      const member = /^ {4}([A-Za-z_]\w*) = "([^"]*)"$/.exec(line);
      if (member?.[1] !== undefined && member[2] !== undefined && current !== undefined) {
        current.push([member[1], member[2]]);
      }
    }
  }
  return classes;
}

describe('the public enum stub matches the runtime enum tables member for member', () => {
  const enumStub = stubEnumClasses(
    readFileSync(join(STUBS_DIR, 'v1', 'enums.py'), 'utf8').replace(/\r\n/g, '\n')
  );

  it('declares exactly the enums the runtime exports from pybot.v1', () => {
    expect([...enumStub.keys()].sort()).toEqual([...ENUM_NAMES].sort());
  });

  it.each([...enumStub.keys()])(
    '%s has the same members and string values as the runtime',
    (name) => {
      const moduleName = `pybot.v1.${name}`;
      const members = enumStub.get(name) ?? [];
      expect(members.map(([member]) => member).sort()).toEqual(
        [...(ENUM_MODULE_MEMBERS[moduleName] ?? [])].sort()
      );
      for (const [member, value] of members) {
        expect(enumMemberValue(moduleName, member)).toBe(value);
      }
    }
  );
});
