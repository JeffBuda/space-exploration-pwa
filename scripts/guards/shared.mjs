import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

export const toLf = (text) => text.replace(/\r\n/g, '\n');

export const readText = (file) => toLf(readFileSync(file, 'utf8'));

/** Writes LF text, in CRLF when the file on disk already uses CRLF. */
export function writeKeepingEol(file, text) {
  const crlf = readFileSync(file, 'utf8').includes('\r\n');
  writeFileSync(file, crlf ? text.replace(/\n/g, '\r\n') : text);
}

const GIT_CANDIDATES = [
  '/usr/bin/git',
  '/bin/git',
  '/usr/local/bin/git',
  '/opt/homebrew/bin/git',
  '/opt/local/bin/git',
  'C:\\Program Files\\Git\\cmd\\git.exe',
  'C:\\Program Files (x86)\\Git\\cmd\\git.exe',
  path.join(homedir(), 'AppData', 'Local', 'Programs', 'Git', 'cmd', 'git.exe'),
  path.join(homedir(), 'scoop', 'apps', 'git', 'current', 'cmd', 'git.exe'),
  '/c/ProgramData/chocolatey/bin/git.exe',
];

/**
 * Git by absolute path, never PATH resolution: these scripts run with the
 * developer's credentials, so a writable PATH entry must not be able to
 * substitute the executable (Sonar S4036).
 */
export const GIT_EXECUTABLE = (() => {
  const found = GIT_CANDIDATES.find((candidate) => existsSync(candidate));
  if (!found) {
    throw new Error(
      'git was not found in a known install location; install Git from https://git-scm.com ' +
        'or add its path to GIT_CANDIDATES in scripts/guards/shared.mjs'
    );
  }
  return found;
})();

export const git = (args) => execFileSync(GIT_EXECUTABLE, args, { encoding: 'utf8' }).trim();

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

export const isTestFile = (file) => /\.test\.[cm]?[jt]sx?$/.test(file);

export function report(name, problems) {
  if (problems.length === 0) {
    process.stdout.write(`PASS ${name}\n`);
    return true;
  }
  process.stdout.write(`FAIL ${name}\n${problems.map((line) => `  - ${line}`).join('\n')}\n`);
  return false;
}
