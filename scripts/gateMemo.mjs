#!/usr/bin/env node
// Memo of passing gates, keyed by the git tree hash. A gate that passed on the same tree (and the
// same base and branch, where it reads them) is skipped on the next run. check:fast and verify share
// one memo directory, so a static gate runs once per tree however many times either command runs.

import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { GIT_EXECUTABLE } from './guards/shared.mjs';

const MAX_GIT_OUTPUT_BYTES = 64 * 1024 * 1024;

function git(args, env = {}) {
  return new Promise((resolve, reject) => {
    const options = { env: { ...process.env, ...env }, maxBuffer: MAX_GIT_OUTPUT_BYTES };
    execFile(GIT_EXECUTABLE, args, options, (error, stdout) => {
      if (error) reject(error);
      else resolve(stdout.trim());
    });
  });
}

/**
 * The hash of the working tree: tracked and untracked files, minus ignored ones. A temporary index
 * keeps the real one untouched.
 */
export async function treeHash(indexPath) {
  try {
    const env = { GIT_INDEX_FILE: indexPath };
    await git(['add', '-A'], env);
    return await git(['write-tree'], env);
  } finally {
    rmSync(indexPath, { force: true });
  }
}

export function currentBranch() {
  return git(['rev-parse', '--abbrev-ref', 'HEAD']);
}

/**
 * The memo key of a gate. A gate that reads the base or the branch (`usesBase`, such as guards or
 * diff-coverage) carries them in its key; the others share one key across bases.
 */
export function memoKey(gate, { tree, base, branch, env }) {
  const scope = gate.usesBase ? { base, branch } : {};
  const json = JSON.stringify({ gate: gate.name, script: gate.script, tree, env, ...scope });
  return createHash('sha256').update(json).digest('hex').slice(0, 16);
}

/**
 * A directory of passing-gate records. A gate with an `artifact` (the test gate's coverage report)
 * keeps a copy of it, so a memo hit restores the file the next gate reads.
 */
export function createMemo(dir) {
  const recordPath = (name, key) => path.join(dir, `${name}-${key}.json`);
  const artifactPath = (name, key) => path.join(dir, `${name}-${key}.artifact`);

  return {
    /** True when `gate` passed on this tree and its artifact, if any, is restored in place. */
    hit(gate, key) {
      if (!existsSync(recordPath(gate.name, key))) return false;
      if (gate.artifact === undefined) return true;
      const saved = artifactPath(gate.name, key);
      if (!existsSync(saved)) return false;
      mkdirSync(path.dirname(gate.artifact), { recursive: true });
      copyFileSync(saved, gate.artifact);
      return true;
    },
    store(gate, key, record) {
      mkdirSync(dir, { recursive: true });
      writeFileSync(recordPath(gate.name, key), `${JSON.stringify(record, null, 2)}\n`);
      if (gate.artifact !== undefined && existsSync(gate.artifact)) {
        copyFileSync(gate.artifact, artifactPath(gate.name, key));
      }
    },
  };
}
