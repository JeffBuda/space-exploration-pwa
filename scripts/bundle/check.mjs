// Verifies one built bundle before it is zipped or published.
//
//   node scripts/bundle/check.mjs <bundle dir> --base=/repo/dev/ --site-base=/repo/
//
// Exits 1 and lists every problem. The leak scan is the guard against a hardcoded absolute path
// sending a snapshot's user to another version's files.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import {
  CHANNELS,
  REQUIRED_FILES,
  RESERVED_TOP_LEVEL,
  SEPARATE_PARTS,
  storageNamespace,
} from './bundleSpec.mjs';

const TEXT_FILE = /\.(?:html|js|mjs|css|json|webmanifest|txt|xml|svg)$/;
const ROOT_RELATIVE_ATTRIBUTE = /\b(?:src|href)="(\/[^"]*)"/g;

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else yield full;
  }
}

function readJson(path, problems, label) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    problems.push(`${label} is not valid JSON: ${error.message}`);
    return null;
  }
}

function checkMetadata(dir, base, problems) {
  if (!existsSync(join(dir, 'bundle.json'))) return null;
  const meta = readJson(join(dir, 'bundle.json'), problems, 'bundle.json');
  if (meta === null) return null;
  if (meta.base !== base) problems.push(`bundle.json base is ${meta.base}, expected ${base}`);
  if (!CHANNELS.includes(meta.channel))
    problems.push(`bundle.json channel ${meta.channel} is unknown`);
  for (const field of ['version', 'sha', 'builtAt']) {
    if (typeof meta[field] !== 'string' || meta[field] === '') {
      problems.push(`bundle.json lacks ${field}`);
    }
  }
  return meta;
}

const NAMESPACED_PARTS = [
  { label: 'game', dir: 'assets' },
  { label: 'pybot-ide', dir: 'pybot-ide/assets' },
  { label: 'storybook', dir: 'storybook' },
];

const quotedIn = (text, value) =>
  [`"${value}"`, `'${value}'`, `\`${value}\``].some((q) => text.includes(q));

function partMentions(dir, value) {
  return (
    existsSync(dir) &&
    [...walk(dir)].some(
      (file) => file.endsWith('.js') && quotedIn(readFileSync(file, 'utf8'), value)
    )
  );
}

/**
 * Saves of different bundles must not meet: dev and snapshots get a storage namespace, and the
 * build must have compiled it into the game, the IDE and Storybook (which writes the same stores).
 */
function checkNamespace(dir, meta, problems) {
  const expected = storageNamespace(meta.channel, meta.version);
  if (meta.storageNs !== expected) {
    problems.push(`bundle.json storageNs is "${meta.storageNs}", expected "${expected}"`);
  }
  if (expected === '') return;
  for (const { label, dir: partDir } of NAMESPACED_PARTS) {
    if (!partMentions(join(dir, partDir), expected)) {
      problems.push(`${label} was built without the storage namespace ${expected}`);
    }
  }
}

function checkManifest(dir, base, problems) {
  if (!existsSync(join(dir, 'manifest.webmanifest'))) return;
  const manifest = readJson(join(dir, 'manifest.webmanifest'), problems, 'manifest.webmanifest');
  if (manifest === null) return;
  if (manifest.scope !== base)
    problems.push(`manifest scope is ${manifest.scope}, expected ${base}`);
  if (manifest.start_url !== base) {
    problems.push(`manifest start_url is ${manifest.start_url}, expected ${base}`);
  }
}

/** The game's service worker must not precache Storybook, the IDE or the docs. */
function checkPrecache(dir, problems) {
  if (!existsSync(join(dir, 'sw.js'))) return;
  const sw = readFileSync(join(dir, 'sw.js'), 'utf8');
  for (const part of SEPARATE_PARTS) {
    if (new RegExp(`["']?url["']?\\s*:\\s*["']${part}/`).test(sw)) {
      problems.push(`sw.js precaches ${part}/; build the game first, then add the other parts`);
    }
  }
}

function checkReserved(dir, problems) {
  for (const name of RESERVED_TOP_LEVEL) {
    if (existsSync(join(dir, name))) problems.push(`bundle contains the reserved path ${name}`);
  }
}

function checkRootRelativeUrls(dir, base, problems) {
  if (!existsSync(join(dir, 'index.html'))) return;
  const html = readFileSync(join(dir, 'index.html'), 'utf8');
  for (const match of html.matchAll(ROOT_RELATIVE_ATTRIBUTE)) {
    if (!match[1].startsWith(base)) problems.push(`index.html links ${match[1]} outside ${base}`);
  }
}

/** Every mention of the site base in a nested bundle must stay inside that bundle's own base. */
function checkLeaks(dir, base, siteBase, problems) {
  if (base === siteBase) return;
  for (const file of walk(dir)) {
    if (!TEXT_FILE.test(file)) continue;
    const text = readFileSync(file, 'utf8');
    let index = text.indexOf(siteBase);
    while (index !== -1) {
      if (!text.startsWith(base, index)) {
        const relative = file.slice(dir.length + 1).replaceAll('\\', '/');
        problems.push(
          `${relative} mentions ${text.slice(index, index + 60).split(/\s/)[0]} outside ${base}`
        );
        break;
      }
      index = text.indexOf(siteBase, index + siteBase.length);
    }
  }
}

/** Returns the list of problems; an empty list means the bundle is publishable at `base`. */
export function checkBundle(dir, { base, siteBase }) {
  const problems = [];
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return [`${dir} is not a directory`];
  for (const file of REQUIRED_FILES) {
    if (!existsSync(join(dir, file))) problems.push(`missing ${file}`);
  }
  const meta = checkMetadata(dir, base, problems);
  if (meta !== null && CHANNELS.includes(meta.channel)) checkNamespace(dir, meta, problems);
  checkManifest(dir, base, problems);
  checkPrecache(dir, problems);
  checkReserved(dir, problems);
  checkRootRelativeUrls(dir, base, problems);
  checkLeaks(dir, base, siteBase, problems);
  return problems;
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { base: { type: 'string' }, 'site-base': { type: 'string' } },
  });
  const [dir] = positionals;
  if (!dir || !values.base || !values['site-base']) {
    console.error('usage: check.mjs <bundle dir> --base=<base> --site-base=<site base>');
    process.exit(2);
  }
  const problems = checkBundle(dir, { base: values.base, siteBase: values['site-base'] });
  for (const problem of problems) console.error(`FAIL ${problem}`);
  if (problems.length > 0) process.exit(1);
  console.log(`bundle ok: ${dir} at ${values.base}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
