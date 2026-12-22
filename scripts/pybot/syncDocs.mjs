// Generates source-derived PyBot documentation directly from TypeScript source files:
//   1. `pybot-stubs/manifest.json` from `src/engine/commands.ts`
//   2. `pybot-docs/reference/runtime-reference.md` from live VM, PlayKit, grammar, and probe sources
//
// Usage:
//   npm run pybot:docs:sync             (writes updated files)
//   npm run pybot:docs:sync -- --check  (exits 1 if any generated file is stale)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import prettier from 'prettier';
import { manifestMatches, renderManifest } from './buildApiManifest.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(here, '..', '..');

const PATHS = {
  commands: join(ROOT, 'src', 'engine', 'commands.ts'),
  manifest: join(ROOT, 'pybot-stubs', 'manifest.json'),
  verbTable: join(ROOT, 'src', 'pybot', 'verbs', 'table.ts'),
  querySpec: join(ROOT, 'src', 'pybot', 'queries', 'spec.ts'),
  names: join(ROOT, 'src', 'pybot', 'check', 'names.ts'),
  keywords: join(ROOT, 'src', 'pybot', 'grammar', 'keywords.ts'),
  limits: join(ROOT, 'src', 'pybot', 'limits.ts'),
  probeBearing: join(ROOT, 'src', 'engine', 'probeBearing.ts'),
  runtimeRef: join(ROOT, 'pybot-docs', 'reference', 'runtime-reference.md'),
};

const lf = (text) => text.replace(/\r\n/g, '\n');

