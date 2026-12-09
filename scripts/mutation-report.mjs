#!/usr/bin/env node
/**
 * Mutation report summariser for CI.
 *
 * Reads one or more Stryker `json`-reporter files (mutation-testing-elements schema),
 * merges them and prints a Markdown summary (total score + per-file table, optionally
 * the surviving mutants) meant for `$GITHUB_STEP_SUMMARY`.
 *
 *   node scripts/mutation-report.mjs --report reports/mutation/mutation.json
 *   node scripts/mutation-report.mjs --dir reports/shards --expected matrix.json \
 *        --out reports/mutation-merged.json --title "Weekly full mutation run"
 *
 * Score = detected / (detected + survived + no-coverage), where detected = Killed + Timeout.
 * Compile/runtime errors and ignored mutants are not valid mutants and never count, which
 * matches Stryker's own clear-text table. The script only reports: it never fails on score.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const DEFAULT_THRESHOLDS = { high: 80, low: 65 };
/** Killed-mutant reasons can embed whole fuzz counterexamples (MBs); keep a readable prefix. */
const MAX_REASON_LENGTH = 200;
const STATUSES = ['Killed', 'Timeout', 'Survived', 'NoCoverage', 'RuntimeError', 'CompileError'];

/** Count mutants per status; unknown/absent statuses (Ignored, Pending) are tallied separately. */
export function countStatuses(mutants) {
  const counts = Object.fromEntries(STATUSES.map((status) => [status, 0]));
  counts.Other = 0;
  for (const mutant of mutants) {
    if (mutant.status in counts && mutant.status !== 'Other') counts[mutant.status] += 1;
    else counts.Other += 1;
  }
  return counts;
}

/** Mutation score in percent (0-100), or `null` when there are no valid mutants. */
export function mutationScore(counts) {
  const detected = counts.Killed + counts.Timeout;
  const valid = detected + counts.Survived + counts.NoCoverage;
  return valid === 0 ? null : (detected / valid) * 100;
}

/**
 * Drop the bulky per-test bookkeeping (`coveredBy`, `killedBy`, test ids) and truncate the
 * failure text, which together make a raw Stryker report ~100x larger than the findings it carries; what is kept is still a valid
 * mutation-testing-report-schema file.
 */
function slimFile(data) {
  const mutants = (data.mutants ?? []).map((mutant) => ({
    id: mutant.id,
    mutatorName: mutant.mutatorName,
    replacement: mutant.replacement,
    status: mutant.status,
    statusReason: mutant.statusReason?.slice(0, MAX_REASON_LENGTH),
    location: mutant.location,
  }));
  return { language: data.language, source: data.source, mutants };
}

const mutantKey = (mutant) =>
  [mutant.mutatorName, mutant.replacement, JSON.stringify(mutant.location)].join('|');

/**
 * Merge shard reports into one. A file split into line-range shards appears in several reports,
 * so its mutants are concatenated; a mutant already reported by an earlier shard (same mutator,
 * replacement and location: overlapping shards) is counted once. Mutant ids
 * restart per Stryker run, so they are reassigned to stay unique within a file.
 */
export function mergeReports(reports) {
  const files = {};
  for (const report of reports) {
    for (const [file, data] of Object.entries(report.files ?? {})) {
      const slim = slimFile(data);
      const known = files[file] ?? { ...slim, mutants: [] };
      const earlier = new Set(known.mutants.map(mutantKey));
      for (const mutant of slim.mutants) {
        if (earlier.has(mutantKey(mutant))) continue;
        known.mutants.push({ ...mutant, id: String(known.mutants.length) });
      }
      files[file] = known;
    }
  }
  const first = reports[0] ?? {};
  return {
    schemaVersion: first.schemaVersion ?? '2',
    thresholds: first.thresholds ?? DEFAULT_THRESHOLDS,
    files,
  };
}

/** Per-file rows (sorted by path) plus the grand total. */
export function summarize(report) {
  const rows = Object.entries(report.files)
    .map(([file, data]) => {
      const counts = countStatuses(data.mutants ?? []);
      return { file, counts, score: mutationScore(counts) };
    })
    .sort((a, b) => a.file.localeCompare(b.file));
  const total = countStatuses(rows.flatMap((row) => report.files[row.file].mutants ?? []));
  return { rows, total: { counts: total, score: mutationScore(total) } };
}

const formatScore = (score) => (score === null ? 'n/a' : `${score.toFixed(2)}%`);

function badge(score, thresholds) {
  if (score === null) return '⚪';
  if (score >= thresholds.high) return '🟢';
  return score >= thresholds.low ? '🟡' : '🔴';
}

function tableRow(label, counts, score, thresholds) {
  const errors = counts.RuntimeError + counts.CompileError;
  const cells = [label, `${badge(score, thresholds)} ${formatScore(score)}`];
  cells.push(counts.Killed, counts.Timeout, counts.Survived, counts.NoCoverage, errors);
  return `| ${cells.join(' | ')} |`;
}

