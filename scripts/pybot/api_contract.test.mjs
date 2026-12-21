import { spawnSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, '..', '..');
const SCRIPT = join(ROOT, 'scripts', 'pybot', 'api_contract.py');
const CONTRACT_DIR = join(ROOT, 'tests', 'pybot', 'contract');
const MANIFEST = join(CONTRACT_DIR, 'manifest.json');

const RULES = ['R1', 'R2', 'R3', 'R4', 'R5', 'H1', 'H2'];

/** Each failing fixture names the one rule it breaks (docs/pybot/API-DOCS.md section 4). */
const FAILING = [
  ['r1-no-summary', 'R1'],
  ['r1-no-example', 'R1'],
  ['r2-missing-arg', 'R2'],
  ['r2-record-no-invariants', 'R2'],
  ['r2-field-no-unit', 'R2'],
  ['r2-no-returns', 'R2'],
  ['r3-payload', 'R3'],
  ['r4-unregistered', 'R4'],
  ['r4-no-stub', 'R4'],
  ['r5-probes', 'R5'],
  ['h1-import', 'H1'],
  ['h1-runs-code', 'H1'],
  ['h2-body', 'H2'],
];

function runContract(stubsDir) {
  const result = spawnSync('python3', [SCRIPT, '--stubs', stubsDir, '--manifest', MANIFEST], {
    encoding: 'utf8',
  });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

describe('API contract: the passing stubs agree with each other and the registry', () => {
  it('passes a stub tree that follows every rule (R1 to R5, H1, H2)', () => {
    const { status, output } = runContract(join(CONTRACT_DIR, 'pass', 'pybot'));
    expect(output).toContain('agree (R1 to R5)');
    expect(status).toBe(0);
  });

  it('refuses a stubs directory or manifest outside the repository, before reading it', () => {
    const outside = spawnSync('python3', [SCRIPT, '--stubs', '/etc'], { encoding: 'utf8' });
    expect(`${outside.stdout}${outside.stderr}`).toContain('/etc is outside the repository');
    expect(outside.status).toBe(2);

    const manifest = spawnSync(
      'python3',
      [SCRIPT, '--stubs', join(CONTRACT_DIR, 'pass', 'pybot'), '--manifest', '/etc/passwd'],
      { encoding: 'utf8' }
    );
    expect(`${manifest.stdout}${manifest.stderr}`).toContain(
      '/etc/passwd is outside the repository'
    );
    expect(manifest.status).toBe(2);
  });

  it('fails with a clear message when the stubs directory is missing', () => {
    const { status, output } = runContract(join(CONTRACT_DIR, 'no-such-stubs'));
    expect(output).toContain('stubs directory not found');
    expect(status).toBe(1);
  });
});

describe('API contract: each rule has a failing fixture that names it', () => {
  it.each(FAILING)('fails %s with rule %s and exits 1', (fixture, rule) => {
    const { status, output } = runContract(join(CONTRACT_DIR, fixture, 'pybot'));
    expect(output).toMatch(new RegExp(` ${rule} `));
    expect(status).toBe(1);
  });

  it('has a failing fixture for every rule and no orphan fixture', () => {
    const fixtures = readdirSync(CONTRACT_DIR).filter((name) =>
      statSync(join(CONTRACT_DIR, name)).isDirectory()
    );
    const failing = FAILING.map(([fixture]) => fixture);
    expect([...fixtures].sort()).toEqual(['pass', ...failing].sort());
    expect(new Set(FAILING.map(([, rule]) => rule))).toEqual(new Set(RULES));
  });
});
