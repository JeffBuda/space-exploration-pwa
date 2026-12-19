// Digests of the PyBot golden inputs and the append-only record of each generation (PB-148).
// Line endings are normalised first, so a Windows checkout (.gitattributes eol=crlf) hashes like the LF repo.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const GOLDEN_DIR = 'tests/pybot/golden';
export const MANIFEST_PATH = `${GOLDEN_DIR}/manifest.json`;
export const GOLDEN_FILES = ['ast.json', 'symtable.json'];
export const INPUT_FILES = [
  'tests/pybot/corpus/ast_programs.py',
  'tests/pybot/corpus/scope_programs.py',
  'scripts/pybot/ast_oracle.py',
  'scripts/pybot/symtable_oracle.py',
  'scripts/pybot/golden.py',
];

export function sha256(text) {
  return createHash('sha256').update(text).digest('hex');
}

export function normalizedHash(buffer) {
  return sha256(buffer.toString('utf8').replace(/\r\n/g, '\n'));
}

export function hashFiles(paths, root = ROOT) {
  return Object.fromEntries(
    paths.map((path) => [path, normalizedHash(readFileSync(join(root, path)))])
  );
}

export function digestOf(inputs) {
  return sha256(
    Object.entries(inputs)
      .map(([path, hash]) => `${hash}  ${path}\n`)
      .join('')
  );
}

export function sameHashes(left, right) {
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every((key) => left[key] === right[key]);
}

export function currentRecord(root = ROOT) {
  const inputs = hashFiles(INPUT_FILES, root);
  const goldens = hashFiles(
    GOLDEN_FILES.map((file) => `${GOLDEN_DIR}/${file}`),
    root
  );
  return {
    inputs,
    digest: digestOf(inputs),
    goldens: Object.fromEntries(
      GOLDEN_FILES.map((file) => [file, goldens[`${GOLDEN_DIR}/${file}`]])
    ),
  };
}

export function readGenerations(root = ROOT) {
  const path = join(root, MANIFEST_PATH);
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')).generations : [];
}

export function staleReasons(generations, record) {
  const latest = generations.at(-1);
  if (latest === undefined) {
    return ['no generation is recorded in the manifest: run npm run pybot:golden'];
  }
  const reasons = [];
  if (latest.digest !== record.digest) {
    reasons.push(
      `the golden inputs changed after generation ${generations.length}: run npm run pybot:golden`
    );
  }
  if (!sameHashes(latest.goldens, record.goldens)) {
    reasons.push(
      'the committed goldens differ from the last generation: regenerate them, do not edit by hand'
    );
  }
  return reasons;
}

/** Appends only when the inputs or the golden output changed; earlier generations are never rewritten. */
export function appendGeneration(generations, record) {
  const latest = generations.at(-1);
  if (
    latest !== undefined &&
    latest.digest === record.digest &&
    sameHashes(latest.goldens, record.goldens)
  ) {
    return generations;
  }
  return [
    ...generations,
    { digest: record.digest, inputs: record.inputs, goldens: record.goldens, python: '3.12' },
  ];
}