/** Surviving / uncovered mutants as `file:line  Mutator  replacement`, capped at `limit`. */
export function listSurvivors(report, limit) {
  const survivors = [];
  for (const [file, data] of Object.entries(report.files)) {
    for (const mutant of data.mutants ?? []) {
      if (mutant.status !== 'Survived' && mutant.status !== 'NoCoverage') continue;
      const line = mutant.location?.start?.line ?? 0;
      const replacement = String(mutant.replacement ?? '')
        .replace(/\s+/g, ' ')
        .slice(0, 80);
      survivors.push({ file, line, status: mutant.status, name: mutant.mutatorName, replacement });
    }
  }
  survivors.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  return { shown: survivors.slice(0, limit), total: survivors.length };
}

function survivorsSection(report, limit) {
  const { shown, total } = listSurvivors(report, limit);
  if (total === 0) return [];
  const lines = shown.map((s) => {
    const tag = s.status === 'NoCoverage' ? ' (no coverage)' : '';
    return `${s.file}:${s.line}  ${s.name}${tag}  ->  ${s.replacement}`;
  });
  const more =
    total > shown.length ? `\n… and ${total - shown.length} more (see the HTML report)` : '';
  return [
    '',
    `<details><summary>Surviving mutants (${total})</summary>`,
    '',
    '```text',
    `${lines.join('\n')}${more}`,
    '```',
    '',
    '</details>',
  ];
}

/** Markdown for the step summary. `missing` lists expected shards that produced no report. */
export function renderMarkdown(report, options = {}) {
  const { title = 'Mutation testing', survivors = 0, missing = [] } = options;
  const thresholds = { ...DEFAULT_THRESHOLDS, ...report.thresholds };
  const { rows, total } = summarize(report);
  const lines = [`## ${title}`, ''];
  lines.push(`**Mutation score: ${badge(total.score, thresholds)} ${formatScore(total.score)}**`);
  lines.push(
    `(thresholds: high ${thresholds.high}, low ${thresholds.low}; advisory, never blocks)`,
    ''
  );
  lines.push('| File | Score | Killed | Timeout | Survived | No cov. | Errors |');
  lines.push('| --- | --- | ---: | ---: | ---: | ---: | ---: |');
  for (const row of rows)
    lines.push(tableRow(`\`${row.file}\``, row.counts, row.score, thresholds));
  lines.push(tableRow('**All files**', total.counts, total.score, thresholds));
  if (missing.length > 0) {
    lines.push(
      '',
      `⚠️ **No report from ${missing.length} shard(s)** (crashed or timed out; totals exclude them):`
    );
    lines.push(...missing.map((name) => `- \`${name}\``));
  }
  if (survivors > 0) lines.push(...survivorsSection(report, survivors));
  return `${lines.join('\n')}\n`;
}

/** Every `mutation.json` below `dir`, depth-first and sorted. */
export function findReportFiles(dir) {
  const found = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...findReportFiles(full));
    else if (entry.name === 'mutation.json') found.push(full);
  }
  return found.sort((a, b) => a.localeCompare(b));
}

/** Expected shard names that have no corresponding report file (`…/<name>/…/mutation.json`). */
export function missingShards(expectedNames, reportFiles) {
  const present = (name) =>
    reportFiles.some((file) =>
      file.split(path.sep).join('/').split('/').includes(`mutation-shard-${name}`)
    );
  return expectedNames.filter((name) => !present(name));
}

function parseArgs(argv) {
  const options = { reports: [], survivors: 0 };
  for (let i = 0; i < argv.length; i += 2) {
    const [flag, value] = [argv[i], argv[i + 1]];
    if (value === undefined) throw new Error(`Missing value for ${flag}`);
    if (flag === '--report') options.reports.push(value);
    else if (flag === '--dir') options.dir = value;
    else if (flag === '--expected') options.expected = value;
    else if (flag === '--out') options.out = value;
    else if (flag === '--title') options.title = value;
    else if (flag === '--survivors') options.survivors = Number(value);
    else throw new Error(`Unknown option: ${flag}`);
  }
  return options;
}

function main(argv) {
  const options = parseArgs(argv);
  const reportFiles = [...options.reports, ...(options.dir ? findReportFiles(options.dir) : [])];
  const reports = reportFiles.map((file) => JSON.parse(readFileSync(file, 'utf8')));
  const expected = options.expected
    ? JSON.parse(readFileSync(options.expected, 'utf8')).include.map((shard) => shard.name)
    : [];
  const merged = mergeReports(reports);
  if (options.out) writeFileSync(options.out, JSON.stringify(merged));
  const missing = missingShards(expected, reportFiles);
  return renderMarkdown(merged, { title: options.title, survivors: options.survivors, missing });
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    process.stdout.write(main(process.argv.slice(2)));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
