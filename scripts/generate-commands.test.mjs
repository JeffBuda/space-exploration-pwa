/**
 * COMMANDS.md drift test (GRD-037): the committed file must match the
 * output of `scripts/generate-commands.mjs` from the current intent registry.
 */

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { generateCommands } from './generate-commands.mjs';

let root = path.dirname(new URL(import.meta.url).pathname);
if (/^\/[a-zA-Z]:/.test(root)) root = root.slice(1);
const ROOT = path.resolve(root, '..');
const LEDGER_FILE = path.join(ROOT, 'src/playkit/ledger.ts');
const COMMANDS_FILE = path.join(ROOT, 'docs/starbot/COMMANDS.md');

describe('generateCommands', () => {
  it('regenerates docs/starbot/COMMANDS.md exactly', () => {
    const ledgerSource = readFileSync(LEDGER_FILE, 'utf8');
    const committed = readFileSync(COMMANDS_FILE, 'utf8');
    expect(generateCommands(ledgerSource)).toBe(committed);
  });
});
