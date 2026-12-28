import { describe, expect, it } from 'vitest';
import {
  THRESHOLDS,
  budgetFor,
  evaluateBudget,
  isEditorChunk,
  isEntry,
  precachedChunks,
} from './check-bundle-budget.mjs';

const KB = 1024;
const asset = (name, gzippedKb, rawKb = gzippedKb * 3) => ({
  name,
  raw: rawKb * KB,
  gzipped: gzippedKb * KB,
});

describe('budgetFor', () => {
  it('gives the entry chunk its own ceiling, and other chunks a smaller one', () => {
    expect(isEntry('index-abc.js')).toBe(true);
    expect(isEntry('signalJammerUi-abc.js')).toBe(false);
    expect(isEditorChunk('PyBotCodeEditor-abc.js')).toBe(true);
    expect(budgetFor('index-abc.js').gzippedMax).toBe(THRESHOLDS.entryGzippedMax);
    expect(budgetFor('PyBotCodeEditor-abc.js').gzippedMax).toBe(THRESHOLDS.editorChunkGzippedMax);
    expect(budgetFor('landerUi-abc.js').gzippedMax).toBe(THRESHOLDS.chunkGzippedMax);
    expect(budgetFor('index-abc.css').gzippedMax).toBe(THRESHOLDS.cssGzippedMax);
  });
});

describe('precachedChunks', () => {
  it('reads every asset script named in a service worker', () => {
    const source =
      'e=[{url:"assets/index-A1.js"},{url:"assets/landerUi-B2.js"},{url:"index.html"}]';
    expect(precachedChunks(source)).toEqual(new Set(['index-A1.js', 'landerUi-B2.js']));
  });
});

describe('evaluateBudget', () => {
  const precached = new Set(['index-a.js', 'gameUi-b.js']);

  it('passes when every chunk is in budget and precached', () => {
    const { passed, lines } = evaluateBudget(
      [asset('index-a.js', 200), asset('gameUi-b.js', 5), asset('index-a.css', 10)],
      precached
    );
    expect(passed).toBe(true);
    expect(lines.at(-1)).toBe('All assets within budget');
  });

  it('fails when a lazy chunk is over its smaller ceiling', () => {
    const { passed, lines } = evaluateBudget([asset('gameUi-b.js', 60)], precached);
    expect(passed).toBe(false);
    expect(lines.some((line) => line.startsWith('[FAIL] gameUi-b.js'))).toBe(true);
  });

  it('fails when the entry chunk grows past its ceiling', () => {
    const overCeiling = THRESHOLDS.entryGzippedMax / KB + 1;
    expect(evaluateBudget([asset('index-a.js', overCeiling)], precached).passed).toBe(false);
  });

  it('fails when a chunk is not precached, so a lazy game would not load offline', () => {
    const { passed, lines } = evaluateBudget([asset('late-c.js', 5)], precached);
    expect(passed).toBe(false);
    expect(lines).toContain('[FAIL] late-c.js is not in the service worker precache');
  });

  it('fails on raw size even when gzip is small', () => {
    const overRawCeiling = THRESHOLDS.jsRawMax / KB + 1;
    expect(evaluateBudget([asset('gameUi-b.js', 5, overRawCeiling)], precached).passed).toBe(false);
  });
});
