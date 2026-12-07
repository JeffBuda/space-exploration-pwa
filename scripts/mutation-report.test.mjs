import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  countStatuses,
  findReportFiles,
  listSurvivors,
  mergeReports,
  missingShards,
  mutationScore,
  renderMarkdown,
  summarize,
} from './mutation-report.mjs';

const mutant = (status, line = 1, mutatorName = 'ConditionalExpression', replacement = 'true') => ({
  status,
  mutatorName,
  replacement,
  location: { start: { line, column: 1 }, end: { line, column: 2 } },
});

const reportOf = (files) => ({
  schemaVersion: '2',
  thresholds: { high: 80, low: 65 },
  files: Object.fromEntries(
    Object.entries(files).map(([file, mutants]) => [file, { language: 'typescript', mutants }])
  ),
});

describe('countStatuses / mutationScore', () => {
  it('ignores compile/runtime errors and ignored mutants in the score', () => {
    const counts = countStatuses([
      mutant('Killed'),
      mutant('Timeout'),
      mutant('Survived'),
      mutant('NoCoverage'),
      mutant('RuntimeError'),
      mutant('CompileError'),
      mutant('Ignored'),
    ]);
    expect(counts).toMatchObject({ Killed: 1, Timeout: 1, Survived: 1, NoCoverage: 1, Other: 1 });
    expect(mutationScore(counts)).toBe(50);
  });

  it('has no score without valid mutants', () => {
    expect(mutationScore(countStatuses([mutant('Ignored')]))).toBeNull();
    expect(mutationScore(countStatuses([]))).toBeNull();
  });
});

describe('mergeReports / summarize', () => {
  it('merges disjoint shard reports and totals across files', () => {
    const merged = mergeReports([
      reportOf({ 'src/engine/b.ts': [mutant('Killed'), mutant('Survived')] }),
      reportOf({ 'src/engine/a.ts': [mutant('Killed'), mutant('Killed')] }),
    ]);
    const { rows, total } = summarize(merged);
    expect(rows.map((row) => [row.file, row.score])).toEqual([
      ['src/engine/a.ts', 100],
      ['src/engine/b.ts', 50],
    ]);
    expect(total.score).toBe(75);
  });

  it('strips per-test bookkeeping so merged reports stay small', () => {
    const bulky = reportOf({
      'src/engine/a.ts': [
        { ...mutant('Killed'), coveredBy: ['1'], killedBy: ['1'], statusReason: 'x'.repeat(5000) },
      ],
    });
    bulky.files['src/engine/a.ts'].source = 'export const a = 1;';
    bulky.testFiles = { 'a.test.ts': { tests: [{ id: '1', name: 'x' }] } };
    const merged = mergeReports([bulky]);
    expect(merged.testFiles).toBeUndefined();
    expect(merged.files['src/engine/a.ts'].mutants[0].statusReason).toHaveLength(200);
    expect(merged.files['src/engine/a.ts'].source).toBe('export const a = 1;');
    expect(merged.files['src/engine/a.ts'].mutants[0]).not.toHaveProperty('coveredBy');
    expect(merged.files['src/engine/a.ts'].mutants[0]).toMatchObject({
      status: 'Killed',
      mutatorName: 'ConditionalExpression',
    });
  });

  it('concatenates line-range shards of one file and counts a repeated mutant once', () => {
    const part = (line, status) => reportOf({ 'src/engine/a.ts': [mutant(status, line)] });
    const merged = mergeReports([part(3, 'Killed'), part(40, 'Survived'), part(3, 'Killed')]);
    const mutants = merged.files['src/engine/a.ts'].mutants;
    expect(mutants.map((m) => [m.id, m.status, m.location.start.line])).toEqual([
      ['0', 'Killed', 3],
      ['1', 'Survived', 40],
    ]);
  });

  it('falls back to schema defaults when there are no reports', () => {
    expect(mergeReports([])).toEqual({
      schemaVersion: '2',
      thresholds: { high: 80, low: 65 },
      files: {},
    });
  });
});

describe('listSurvivors', () => {
  it('lists surviving and uncovered mutants in file/line order and caps the list', () => {
    const report = reportOf({
      'src/engine/b.ts': [mutant('Survived', 9, 'StringLiteral', '"x"\n  + 1')],
      'src/engine/a.ts': [mutant('NoCoverage', 5), mutant('Killed', 1), mutant('Survived', 2)],
    });
    const { shown, total } = listSurvivors(report, 2);
    expect(total).toBe(3);
    expect(shown.map((s) => `${s.file}:${s.line}:${s.status}`)).toEqual([
      'src/engine/a.ts:2:Survived',
      'src/engine/a.ts:5:NoCoverage',
    ]);
    expect(listSurvivors(report, 10).shown[2].replacement).toBe('"x" + 1');
  });
});

describe('renderMarkdown', () => {
  const report = reportOf({
    'src/engine/a.ts': [mutant('Killed'), mutant('Killed'), mutant('Killed'), mutant('Killed')],
    'src/engine/b.ts': [mutant('Killed'), mutant('Survived', 7), mutant('NoCoverage', 8)],
    'src/engine/c.ts': [
      mutant('Killed'),
      mutant('Survived'),
      mutant('Survived'),
      mutant('Survived'),
    ],
  });

  it('renders the title, total, per-file rows and threshold badges', () => {
    const markdown = renderMarkdown(report, { title: 'Weekly' });
    expect(markdown).toContain('## Weekly');
    expect(markdown).toContain('**Mutation score: 🔴 54.55%**');
    expect(markdown).toContain('| `src/engine/a.ts` | 🟢 100.00% | 4 | 0 | 0 | 0 | 0 |');
    expect(markdown).toContain('| `src/engine/b.ts` | 🔴 33.33% | 1 | 0 | 1 | 1 | 0 |');
    expect(markdown).toContain('| **All files** | 🔴 54.55% |');
    expect(markdown).not.toContain('Surviving mutants');
  });

  it('adds a survivors block and a missing-shards warning on request', () => {
    const markdown = renderMarkdown(report, { survivors: 2, missing: ['mining'] });
    expect(markdown).toContain('Surviving mutants (5)');
    expect(markdown).toContain('src/engine/b.ts:7  ConditionalExpression  ->  true');
    expect(markdown).toContain('src/engine/b.ts:8  ConditionalExpression (no coverage)');
    expect(markdown).toContain('… and 3 more');
    expect(markdown).toContain('No report from 1 shard(s)');
    expect(markdown).toContain('- `mining`');
  });

  it('shows n/a for an empty report and omits the survivors block when all mutants die', () => {
    const empty = renderMarkdown(reportOf({}), { survivors: 5 });
    expect(empty).toContain('**Mutation score: ⚪ n/a**');
    expect(empty).not.toContain('Surviving mutants');
  });
});

describe('findReportFiles / missingShards', () => {
  const roots = [];
  afterEach(() => {
    for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
  });

  it('finds nested mutation.json files and flags shards with no report', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'mutation-report-'));
    roots.push(root);
    for (const shard of ['mining', 'pirates']) {
      mkdirSync(path.join(root, `mutation-shard-${shard}`), { recursive: true });
    }
    writeFileSync(path.join(root, 'mutation-shard-mining', 'mutation.json'), '{}');
    writeFileSync(path.join(root, 'mutation-shard-pirates', 'mutation.html'), '<html/>');

    const found = findReportFiles(root);
    expect(found).toHaveLength(1);
    expect(missingShards(['mining', 'pirates', 'routeEngine'], found)).toEqual([
      'pirates',
      'routeEngine',
    ]);
  });
});
