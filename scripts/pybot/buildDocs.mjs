// Builds or verifies the PyBot documentation site (`mkdocs.pybot.yml` -> `dist-pybot-docs/`).
//
// Runs three stages in order:
//   1. `pybot:manifest --check`: verifies `pybot-stubs/manifest.json` matches `src/engine/commands.ts`
//   2. `scripts/pybot/api_contract.py`: verifies stubs, docstrings, and manifest agree (R1-R5, H1-H2)
//   3. `mkdocs build --strict -f mkdocs.pybot.yml`: builds the MkDocs + mkdocstrings site strictly
//
// Usage:
//   npm run pybot:docs:build            (requires mkdocs on PATH or MKDOCS_BIN)
//   npm run pybot:docs:check            (runs manifest + contract + strict mkdocs build when available)
//   npm run pybot:docs:check -- --require-mkdocs
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(here, '..', '..');
export const MKDOCS_CONFIG = join(ROOT, 'mkdocs.pybot.yml');
export const DOCS_DIR = join(ROOT, 'pybot-docs');
export const STUBS_DIR = join(ROOT, 'pybot-stubs', 'pybot');

const NAV_MD_PATH = /:\s+([A-Za-z0-9_/-]+\.md)\s*$/gm;
const MKDOCSTRINGS_REF = /^:::\s+pybot\.([a-z_][a-z0-9_]*(?:\.[a-z_][a-z0-9_]*)*)\s*$/gm;

/** Extracts every Markdown file path listed in `mkdocs.pybot.yml`'s `nav:` section. */
export function parseNavDocs(yamlText) {
  const lf = yamlText.replace(/\r\n/g, '\n');
  return [...lf.matchAll(NAV_MD_PATH)].map((match) => match[1]);
}

/** Extracts every `::: pybot.<module>` reference from a Markdown document. */
export function parseMkdocstringsRefs(markdownText) {
  const lf = markdownText.replace(/\r\n/g, '\n');
  return [...lf.matchAll(MKDOCSTRINGS_REF)].map((match) => match[1]);
}

/** Validates that every nav page and `::: pybot.<module>` stub referenced by `mkdocs.pybot.yml` exists. */
export function validateDocsLayout({
  configPath = MKDOCS_CONFIG,
  docsDir = DOCS_DIR,
  stubsDir = STUBS_DIR,
} = {}) {
  const problems = [];
  if (!existsSync(configPath)) {
    return [`missing MkDocs config: ${configPath}`];
  }
  const configText = readFileSync(configPath, 'utf8');
  const navDocs = parseNavDocs(configText);
  if (navDocs.length === 0) {
    problems.push('mkdocs.pybot.yml lists no Markdown pages in nav');
  }
  for (const relativeDoc of navDocs) {
    const fullDoc = join(docsDir, relativeDoc);
    if (!existsSync(fullDoc)) {
      problems.push(`missing nav document: pybot-docs/${relativeDoc}`);
      continue;
    }
    const content = readFileSync(fullDoc, 'utf8');
    for (const moduleName of parseMkdocstringsRefs(content)) {
      const stubFile = join(stubsDir, ...moduleName.split('.')) + '.py';
      if (!existsSync(stubFile)) {
        problems.push(
          `pybot-docs/${relativeDoc} references missing stub pybot-stubs/pybot/${moduleName}.py`
        );
      }
    }
  }
  return problems;
}

export function resolvePythonBin(env = process.env, probe = spawnSync) {
  const candidates = [env.PYTHON_BIN, 'python3', 'python'].filter(Boolean);
  for (const candidate of candidates) {
    const res = probe(candidate, ['--version'], { stdio: 'ignore' });
    if (res.status === 0) return candidate;
  }
  return null;
}

export function resolveMkdocsBin(env = process.env, probe = spawnSync) {
  const candidates = [env.MKDOCS_BIN, 'mkdocs'].filter(Boolean);
  for (const candidate of candidates) {
    const res = probe(candidate, ['--version'], { stdio: 'ignore' });
    if (res.status === 0) return candidate;
  }
  return null;
}

function runStep(command, args, label) {
  const result = spawnSync(command, args, { cwd: ROOT, stdio: 'inherit' });
  if (result.status !== 0) {
    console.error(`pybot:docs: ${label} failed (exit ${result.status ?? 'signal'}).`);
    return false;
  }
  return true;
}

function run(argv) {
  const checkOnly = argv.includes('--check');
  const requireMkdocs = !checkOnly || argv.includes('--require-mkdocs');

  const layoutProblems = validateDocsLayout();
  if (layoutProblems.length > 0) {
    for (const problem of layoutProblems) {
      console.error(`pybot:docs: ${problem}`);
    }
    return 1;
  }

  if (
    !runStep(
      process.execPath,
      ['scripts/pybot/syncDocs.mjs', '--check'],
      'source-derived docs sync check'
    )
  ) {
    return 1;
  }

  const pythonBin = resolvePythonBin();
  if (pythonBin === null) {
    console.error('pybot:docs: Python 3 is required to run scripts/pybot/api_contract.py.');
    return 1;
  }
  if (!runStep(pythonBin, ['scripts/pybot/api_contract.py'], 'API contract check')) {
    return 1;
  }

  const mkdocsBin = resolveMkdocsBin();
  if (mkdocsBin === null) {
    if (requireMkdocs) {
      console.error(
        'pybot:docs: mkdocs not found on PATH (or MKDOCS_BIN). Install with `pip install --only-binary :all: -r requirements-docs.txt`.'
      );
      return 1;
    }
    console.log(
      'pybot:docs: layout, manifest, and API contract passed (mkdocs not installed locally; strict site build runs in Pages deploy).'
    );
    return 0;
  }

  if (!runStep(mkdocsBin, ['build', '--strict', '-f', 'mkdocs.pybot.yml'], 'mkdocs strict build')) {
    return 1;
  }

  console.log('pybot:docs: manifest, API contract, and strict MkDocs build succeeded.');
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = run(process.argv.slice(2));
}
