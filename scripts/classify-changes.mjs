#!/usr/bin/env node
// classify-changes.mjs
//
// Classifies the files changed in a pull request into CI change categories so
// every required-check job can gate its heavy steps on the categories that
// actually apply, instead of one blunt "code changed" flag.
//
// Categories (a file can belong to several of them):
//   - documentation    docs/**, screenshots/**, any *.md, agent-skill trees
//                      (.claude/**, .agents/**)             -> lightweight path
//   - application_source  src/ that is neither a test nor a story
//   - engine_core      non-test, non-story files under src/engine/ (a subset of
//                      application_source); these runs also set RUN_SLOW_TESTS=1
//   - unit_tests       vitest files: src/**/*.test.{ts,tsx},
//                      scripts/**/*.test.mjs, src/test/**
//   - e2e_tests        Playwright specs/helpers and playwright configs
//   - storybook        src/stories/**, .storybook/**, *.stories.{ts,tsx}
//   - storybook_audit  files that can change what the Storybook axe audit
//                      renders or how it runs: src/components/**, minigame
//                      UI, src/stories/**, src/index.css, .storybook/**,
//                      colocated *.stories.* / *.mdx, the audit specs and
//                      config, and the audit workflow itself
//   - tooling_config   build/lint/TS/Vite/PWA/Storybook/CI/guard configuration,
//                      scripts, package* files
//   - pybot_ide        PyBot territory that the PyBot IDE browser UAT covers
//                      (src/pybot/**, src/pybot-ide/**, pybot-ide/**, tests/pybot/**,
//                      the PyBot Playwright and Vite configs). It is a flag on top of
//                      the categories above: it never changes what else a file is.
//
// `any_code` is true unless every changed file is documentation-only. A docs-only
// PR still takes the lightweight fast path; test files, configuration files,
// scripts and workflow files are never documentation-only.
//
// Usage in CI (stdin = one changed file path per line, stdout = `name=value`
// lines appended to $GITHUB_OUTPUT):
//
//   printf '%s\n' "$CHANGED_FILES" | node scripts/classify-changes.mjs >> "$GITHUB_OUTPUT"
//
// The pure `classify(files)` export is covered by scripts/classify-changes.test.mjs.

// Agent-skill trees (.claude/skills/**, .agents/skills/**) are instructions
// for coding agents, never shipped app code or runtime configuration, so a
// skill-only PR takes the same lightweight path as a docs-only PR. Listed
// explicitly (not just via *.md) so a non-Markdown skill asset cannot fall
// through to the conservative application_source default below.
const DOCUMENTATION_GLOBS = ['docs/**', 'screenshots/**', '**/*.md', '.claude/**', '.agents/**'];

const UNIT_TEST_GLOBS = [
  'src/**/*.test.ts',
  'src/**/*.test.tsx',
  'scripts/**/*.test.mjs',
  'src/test/**',
];

const E2E_TEST_GLOBS = ['tests/e2e/**', 'playwright.config.ts', 'playwright.storybook.config.ts'];

const STORYBOOK_GLOBS = [
  'src/stories/**',
  '.storybook/**',
  'src/**/*.stories.ts',
  'src/**/*.stories.tsx',
];

const STORYBOOK_AUDIT_GLOBS = [
  'src/components/**',
  'src/minigames/*/ui/**',
  'src/stories/**',
  'src/index.css',
  'src/**/*.stories.js',
  'src/**/*.stories.jsx',
  'src/**/*.stories.mjs',
  'src/**/*.stories.ts',
  'src/**/*.stories.tsx',
  'src/**/*.mdx',
  '.storybook/**',
  'tests/e2e/accessibility.spec.ts',
  'tests/e2e/elemental-ui.spec.ts',
  'tests/e2e/minigame-sandbox.spec.ts',
  'playwright.storybook.config.ts',
  '.github/workflows/storybook-audit.yml',
];

const TOOLING_CONFIG_GLOBS = [
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'tsconfig.node.json',
  'vite.config.ts',
  'eslint.config.*',
  '.eslintrc*',
  'eslint-rules/**',
  'knip.json',
  'knip.production.json',
  '.dependency-cruiser.cjs',
  'prettier.config.js',
  'postcss.config.js',
  'pwa-assets.config.ts',
  'stryker.config.mjs',
  '.github/**',
  '.husky/**',
  'scripts/**',
];

const PYBOT_IDE_GLOBS = [
  'src/pybot/**',
  'src/pybot-ide/**',
  'pybot-ide/**',
  'tests/pybot/**',
  'playwright.pybot-ide.config.ts',
  'vite.pybot-ide.config.ts',
];

const SRC_PREFIX = 'src/';
const ENGINE_PREFIX = 'src/engine/';

export const CATEGORY_NAMES = [
  'application_source',
  'engine_core',
  'unit_tests',
  'e2e_tests',
  'storybook',
  'storybook_audit',
  'tooling_config',
  'pybot_ide',
  'documentation',
  'any_code',
];

