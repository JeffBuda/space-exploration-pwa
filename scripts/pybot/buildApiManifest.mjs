// Writes pybot-stubs/manifest.json from the command registry (src/engine/commands.ts), or with --check fails when
// the committed manifest is missing or stale (rule R4 in scripts/pybot/api_contract.py). Run as `npm run pybot:manifest`
// and `npm run pybot:manifest -- --check`.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, '..', '..');
const REGISTRY_PATH = join(ROOT, 'src', 'engine', 'commands.ts');
const MANIFEST_PATH = join(ROOT, 'pybot-stubs', 'manifest.json');
const REGISTRY_RELATIVE = 'src/engine/commands.ts';

const ENTRY = /^ {2}([A-Z_]+): \{\n([\s\S]*?)^ {2}\},$/gm;
const PYBOT_SINGLE = /^[ \t]*pybot: '([a-z_][a-z0-9_]*)',$/m;
const PYBOT_ARRAY = /^[ \t]*pybot: \[([^\]]+)\],$/m;
const STRING_LITERAL = /'([a-z_][a-z0-9_]*)'/g;

/** Verbs intentionally backed by more than one engine action (API.md section 1). */
const SHARED_MULTI_ACTION_VERBS = new Set(['dismiss_notice']);

function pybotNamesOf(body) {
  const single = PYBOT_SINGLE.exec(body)?.[1];
  if (single !== undefined) return [single];
  const arrayBody = PYBOT_ARRAY.exec(body)?.[1];
  if (arrayBody === undefined) return [];
  return [...arrayBody.matchAll(STRING_LITERAL)].map((match) => match[1]);
}

/** The PyBot-named actions of the registry, sorted by PyBot name. An entry without a `pybot` line is not listed (PB-100). */
export function registryCommands(source) {
  const lf = source.replace(/\r\n/g, '\n');
  const raw = [...lf.matchAll(ENTRY)].flatMap(([, action, body]) =>
    pybotNamesOf(body).map((pybot) => ({ action, pybot }))
  );
  const seen = new Map();
  const commands = [];
  for (const entry of raw) {
    if (seen.has(entry.pybot)) {
      if (!SHARED_MULTI_ACTION_VERBS.has(entry.pybot)) {
        throw new Error(`pybot:manifest: two registry entries use the PyBot name ${entry.pybot}`);
      }
      continue;
    }
    seen.set(entry.pybot, entry.action);
    commands.push(entry);
  }
  return commands.sort((a, b) => (a.pybot < b.pybot ? -1 : a.pybot > b.pybot ? 1 : 0));
}

export function renderManifest(source) {
  const manifest = { generatedFrom: REGISTRY_RELATIVE, commands: registryCommands(source) };
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

export function manifestMatches(committed, rendered) {
  return committed !== null && committed.replace(/\r\n/g, '\n') === rendered.replace(/\r\n/g, '\n');
}

function run(argv) {
  const rendered = renderManifest(readFileSync(REGISTRY_PATH, 'utf8'));
  if (!argv.includes('--check')) {
    mkdirSync(dirname(MANIFEST_PATH), { recursive: true });
    writeFileSync(MANIFEST_PATH, rendered);
    console.log('pybot:manifest: wrote pybot-stubs/manifest.json from the command registry.');
    return 0;
  }
  const committed = existsSync(MANIFEST_PATH) ? readFileSync(MANIFEST_PATH, 'utf8') : null;
  if (manifestMatches(committed, rendered)) {
    console.log('pybot:manifest: pybot-stubs/manifest.json matches the command registry.');
    return 0;
  }
  const reason = committed === null ? 'is missing' : 'is stale';
  console.error(`pybot:manifest: pybot-stubs/manifest.json ${reason}.`);
  console.error('pybot:manifest: run `npm run pybot:manifest` and commit the result.');
  return 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = run(process.argv.slice(2));
}
