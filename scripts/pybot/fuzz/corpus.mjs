// Names and writes fuzzer cases in the run corpus (S2-7, PB-148, TESTING.md rule 5). A case is append-only: writing the
// same text again does nothing, and changing a committed case is refused. `golden.mjs` then records the CPython outcome
// and the manifest entry.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** A minimised failure is named by its content, so the same failure always gets the same name. */
export function caseNameFor(source) {
  const digest = createHash('sha256').update(source.replace(/\r\n/g, '\n'), 'utf8').digest('hex');
  return `fuzz_${digest.slice(0, 12)}`;
}

/** A sample program is named by its seed and index, so a re-run regenerates the same names. */
export function sampleCaseName(seed, index, shapes = 'general') {
  const prefix = shapes === 'general' ? 'fuzz_s' : `fuzz_${shapes}_s`;
  return `${prefix}${seed}_${String(index).padStart(3, '0')}`;
}

export function writeCorpusCase({ corpusDir, name, source }) {
  const path = join(corpusDir, `${name}.py`);
  if (existsSync(path)) {
    if (readFileSync(path, 'utf8').replace(/\r\n/g, '\n') === source) {
      return { path, written: false };
    }
    throw new Error(`${name}: changed after it was committed; add a new case instead`);
  }
  writeFileSync(path, source, 'utf8');
  return { path, written: true };
}
