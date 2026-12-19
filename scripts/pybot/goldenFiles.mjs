// File access for the CPython run golden (S1-4). The rules live in goldenRules.mjs.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sourceDigest } from './goldenRules.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, '..', '..');

export const CORPUS_DIR = join(ROOT, 'tests', 'pybot', 'corpus', 'run');
export const MANIFEST_PATH = join(ROOT, 'tests', 'pybot', 'golden', 'run.manifest.json');
export const GOLDEN_PATH = join(ROOT, 'tests', 'pybot', 'golden', 'run.json');
export const GENERATOR_PATH = join(here, 'golden.py');

export function readCorpus(dir = CORPUS_DIR) {
  return readdirSync(dir)
    .filter((file) => file.endsWith('.py'))
    .map((file) => file.slice(0, -'.py'.length))
    .sort()
    .map((name) => {
      // .gitattributes checks corpus files out with CRLF; the digests are over LF text.
      const source = readFileSync(join(dir, `${name}.py`), 'utf8').replace(/\r\n/g, '\n');
      return { name, source, sha256: sourceDigest(source) };
    });
}

export function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}
