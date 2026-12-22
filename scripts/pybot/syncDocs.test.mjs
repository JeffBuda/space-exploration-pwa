import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { manifestMatches } from './buildApiManifest.mjs';
import {
  ROOT,
  parseProbeSpecs,
  parseQuerySpecs,
  parseVerbTable,
  readLiveSources,
  renderRuntimeReference,
} from './syncDocs.mjs';

describe('pybot:docs:sync generates runtime-reference.md directly from live source', () => {
  const sources = readLiveSources();

  it('parses all ship verbs, native queries, and probe tiers from TypeScript sources', () => {
    expect(parseVerbTable(sources.verbTable).length).toBeGreaterThanOrEqual(35);
    expect(parseQuerySpecs(sources.querySpec)).toHaveLength(13);
    expect(parseProbeSpecs(sources.probeBearing).map((tier) => tier.tierId)).toEqual([
      'recon_mk1',
      'recon_mk2',
      'recon_mk3',
    ]);
  });

  it('matches the committed pybot-docs/reference/runtime-reference.md (no drift)', async () => {
    const rendered = await renderRuntimeReference(sources);
    const committed = readFileSync(
      join(ROOT, 'pybot-docs', 'reference', 'runtime-reference.md'),
      'utf8'
    );
    expect(manifestMatches(committed, rendered)).toBe(true);
  });

  it('is deterministic across repeated renders', async () => {
    expect(await renderRuntimeReference(sources)).toBe(await renderRuntimeReference(sources));
  });
});
