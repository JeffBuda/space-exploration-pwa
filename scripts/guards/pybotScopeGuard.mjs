import { git } from './shared.mjs';
import { parseDiff } from './minigameScopeGuard.mjs';
import { branchKindName, isProtectedPath, normalizePath } from './protectedConfigGuard.mjs';

// PyBot scope guard (docs/pybot/SAFETY.md, Scope guard). PyBot work and mobile-game work never share a PR.
export const GATES_FILE = 'docs/pybot/GATES.md';

const TERRITORY_PREFIXES = [
  'src/pybot/',
  'src/pybot-ide/',
  'pybot-ide/',
  'docs/pybot/',
  'scripts/pybot/',
  'tests/pybot/',
  'pybot-stubs/',
  'pybot-docs/',
];
const TERRITORY_FILES = [
  'vite.pybot-ide.config.ts',
  'playwright.pybot-ide.config.ts',
  'mkdocs.pybot.yml',
  'requirements-docs.txt',
];
const SHARED_LINE_FILES = [
  'package.json',
  'package-lock.json',
  'vite.config.ts',
  'stryker.config.mjs',
  'scripts/mutation-targets.mjs',
  'src/engine/commands.ts',
];
const DEPLOY_FILES = [
  '.github/workflows/deploy-pages.yml',
  '.github/workflows/manual-deploy-pages.yml',
  'src/lib/pwaManifest.ts',
];
const DIFFED_FILES = [...SHARED_LINE_FILES, ...DEPLOY_FILES];
const LOCK_FILE = 'package-lock.json';
const ALLOWED_NEW_DEPENDENCIES = [
  /^peggy$/,
  /^@codemirror\//,
  /^@lezer\/python$/,
  /^fake-indexeddb$/,
  /^@lezer\/common$/,
  /^@lezer\/highlight$/,
  /^@lezer\/lr$/,
  /^@marijn\/find-cluster-break$/,
  /^crelt$/,
  /^style-mod$/,
  /^w3c-keyname$/,
];

