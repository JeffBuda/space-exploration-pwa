// Assembles the published site from finished bundles:
//
//   <site>/                  the evergreen bundle (newest release, or main until a release exists)
//   <site>/dev/              the main bundle
//   <site>/prod/<version>/   the newest release snapshots
//   <site>/versions/         the version switcher page
//   <site>/versions.json     the same list for machines
//
//   node scripts/bundle/assemble.mjs --evergreen=<dir> --dev=<dir> --snapshots=<dir> --out=<dir>
//
// `--snapshots` holds one extracted bundle per folder. The output depends only on the bundles it is
// given, so any deploy run can rebuild the whole site and a cancelled run loses nothing.
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { MAX_SITE_BYTES, RETAINED_SNAPSHOTS, bundleBase } from './bundleSpec.mjs';
import { checkBundle } from './check.mjs';
import { buildVersionsModel, renderVersionsPage } from './versionsPage.mjs';

const readMeta = (dir) => JSON.parse(readFileSync(join(dir, 'bundle.json'), 'utf8'));

const newestFirst = (a, b) =>
  Date.parse(b.releasedAt ?? b.builtAt) - Date.parse(a.releasedAt ?? a.builtAt);

function directorySize(dir) {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    total += entry.isDirectory() ? directorySize(full) : statSync(full).size;
  }
  return total;
}

function loadBundle(dir, expectedChannel) {
  const meta = readMeta(dir);
  if (meta.channel !== expectedChannel) {
    throw new Error(`${dir} is a ${meta.channel} bundle, expected ${expectedChannel}`);
  }
  return { dir, meta };
}

function loadSnapshots(dir, keep) {
  const folders = existsSync(dir) ? readdirSync(dir).map((name) => join(dir, name)) : [];
  return folders
    .map((folder) => loadBundle(folder, 'snapshot'))
    .sort((a, b) => newestFirst(a.meta, b.meta))
    .slice(0, keep);
}

function themeColorOf(dir) {
  return JSON.parse(readFileSync(join(dir, 'manifest.webmanifest'), 'utf8')).theme_color;
}

function copyInto(from, to) {
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
}

function verifyAll(bundles, siteBase) {
  const problems = [];
  for (const { dir, meta } of bundles) {
    const base = bundleBase(siteBase, meta.channel, meta.version);
    for (const problem of checkBundle(dir, { base, siteBase })) problems.push(`${dir}: ${problem}`);
  }
  if (problems.length > 0) throw new Error(`bundle checks failed:\n${problems.join('\n')}`);
}

/** Builds the site into `out` and returns the published model. */
export function assembleSite({
  evergreen,
  dev,
  snapshots,
  out,
  keep = RETAINED_SNAPSHOTS,
  now = new Date(),
}) {
  const green = loadBundle(evergreen, 'evergreen');
  const main = loadBundle(dev, 'dev');
  const kept = loadSnapshots(snapshots, keep);
  const siteBase = green.meta.base;
  verifyAll([green, main, ...kept], siteBase);

  rmSync(out, { recursive: true, force: true });
  copyInto(green.dir, out);
  copyInto(main.dir, join(out, 'dev'));
  for (const { dir, meta } of kept) copyInto(dir, join(out, 'prod', meta.version));

  const model = buildVersionsModel({
    evergreen: green.meta,
    dev: main.meta,
    snapshots: kept.map((bundle) => bundle.meta),
    generatedAt: now.toISOString(),
  });
  mkdirSync(join(out, 'versions'), { recursive: true });
  mkdirSync(join(out, 'prod'), { recursive: true });
  writeFileSync(join(out, 'versions.json'), `${JSON.stringify(model, null, 2)}\n`);
  writeFileSync(
    join(out, 'versions', 'index.html'),
    renderVersionsPage(model, { themeColor: themeColorOf(green.dir) })
  );
  writeFileSync(
    join(out, 'prod', 'index.html'),
    '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=../versions/"><title>Versions</title><a href="../versions/">Versions</a>\n'
  );

  const bytes = directorySize(out);
  if (bytes > MAX_SITE_BYTES) {
    throw new Error(`site is ${bytes} bytes, over the ${MAX_SITE_BYTES} byte limit`);
  }
  return model;
}

function main() {
  const { values } = parseArgs({
    options: {
      evergreen: { type: 'string' },
      dev: { type: 'string' },
      snapshots: { type: 'string' },
      out: { type: 'string' },
    },
  });
  if (!values.evergreen || !values.dev || !values.snapshots || !values.out) {
    console.error(
      'usage: assemble.mjs --evergreen=<dir> --dev=<dir> --snapshots=<dir> --out=<dir>'
    );
    process.exit(2);
  }
  const model = assembleSite({
    evergreen: values.evergreen,
    dev: values.dev,
    snapshots: values.snapshots,
    out: values.out,
  });
  console.log(`site assembled in ${values.out}: ${model.releases.length} release snapshot(s)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