function extractStringArray(source, constName) {
  const regex = new RegExp(
    `const ${constName}[^=]*=\\s*(?:Object\\.freeze\\()?\\[([\\s\\S]*?)\\]\\)?`,
    'm'
  );
  const match = regex.exec(lf(source));
  if (!match) throw new Error(`syncDocs: could not find array ${constName}`);
  return [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

function extractNumericMap(source, constName) {
  const regex = new RegExp(
    `const ${constName}[^=]*=\\s*Object\\.freeze\\(\\{([\\s\\S]*?)\\}\\)`,
    'm'
  );
  const match = regex.exec(lf(source));
  if (!match) throw new Error(`syncDocs: could not find object ${constName}`);
  const entries = [];
  for (const line of match[1].split('\n')) {
    const m = /^\s*([a-zA-Z0-9_]+):\s*([^,]+),?\s*$/.exec(line);
    if (m) entries.push([m[1], m[2].trim()]);
  }
  return Object.fromEntries(entries);
}

/** Parses `VERB_SPECS` from `src/pybot/verbs/table.ts`. */
export function parseVerbTable(source) {
  const blockMatch = /export const VERB_SPECS[\s\S]*?Object\.freeze\(\[([\s\S]*?)\]\);/.exec(
    lf(source)
  );
  if (!blockMatch) throw new Error('syncDocs: could not find VERB_SPECS');
  const chunks = blockMatch[1]
    .split(/(?=^ {2}verb\()/m)
    .filter((chunk) => /^\s*verb\(/.test(chunk));
  const entries = [];
  for (const chunk of chunks) {
    const head = /verb\(\s*'([a-z_]+)',\s*\[([\s\S]*?)\],([\s\S]*)$/.exec(chunk);
    if (!head) continue;
    const [, name, paramsRaw, plansRaw] = head;
    const params = [...paramsRaw.matchAll(/(str|int)\('([a-z_]+)'\)/g)].map(
      ([, kind, paramName]) => `${paramName}: ${kind}`
    );
    const actions = [...plansRaw.matchAll(/plans\(\s*'([A-Z_]+)'/g)].map(([, action]) => action);
    entries.push({ name, params, actions });
  }
  if (entries.length === 0) throw new Error('syncDocs: parsed zero verbs from VERB_SPECS');
  return entries;
}

/** Parses `QUERY_SPECS` from `src/pybot/queries/spec.ts`. */
export function parseQuerySpecs(source) {
  const blockMatch = /const QUERY_SPECS[\s\S]*?Object\.freeze\(\{([\s\S]*?)\}\);/.exec(lf(source));
  if (!blockMatch) throw new Error('syncDocs: could not find QUERY_SPECS');
  const entries = [];
  const rowRegex = /^\s*([a-z_]+):\s*\{\s*params:\s*\[([^\]]*)\],\s*cost:\s*(\d+)\s*\},?$/gm;
  for (const match of blockMatch[1].matchAll(rowRegex)) {
    const [, name, paramsRaw, costRaw] = match;
    const params = [...paramsRaw.matchAll(/'([a-z_]+)'/g)].map(([, param]) => `${param}: str`);
    entries.push({ name, params, cost: Number(costRaw) });
  }
  if (entries.length === 0) throw new Error('syncDocs: parsed zero queries from QUERY_SPECS');
  return entries;
}

/** Parses `PROBE_SPECS` from `src/engine/probeBearing.ts`. */
export function parseProbeSpecs(source) {
  const blockMatch = /export const PROBE_SPECS[\s\S]*?=\s*\{([\s\S]*?)\n\};/.exec(lf(source));
  if (!blockMatch) throw new Error('syncDocs: could not find PROBE_SPECS');
  const entries = [];
  const tierRegex = /([a-z0-9_]+):\s*\{([\s\S]*?)\n {2}\},/g;
  for (const match of blockMatch[1].matchAll(tierRegex)) {
    const [, tierId, body] = match;
    const name = /name:\s*'([^']+)'/.exec(body)?.[1] ?? tierId;
    const costCredits = Number(/costCredits:\s*(\d+)/.exec(body)?.[1] ?? 0);
    const maxRangeLY = Number(/maxRangeLY:\s*(\d+)/.exec(body)?.[1] ?? 0);
    const secondsPerLY = Number(/secondsPerLY:\s*(\d+)/.exec(body)?.[1] ?? 0);
    entries.push({ tierId, name, costCredits, maxRangeLY, secondsPerLY });
  }
  if (entries.length === 0) throw new Error('syncDocs: parsed zero tiers from PROBE_SPECS');
  return entries;
}

function evalLimitExpr(expr, baseLimits = {}) {
  const cleaned = expr.replace(/_/g, '');
  if (/^\d+$/.test(cleaned)) return Number(cleaned);
  const mul = /^(\d+)\s*\*\s*(\d+)$/.exec(cleaned);
  if (mul) return Number(mul[1]) * Number(mul[2]);
  const ref = /^PYBOT_LIMITS\.([a-zA-Z0-9_]+)$/.exec(cleaned);
  if (ref && ref[1] in baseLimits) return baseLimits[ref[1]];
  return cleaned;
}

function formatNumber(value) {
  return typeof value === 'number' ? value.toLocaleString('en-US') : String(value);
}

/** Renders `pybot-docs/reference/runtime-reference.md` purely from the provided source files. */
export async function renderRuntimeReference(sources, formatter = prettier) {
  const verbs = parseVerbTable(sources.verbTable);
  const queries = parseQuerySpecs(sources.querySpec);
  const keywords = extractStringArray(sources.keywords, 'KEYWORDS');
  const hostGlobals = extractStringArray(sources.names, 'HOST_GLOBALS');
  const allowedBuiltins = extractStringArray(sources.names, 'ALLOWED_BUILTINS');
  const unavailableBuiltins = extractStringArray(sources.names, 'UNAVAILABLE_BUILTINS');
  const submodules = extractStringArray(sources.names, 'PYBOT_SUBMODULES');
  const mathMembers = extractStringArray(sources.names, 'MATH_MEMBERS');
  const randomMembers = extractStringArray(sources.names, 'RANDOM_MEMBERS');
  const helpers = extractStringArray(sources.names, 'HELPERS');
  const telemetryMembers = extractStringArray(sources.names, 'PYBOT_TELEMETRY_MEMBERS');
  const sensorsMembers = extractStringArray(sources.names, 'PYBOT_SENSORS_MEMBERS');
  const navMembers = extractStringArray(sources.names, 'PYBOT_NAV_MEMBERS');
  const logMembers = extractStringArray(sources.names, 'PYBOT_LOG_MEMBERS');
  const memoryMembers = extractStringArray(sources.names, 'PYBOT_MEMORY_MEMBERS');
  const debugMembers = extractStringArray(sources.names, 'PYBOT_DEBUG_MEMBERS');
  const probeTiers = parseProbeSpecs(sources.probeBearing);
  const probeDirections = extractStringArray(sources.probeBearing, 'PROBE_DIRECTIONS');

  const rawLimits = extractNumericMap(sources.limits, 'PYBOT_LIMITS');
  const baseLimits = Object.fromEntries(
    Object.entries(rawLimits).map(([k, v]) => [k, evalLimitExpr(v)])
  );
  const shipLimits = Object.fromEntries(
    Object.entries(extractNumericMap(sources.limits, 'DEFAULT_VM_LIMITS')).map(([k, v]) => [
      k,
      evalLimitExpr(v, baseLimits),
    ])
  );
  const probeLimits = Object.fromEntries(
    Object.entries(extractNumericMap(sources.limits, 'PROBE_VM_LIMITS')).map(([k, v]) => [
      k,
      evalLimitExpr(v, baseLimits),
    ])
  );

  const verbRows = verbs
    .map(
      (v) =>
        `| \`${v.name}(${v.params.join(', ')})\` | ${v.actions.map((a) => `\`${a}\``).join(', ')} |`
    )
    .join('\n');

  const queryRows = queries
    .map((q) => `| \`${q.name}(${q.params.join(', ')})\` | \`${q.cost}\` |`)
    .join('\n');

  const moduleRows = [
    ['math', mathMembers],
    ['random', randomMembers],
    ['pybot.state', hostGlobals],
    ['pybot.commands', verbs.map((v) => v.name)],
    ['pybot.queries', queries.map((q) => q.name)],
    ['pybot.helpers', helpers],
    ['pybot.telemetry', telemetryMembers],
    ['pybot.sensors', sensorsMembers],
    ['pybot.nav', navMembers],
    ['pybot.log', logMembers],
    ['pybot.memory', memoryMembers],
    ['pybot.debug', debugMembers],
  ]
    .map(([mod, members]) => `| \`${mod}\` | ${members.map((m) => `\`${m}\``).join(', ')} |`)
    .join('\n');

  const probeRows = probeTiers
    .map(
      (tier) =>
        `| \`${tier.tierId}\` | ${tier.name} | \`${formatNumber(tier.costCredits)}\` cr | \`${formatNumber(tier.maxRangeLY)}\` LY | \`${formatNumber(tier.secondsPerLY)}\` s/LY |`
    )
    .join('\n');

  const markdown = [
    '<!-- GENERATED BY `npm run pybot:docs:sync` — DO NOT EDIT BY HAND -->',
    '',
    '# Live Runtime Reference Tables',
    '',
    'This page is generated directly from the TypeScript source of truth (`src/pybot/` and `src/engine/`) by `npm run pybot:docs:sync` so tables stay in sync with every code change.',
    '',
    `## Ship Commands (${verbs.length})`,
    '',
    '| Python Signature | Engine Action(s) |',
    '| --- | --- |',
    verbRows,
    '',
    `## Native Queries (${queries.length})`,
    '',
    '| Query Signature | Instruction Cost |',
    '| --- | --- |',
    queryRows,
    '',
    `## Whitelisted Modules & Exported Members (${submodules.length} \`pybot.*\` submodules + \`math\`, \`random\`)`,
    '',
    '| Module | Members |',
    '| --- | --- |',
    moduleRows,
    '',
    '## VM Budgets & Source Limits',
    '',
    '| Limit | Ship AutoPylot | Recon Probe |',
    '| --- | --- | --- |',
    `| Instructions per run | \`${formatNumber(shipLimits.instructions)}\` | \`${formatNumber(probeLimits.instructions)}\` |`,
    `| Max call depth | \`${formatNumber(shipLimits.callDepth)}\` frames | \`${formatNumber(probeLimits.callDepth)}\` frames |`,
    `| Allocations per run | \`${formatNumber(shipLimits.allocations)}\` | \`${formatNumber(probeLimits.allocations)}\` |`,
    `| Copied elements per run | \`${formatNumber(shipLimits.copiedElements)}\` | \`${formatNumber(probeLimits.copiedElements)}\` |`,
    `| Persistent JSON memory | \`${formatNumber(shipLimits.memoryBytes)}\` bytes | \`${formatNumber(probeLimits.memoryBytes)}\` bytes |`,
    `| Probe log lines per run | \`${formatNumber(shipLimits.logLines)}\` | \`${formatNumber(probeLimits.logLines)}\` |`,
    `| Source size cap | \`${formatNumber(baseLimits.maxSourceChars)}\` chars | \`${formatNumber(baseLimits.maxSourceChars)}\` chars |`,
    `| Max lines / line length | \`${formatNumber(baseLimits.maxLines)}\` / \`${formatNumber(baseLimits.maxLineChars)}\` | \`${formatNumber(baseLimits.maxLines)}\` / \`${formatNumber(baseLimits.maxLineChars)}\` |`,
    `| Max block / bracket depth | \`${formatNumber(baseLimits.maxBlockDepth)}\` / \`${formatNumber(baseLimits.maxBracketDepth)}\` | \`${formatNumber(baseLimits.maxBlockDepth)}\` / \`${formatNumber(baseLimits.maxBracketDepth)}\` |`,
    `| Max string length / items | \`${formatNumber(baseLimits.maxStringChars)}\` / \`${formatNumber(baseLimits.maxItems)}\` | \`${formatNumber(baseLimits.maxStringChars)}\` / \`${formatNumber(baseLimits.maxItems)}\` |`,
    `| Print lines kept / width | \`${formatNumber(baseLimits.printLines)}\` × \`${formatNumber(baseLimits.printLineChars)}\` | \`${formatNumber(baseLimits.printLines)}\` × \`${formatNumber(baseLimits.printLineChars)}\` |`,
    '',
    `## Recon Probe Tiers (${probeTiers.length}) & Bearings`,
    '',
    '| Tier ID | Name | Cost | Max Range | Speed |',
    '| --- | --- | --- | --- | --- |',
    probeRows,
    '',
    `Compass bearings: ${probeDirections.map((d) => `\`${d}\``).join(', ')}.`,
    '',
    `## Reserved Python 3.12 Keywords (${keywords.length})`,
    '',
    keywords.map((k) => `\`${k}\``).join(', '),
    '',
    `## Builtins (${allowedBuiltins.length} Allowed / ${unavailableBuiltins.length} Refused)`,
    '',
    `- **Allowed:** ${allowedBuiltins.map((b) => `\`${b}\``).join(', ')}`,
    `- **Refused by Check:** ${unavailableBuiltins.map((b) => `\`${b}\``).join(', ')}`,
    '',
  ].join('\n');
  const config = await formatter.resolveConfig(PATHS.runtimeRef);
  return formatter.format(markdown, { ...config, filepath: PATHS.runtimeRef });
}

export function readLiveSources() {
  return {
    commands: readFileSync(PATHS.commands, 'utf8'),
    verbTable: readFileSync(PATHS.verbTable, 'utf8'),
    querySpec: readFileSync(PATHS.querySpec, 'utf8'),
    names: readFileSync(PATHS.names, 'utf8'),
    keywords: readFileSync(PATHS.keywords, 'utf8'),
    limits: readFileSync(PATHS.limits, 'utf8'),
    probeBearing: readFileSync(PATHS.probeBearing, 'utf8'),
  };
}

function fileMatches(path, expected) {
  if (!existsSync(path)) return false;
  return manifestMatches(readFileSync(path, 'utf8'), expected);
}

async function run(argv) {
  const checkOnly = argv.includes('--check');
  const sources = readLiveSources();
  const targets = [
    {
      label: 'pybot-stubs/manifest.json',
      path: PATHS.manifest,
      content: renderManifest(sources.commands),
    },
    {
      label: 'pybot-docs/reference/runtime-reference.md',
      path: PATHS.runtimeRef,
      content: await renderRuntimeReference(sources),
    },
  ];

  const stale = targets.filter((t) => !fileMatches(t.path, t.content));
  if (checkOnly) {
    if (stale.length === 0) {
      console.log(
        'pybot:docs:sync: generated manifest and runtime reference tables are up to date.'
      );
      return 0;
    }
    for (const item of stale) {
      console.error(`pybot:docs:sync: stale ${item.label}`);
    }
    console.error('pybot:docs:sync: run `npm run pybot:docs:sync` and commit the result.');
    return 1;
  }

  for (const item of stale) {
    mkdirSync(dirname(item.path), { recursive: true });
    writeFileSync(item.path, item.content);
  }
  console.log(
    stale.length === 0
      ? 'pybot:docs:sync: generated files were already up to date.'
      : `pybot:docs:sync: updated ${stale.map((item) => item.label).join(', ')}`
  );
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = await run(process.argv.slice(2));
}
