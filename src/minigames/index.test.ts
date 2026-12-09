import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { describeMinigameContract } from '@/test/minigameContract';
import { renderTransitionsMarkdown } from '@/test/minigameTransitions';
import { MINIGAME_DEFS } from '@/minigames';

const bindings = Object.values(MINIGAME_DEFS);
const DOC = 'docs/minigames/TRANSITIONS.md';

bindings.forEach(describeMinigameContract);

describe('minigame registry', () => {
  it('keys every binding by its own kind, all played on the shared MINIGAME phase', () => {
    for (const [kind, binding] of Object.entries(MINIGAME_DEFS)) expect(binding.kind).toBe(kind);
    expect(new Set(bindings.map((binding) => binding.phase))).toEqual(new Set(['MINIGAME']));
  });

  it('keeps the generated transition diagram in sync with the sims', () => {
    const rendered = renderTransitionsMarkdown(bindings);
    if (process.env.UPDATE_DOCS) writeFileSync(DOC, rendered);
    expect(readFileSync(DOC, 'utf8').replace(/\r\n/g, '\n')).toBe(rendered);
  });
});
