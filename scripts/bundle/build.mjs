// Builds one deliverable bundle: the game, Storybook, the PyBot IDE and the PyBot docs, all
// from the working tree, under one base path and one storage namespace.
//
//   node scripts/bundle/build.mjs --channel=dev --version=dev --base=/repo/dev/ --ns=dev --out=bundles/dev
//
// The game is built first on purpose: its service worker precaches whatever is in `dist/` when
// that build ends, and the other parts must not be in there yet.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { CHANNELS } from './bundleSpec.mjs';
import { checkBundle } from './check.mjs';

const DIST = 'dist';

function run(command, args, env) {
  console.log(`\n$ ${[command, ...args].join(' ')}`);
  const result = spawnSync(command, args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, ...env },
  });
  if (result.status !== 0)
    throw new Error(`${command} ${args.join(' ')} failed (${result.status})`);
}

function gitSha() {
  const result = spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' });
  return process.env.GITHUB_SHA ?? result.stdout.trim();
}

function parseOptions() {
  const { values } = parseArgs({
    options: {
      channel: { type: 'string' },
      source: { type: 'string', default: 'main' },
      version: { type: 'string' },
      base: { type: 'string' },
      'site-base': { type: 'string' },
      ns: { type: 'string', default: '' },
      origin: { type: 'string', default: 'http://localhost' },
      sha: { type: 'string' },
      'released-at': { type: 'string' },
      prerelease: { type: 'string', default: 'false' },
      out: { type: 'string' },
    },
  });
  if (!CHANNELS.includes(values.channel) || !values.version || !values.base || !values.out) {
    throw new Error(
      'usage: build.mjs --channel=<dev|evergreen|snapshot> --version=<v> --base=<base> --out=<dir> [--site-base --ns --origin --sha --source --released-at --prerelease]'
    );
  }
  return { ...values, siteBase: values['site-base'] ?? values.base, sha: values.sha ?? gitSha() };
}

function buildParts(options) {
  const env = {
    BUNDLE_BASE: options.base,
    VITE_STORAGE_NS: options.ns,
    VITE_APP_VERSION: options.source === 'release' ? options.version : '',
  };
  for (const dir of [DIST, 'storybook-static', 'dist-pybot-docs']) {
    rmSync(dir, { recursive: true, force: true });
  }
  run('npm', ['run', 'build'], env);
  run('npm', ['run', 'build-storybook'], env);
  cpSync('storybook-static', join(DIST, 'storybook'), { recursive: true });
  run('npm', ['run', 'pybot-ide:build'], env);
  buildDocs(options);
}

function buildDocs({ origin, base }) {
  const python = process.env.PYTHON ?? 'python';
  if (existsSync('pybot-stubs/pybot')) run(python, ['scripts/pybot/api_contract.py'], {});
  const siteUrl = `${origin}${base}pybot-docs/`;
  run(process.env.MKDOCS_BIN ?? 'mkdocs', ['build', '--strict', '-f', 'mkdocs.pybot.yml'], {
    PYBOT_DOCS_SITE_URL: siteUrl,
  });
  cpSync('dist-pybot-docs', join(DIST, 'pybot-docs'), { recursive: true });
}

function writeMetadata(options) {
  const metadata = {
    schema: 1,
    channel: options.channel,
    source: options.source,
    version: options.version,
    sha: options.sha,
    builtAt: new Date().toISOString(),
    base: options.base,
    storageNs: options.ns,
    prerelease: options.prerelease === 'true',
    ...(options['released-at'] ? { releasedAt: options['released-at'] } : {}),
  };
  writeFileSync(join(DIST, 'bundle.json'), `${JSON.stringify(metadata, null, 2)}\n`);
}

function main() {
  const options = parseOptions();
  buildParts(options);
  writeMetadata(options);
  const problems = checkBundle(DIST, { base: options.base, siteBase: options.siteBase });
  for (const problem of problems) console.error(`FAIL ${problem}`);
  if (problems.length > 0)
    throw new Error(`bundle check failed with ${problems.length} problem(s)`);
  rmSync(options.out, { recursive: true, force: true });
  mkdirSync(join(options.out, '..'), { recursive: true });
  renameSync(DIST, options.out);
  console.log(
    `\nbundle ready: ${options.out} (${options.channel} ${options.version} at ${options.base})`
  );
}

main();
