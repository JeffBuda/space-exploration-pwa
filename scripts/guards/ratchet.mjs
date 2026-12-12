import { readFileSync, writeFileSync } from 'node:fs';
import { isTestFile, listFiles, readText } from './shared.mjs';

export const BASELINE_FILE = 'scripts/guards/ratchet-baseline.json';

export const KINDS = [
  'eslintDisable',
  'tsSuppression',
  'typeAssertion',
  'nonNullAssertion',
  'phaseSetLiteral',
  'minigameKindLiteral',
];

const PHASE_SET = /Set<GamePhase>/;
const KIND_LITERAL = /(['"`])(SIGNAL_JAMMER|MINING_PROBE_LANDER)\1/g;
/** Where a minigame kind string may live: the definitions, the game list and each game's def. */
const KIND_HOMES =
  /(src\/minigames\/index\.ts|\/def\.ts|minigame\.types\.ts|gameStateMachine\.types\.ts)$/;

const STRING_LITERAL = /(['"`])(?:\\.|(?!\1).)*\1/g;
const COMMENT_LINE = /^\s*(\/\/|\/\*|\*)/;
const MODULE_LINE = /^\s*(import\b|export\s*(\{|\*|type\s*\{))/;

const countMatches = (text, pattern) => text.match(pattern)?.length ?? 0;

export function countSuppressions(source, file = '') {
  const counts = Object.fromEntries(KINDS.map((kind) => [kind, 0]));
  const countKinds = !KIND_HOMES.test(file);
  for (const line of source.split('\n')) {
    if (PHASE_SET.test(line)) counts.phaseSetLiteral += 1;
    if (countKinds) counts.minigameKindLiteral += countMatches(line, KIND_LITERAL);
    counts.eslintDisable += countMatches(line, /eslint-disable/g);
    counts.tsSuppression += countMatches(line, /@ts-(expect-error|ignore|nocheck)/g);
    if (COMMENT_LINE.test(line) || MODULE_LINE.test(line)) continue;
    const code = line.replace(STRING_LITERAL, '""');
    counts.typeAssertion += countMatches(code, /\bas\s+(?!const\b)(?=[A-Za-z_{[(])/g);
    counts.nonNullAssertion += countMatches(code, /[\w)\]]!(?!=)/g);
  }
  return counts;
}

export function totalSuppressions(files, read = readText) {
  const totals = Object.fromEntries(KINDS.map((kind) => [kind, 0]));
  for (const file of files) {
    const counts = countSuppressions(read(file), file);
    for (const kind of KINDS) totals[kind] += counts[kind];
  }
  return totals;
}

export function compareToBaseline(totals, baseline) {
  const problems = [];
  for (const kind of KINDS) {
    if (totals[kind] > baseline[kind]) {
      problems.push(
        `${kind} rose from ${baseline[kind]} to ${totals[kind]}. Remove one or fix the cause.`
      );
    }
  }
  return problems;
}

export const productionSourceFiles = () =>
  listFiles(
    'src',
    (file) => /\.tsx?$/.test(file) && !isTestFile(file) && !file.endsWith('.stories.tsx')
  );

export function runRatchet({ update = false } = {}) {
  const totals = totalSuppressions(productionSourceFiles());
  if (update) {
    writeFileSync(BASELINE_FILE, `${JSON.stringify(totals, null, 2)}\n`);
    return [];
  }
  return compareToBaseline(totals, JSON.parse(readFileSync(BASELINE_FILE, 'utf8')));
}
