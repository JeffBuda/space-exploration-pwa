// Writes pybot-stubs/manifest.json from the command registry (src/engine/commands.ts), or with --check fails when
// the committed manifest is missing or stale (docs/pybot/API-DOCS.md, rule R4). Run as `npm run pybot:manifest`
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
const PYBOT_NAME = /^[ \t]*pybot: '([a-z_][a-z0-9_]*)',$/m;

/** The PyBot-named actions of the registry, sorted by PyBot name. An entry without a `pybot` line is not listed (PB-100). */
export function registryCommands(source) {
  const lf = source.replace(/\r\n/g, '\n');
  const commands = [...lf.matchAll(ENTRY)].flatMap(([, action, body]) => {
    const pybot = PYBOT_NAME.exec(body)?.[1];
    return pybot === undefined ? [] : [{ action, pybot }];
  });
  const names = commands.map((command) => command.pybot);
  const duplicated = names.find((name, index) => names.indexOf(name) !== index);
  if (duplicated !== undefined) {
    throw new Error(`pybot:manifest: two registry entries use the PyBot name ${duplicated}`);
  }
  return commands.sort((a, b) => (a.pybot < b.pybot ? -1 : a.pybot > b.pybot ? 1 : 0));
}

export function renderManifest(source) {
  const manifest = { generatedFrom: REGISTRY_RELATIVE, commands: registryCommands(source) };
  return `${JSON.stringify(manifest, null, 2)}\n`;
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
  if (committed === rendered) {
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