/**
 * Turn a git-path glob (`**`, `*`, literal characters) into a whole-path regex.
 */
function globToRegex(glob) {
  let regex = '';
  let i = 0;
  while (i < glob.length) {
    const char = glob[i];
    if (char === '*' && glob[i + 1] === '*') {
      // `**` matches zero or more path segments:
      //   `a/**/b`  -> `a/(?:.*/)?b`        (a/b and a/x/b both match)
      //   `**/b`    -> `(?:.*/)?b`          (b and x/b both match)
      //   `a/**`    -> `a/.*`               (a and everything under it)
      if (i > 0 && glob[i - 1] === '/' && glob[i + 2] === '/') {
        regex += '(?:.*/)?';
        i += 3; // consume `**/`
      } else if (i === 0 && glob[i + 2] === '/') {
        regex += '(?:.*/)?';
        i += 3; // consume `**/`
      } else {
        regex += '.*';
        i += 2; // consume trailing `**`
      }
    } else if (char === '*') {
      regex += '[^/]*';
      i += 1;
    } else {
      regex += char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      i += 1;
    }
  }
  return new RegExp(`^${regex}$`);
}

const compiled = new Map([
  ['documentation', DOCUMENTATION_GLOBS.map(globToRegex)],
  ['unit_tests', UNIT_TEST_GLOBS.map(globToRegex)],
  ['e2e_tests', E2E_TEST_GLOBS.map(globToRegex)],
  ['storybook', STORYBOOK_GLOBS.map(globToRegex)],
  ['storybook_audit', STORYBOOK_AUDIT_GLOBS.map(globToRegex)],
  ['tooling_config', TOOLING_CONFIG_GLOBS.map(globToRegex)],
]);

const PYBOT_IDE_PATTERNS = PYBOT_IDE_GLOBS.map(globToRegex);

function matchesAny(file, patterns) {
  return patterns.some((pattern) => pattern.test(file));
}

/**
 * Classify a list of changed file paths (git-style, forward slashes).
 * Returns one boolean per category plus `any_code`.
 */
export function classify(files) {
  const flags = {
    application_source: false,
    engine_core: false,
    unit_tests: false,
    e2e_tests: false,
    storybook: false,
    storybook_audit: false,
    tooling_config: false,
    pybot_ide: false,
    documentation: false,
  };

  // Glob-matched categories (application_source is computed structurally below).
  const GLOB_CATEGORIES = [
    'documentation',
    'unit_tests',
    'e2e_tests',
    'storybook',
    'storybook_audit',
    'tooling_config',
  ];

  for (const rawFile of files) {
    const file = rawFile.replace(/\\/g, '/').replace(/\/$/, '');
    if (!file) continue;

    const matched = new Set(GLOB_CATEGORIES.filter((c) => matchesAny(file, compiled.get(c))));
    // A unit test under a UI folder cannot change what the audit renders.
    if (matched.has('unit_tests')) matched.delete('storybook_audit');
    for (const category of matched) flags[category] = true;
    // Kept out of `matched`: a PyBot file must still fall through to application_source below.
    if (matchesAny(file, PYBOT_IDE_PATTERNS)) flags.pybot_ide = true;

    // src/ that is neither a test nor a story is application source. An
    // unrecognized file is treated conservatively the same way: run every check
    // rather than silently skipping checks on an unfamiliar file. Decided per
    // file so one file's category never hides another file's.
    const inSrc = file === 'src' || file.startsWith(SRC_PREFIX);
    const isSrcSource = inSrc && !matched.has('unit_tests') && !matched.has('storybook');
    if (isSrcSource || matched.size === 0) {
      flags.application_source = true;
    }
    if (file.startsWith(ENGINE_PREFIX) && !matched.has('unit_tests') && !matched.has('storybook')) {
      flags.engine_core = true;
    }
  }

  return {
    ...flags,
    any_code:
      flags.application_source ||
      flags.unit_tests ||
      flags.e2e_tests ||
      flags.storybook ||
      flags.storybook_audit ||
      flags.tooling_config,
  };
}

/** CLI entry point: reads file paths from stdin, prints `name=value` lines. */
function main() {
  let input = '';
  process.stdin.on('data', (chunk) => {
    input += chunk;
  });
  process.stdin.on('end', () => {
    const files = input
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    const result = classify(files);
    for (const name of CATEGORY_NAMES) {
      process.stdout.write(`${name}=${result[name]}\n`);
    }
    const active = CATEGORY_NAMES.filter((name) => result[name]).join(', ') || '(docs-only)';
    process.stderr.write(`classify-changes: ${files.length} file(s) -> ${active}\n`);
  });
}

// Direct execution only: importing this module in tests does not run the CLI.
if (process.argv[1] && /[/\\]classify-changes\.mjs$/.test(process.argv[1])) {
  main();
}
