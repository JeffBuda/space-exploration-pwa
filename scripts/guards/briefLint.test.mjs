import { describe, expect, it } from 'vitest';
import { lintBrief, runBriefLint } from './briefLint.mjs';

const GOOD = `---
id: MY_GAME
archetype: ACTIVITY
trigger: none
assistThreshold: 50
maxSteps: 360
inputBudget: 2048
win: It wins.
lose: It loses.
---

## Idea

Tap.

## Input

One tap.

## Win and lose

Taps win.

## Assist

A d100.

## Accessibility statement

A real button.

## Tuning

- tapsNeeded: 4.
`;

describe('lintBrief', () => {
  it('accepts a complete brief', () => {
    expect(lintBrief('MY_GAME.md', GOOD)).toEqual([]);
  });

  it('reports missing front matter and missing keys', () => {
    expect(lintBrief('MY_GAME.md', '## Idea\n')).toEqual(['MY_GAME.md: front matter is missing']);
    expect(lintBrief('MY_GAME.md', GOOD.replace('archetype: ACTIVITY\n', ''))).toEqual([
      'MY_GAME.md: front matter key "archetype" is missing',
    ]);
  });

  it('reports an id that is not the file name', () => {
    expect(lintBrief('OTHER.md', GOOD)).toEqual([
      'OTHER.md: id must match the file name (MY_GAME)',
    ]);
  });

  it('reports a missing section and an empty one', () => {
    expect(lintBrief('MY_GAME.md', GOOD.replace('## Assist\n\nA d100.\n\n', ''))).toEqual([
      'MY_GAME.md: section "Assist" is missing',
    ]);
    expect(lintBrief('MY_GAME.md', GOOD.replace('A real button.', ''))).toEqual([
      'MY_GAME.md: section "Accessibility statement" is empty',
    ]);
  });

  it('passes for every brief in the repository', () => {
    expect(runBriefLint()).toEqual([]);
  });
});
