#!/usr/bin/env node
/**
 * scripts/generate-commands.mjs
 *
 * Generates `docs/starbot/COMMANDS.md` from the intent registry in
 * `src/playkit/ledger.ts` (GRD-037). CI regenerates it and fails on a drift.
 *
 *   node scripts/generate-commands.mjs
 */

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

let scriptPath = new URL(import.meta.url).pathname;
if (/^\/[a-zA-Z]:/.test(scriptPath)) scriptPath = scriptPath.slice(1);
const ROOT = path.resolve(path.dirname(scriptPath), '..');
const LEDGER_FILE = path.join(ROOT, 'src/playkit/ledger.ts');
const OUT_FILE = path.join(ROOT, 'docs/starbot/COMMANDS.md');

const RISK_LABELS = { READ: 'read', NAVIGATE: 'navigate', SPEND: 'spend', RISKY: 'risky' };

function stripComments(code) {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*$/gm, '');
}

function quotedStrings(source) {
  const out = [];
  const re = /'((?:[^'\\]|\\.)*)'/g;
  let match;
  while ((match = re.exec(source)) !== null) out.push(match[1]);
  return out;
}

/** Parse one `KEY: intent(...)` block into { key, name, risk, examples }. */
function parseIntentBlock(key, body) {
  const lines = body.split('\n');
  const name = quotedStrings(lines[0])[0] ?? key;
  const riskMatch = body.match(/\b(READ|NAVIGATE|SPEND|RISKY)\b/);
  const risk = riskMatch ? RISK_LABELS[riskMatch[1]] : 'unknown';
  const examplesMatch = body.match(/\[([^\]]*)\]/);
  const examples = examplesMatch ? quotedStrings(examplesMatch[1]) : [];
  return { key, name, risk, examples };
}

/** Parse one `KEY: 'internal'` line into { key }. */
function parseInternalLine(key) {
  return { key };
}

export function generateCommands(ledgerSource) {
  const cleaned = stripComments(ledgerSource);
  const intents = [];
  const internals = [];

  for (const match of cleaned.matchAll(/^  ([A-Z_]+): intent\(([\s\S]*?)^  \),/gm)) {
    intents.push(parseIntentBlock(match[1], match[2]));
  }
  for (const match of cleaned.matchAll(/^  ([A-Z_]+): 'internal',$/gm)) {
    internals.push(parseInternalLine(match[1]));
  }

  intents.sort((a, b) => a.key.localeCompare(b.key));
  internals.sort((a, b) => a.key.localeCompare(b.key));

  const lines = [];
  lines.push('# StarBot Commands');
  lines.push('');
  lines.push(
    'Generated from `src/playkit/ledger.ts` by `scripts/generate-commands.mjs`. ' +
      'Do not edit by hand; rerun the generator after changing the intent registry.'
  );
  lines.push('');
  lines.push(`## Intents (${intents.length})`);
  lines.push('');
  lines.push('| Action | Intent | Risk | Example phrases |');
  lines.push('| --- | --- | --- | --- |');
  for (const { key, name, risk, examples } of intents) {
    lines.push(`| \`${key}\` | ${name} | ${risk} | ${examples.join('; ')} |`);
  }
  lines.push('');
  lines.push(`## Internal actions (${internals.length})`);
  lines.push('');
  lines.push(
    'Engine actions sb never exposes to the player: timers, debug, arcade, ambush outcomes.'
  );
  lines.push('');
  lines.push('| Action |');
  lines.push('| --- |');
  for (const { key } of internals) {
    lines.push(`| \`${key}\` |`);
  }
  lines.push('');

  return lines.join('\n');
}

function main() {
  const ledgerSource = readFileSync(LEDGER_FILE, 'utf8');
  const output = generateCommands(ledgerSource);
  writeFileSync(OUT_FILE, output);
}

main();
