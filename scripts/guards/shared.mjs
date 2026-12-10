import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const toLf = (text) => text.replace(/\r\n/g, '\n');

export const readText = (file) => toLf(readFileSync(file, 'utf8'));

/** Writes LF text, in CRLF when the file on disk already uses CRLF. */
export function writeKeepingEol(file, text) {
  const crlf = readFileSync(file, 'utf8').includes('\r\n');
  writeFileSync(file, crlf ? text.replace(/\n/g, '\r\n') : text);
}

export const git = (args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

export function listFiles(dir, accept) {
  const found = [];
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (accept(full.split(path.sep).join('/'))) found.push(full.split(path.sep).join('/'));
    }
  };
  if (existsSync(dir)) walk(dir);
  return found.sort((a, b) => a.localeCompare(b));
}

export function globToRegExp(glob) {
  const body = glob
    .split('**/')
    .map((part) =>
      part
        .split('**')
        .map((chunk) =>
          chunk
            .split('*')
            .map((piece) => piece.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
            .join('[^/]*')
        )
        .join('.*')
    )
    .join('(?:.*/)?');
  return new RegExp(`^${body}$`);
}

export const matchesAny = (file, globs) => globs.some((glob) => globToRegExp(glob).test(file));

export const isTestFile = (file) => /\.test\.[cm]?[jt]sx?$/.test(file);

export function report(name, problems) {
  if (problems.length === 0) {
    process.stdout.write(`PASS ${name}\n`);
    return true;
  }
  process.stdout.write(`FAIL ${name}\n${problems.map((line) => `  - ${line}`).join('\n')}\n`);
  return false;
}