const MENTIONS_PYBOT = /pybot/i;
const MENTIONS_PYBOT_IDE = /pybot-ide/i;
const DEPENDENCY_LINE = /^\s*"((?:@[^"/]+\/)?[^"/]+)":\s*"[^"]*",?\s*$/;
const LOCK_HEADER = /"node_modules\/((?:@[^"/]+\/)?[^"/]+)":/;

export const isPyBotTerritory = (path) =>
  TERRITORY_PREFIXES.some((prefix) => path.startsWith(prefix)) || TERRITORY_FILES.includes(path);
const isSharedFile = (path) => SHARED_LINE_FILES.includes(path);
const isDeployFile = (path) => DEPLOY_FILES.includes(path);
const isAllowedDependency = (name) =>
  ALLOWED_NEW_DEPENDENCIES.some((pattern) => pattern.test(name));
const changedLines = (diff) => [...diff.added, ...diff.removed];

export function classifyBranch(branch) {
  const name = branchKindName(branch);
  if (name.startsWith('pybot-deploy/')) return 'deploy';
  if (name.startsWith('pybot-integration/')) return 'integration';
  if (name.startsWith('pybot/')) return 'pybot';
  if (['lint/', 'guards/', 'slop-guard/'].some((prefix) => name.startsWith(prefix)))
    return 'guardrail';
  return 'other';
}

/** Both paths of a rename count as changes; each row is a status code then one or two paths. */
export function parseChanges(text) {
  return text
    .split('\n')
    .filter(Boolean)
    .flatMap((row) => row.split('\t').slice(1));
}

/** The status of each gate in the base branch's GATES.md; only the exact word `approved` counts. */
export function parseGates(text) {
  const gates = {};
  for (const line of text.split('\n')) {
    const cells = line.split('|').map((cell) => cell.trim());
    if (cells.length >= 3 && /^G[1-3]$/.test(cells[1])) {
      gates[cells[1]] = cells[2] === 'approved' ? 'approved' : 'pending';
    }
  }
  return gates;
}

function gateProblems(gate, gates) {
  return gates[gate] === 'approved'
    ? []
    : [`${gate} is not approved in ${GATES_FILE} on the base branch`];
}

function lockProblems(diff) {
  const names = changedLines(diff)
    .map((line) => LOCK_HEADER.exec(line)?.[1])
    .filter((name) => name !== undefined && !isAllowedDependency(name));
  return [...new Set(names)].map((name) => `lock entry ${name} is not on the PyBot allowlist`);
}

function sharedLineProblem(line) {
  if (MENTIONS_PYBOT.test(line)) return [];
  const dependency = DEPENDENCY_LINE.exec(line);
  if (dependency) {
    return isAllowedDependency(dependency[1])
      ? []
      : [`dependency ${dependency[1]} is not on the PyBot allowlist`];
  }
  return [`a changed line does not mention pybot: ${line.trim()}`];
}

function sharedFileProblems(file, diff) {
  if (file === LOCK_FILE) return lockProblems(diff);
  return [...new Set(changedLines(diff).flatMap(sharedLineProblem))];
}

const outside = (paths, message) => paths.map((path) => `${path} ${message}`);

function otherProblems({ paths, sharedDiffs }) {
  const pybotLines = Object.entries(sharedDiffs)
    .filter(
      ([file, diff]) =>
        isSharedFile(file) && changedLines(diff).some((line) => MENTIONS_PYBOT.test(line))
    )
    .map(
      ([file]) =>
        `${file} adds or removes a line that mentions pybot; only a pybot/ branch may change PyBot lines of a shared file`
    );
  return [
    ...outside(
      paths.filter(isPyBotTerritory),
      'is PyBot territory; PyBot changes go on a pybot/ branch'
    ),
    ...pybotLines,
  ];
}

function pybotProblems({ paths, sharedDiffs }) {
  const rest = paths.filter((path) => !isPyBotTerritory(path) && !isSharedFile(path));
  const shared = Object.entries(sharedDiffs)
    .filter(([file]) => isSharedFile(file))
    .flatMap(([file, diff]) =>
      sharedFileProblems(file, diff).map((problem) => `${file}: ${problem}`)
    );
  return [
    ...outside(
      rest,
      'is outside PyBot territory; a pybot/ branch may change only PyBot paths and PyBot lines of shared files'
    ),
    ...shared,
  ];
}

function guardrailProblems({ paths }) {
  return outside(
    paths.filter(isPyBotTerritory),
    'is PyBot territory; a guardrail branch may not change it'
  );
}

function deployProblems({ paths, sharedDiffs, gates }) {
  const notDeploy = paths.filter((path) => !isDeployFile(path));
  const unrelatedLines = DEPLOY_FILES.filter((file) => sharedDiffs[file]).flatMap((file) =>
    changedLines(sharedDiffs[file])
      .filter((line) => !MENTIONS_PYBOT_IDE.test(line))
      .map((line) => `${file}: a changed line does not mention pybot-ide: ${line.trim()}`)
  );
  return [
    ...gateProblems('G1', gates),
    ...outside(notDeploy, 'is not in the deploy set'),
    ...unrelatedLines,
  ];
}

function integrationProblems({ paths, gates }) {
  return [
    ...gateProblems('G2', gates),
    ...outside(paths.filter(isProtectedPath), 'is a guardrail file; Phase 8 may not change it'),
  ];
}

const RULES = {
  other: otherProblems,
  pybot: pybotProblems,
  guardrail: guardrailProblems,
  deploy: deployProblems,
  integration: integrationProblems,
};

/** Pure: the verdict for one branch. `sharedDiffs` holds the added and removed lines of each changed file. */
export function judgeScope({ branch, files, sharedDiffs = {}, gates = {} }) {
  const kind = classifyBranch(branch);
  const paths = [...new Set(files.map(normalizePath).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b)
  );
  const problems = RULES[kind]({ paths, sharedDiffs, gates });
  return { kind, problems };
}

function tryGit(args) {
  try {
    return git(args);
  } catch {
    return null;
  }
}

function gatesAt(base) {
  const text = tryGit(['show', `${base}:${GATES_FILE}`]);
  return text === null ? {} : parseGates(text);
}

function sharedDiffsAt(base, changed) {
  return Object.fromEntries(
    DIFFED_FILES.filter((file) => changed.includes(file)).map((file) => [
      file,
      parseDiff(git(['diff', '-U0', '-M', `${base}...HEAD`, '--', file])),
    ])
  );
}

/** The problems with the current branch against `base`, read from the base branch's GATES.md. */
export function scopeProblems({ branch, base }) {
  const names = tryGit(['diff', '--name-status', '-M', `${base}...HEAD`]);
  if (names === null) {
    return [`cannot compare HEAD with ${base}; fetch the base branch first`];
  }
  const files = parseChanges(names);
  const sharedDiffs = sharedDiffsAt(base, files.map(normalizePath));
  return judgeScope({ branch, files, sharedDiffs, gates: gatesAt(base) }).problems;
}
