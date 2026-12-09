import { describe, expect, it } from 'vitest';
import { branchPrefixOf, lintHandoff, parseFrontMatter } from './handoffFile.mjs';

const GOOD = `---
workstream: W3
branch: w3/skeleton
depends_on: [W1, W2]
owns:
  - docs/starbot/**
  - src/playkit/**
must_not_touch:
  - src/engine/**
---

## Goal
## Requirements
## Read first
## Steps
## Done when
## Stop and ask when
`;

describe('parseFrontMatter', () => {
  it('reads scalars, inline lists and block lists', () => {
    expect(parseFrontMatter(GOOD)).toEqual({
      workstream: 'W3',
      branch: 'w3/skeleton',
      depends_on: ['W1', 'W2'],
      owns: ['docs/starbot/**', 'src/playkit/**'],
      must_not_touch: ['src/engine/**'],
    });
  });

  it('returns null without front matter', () => {
    expect(parseFrontMatter('# title')).toBeNull();
  });
});

describe('lintHandoff', () => {
  it('accepts a complete prompt', () => {
    expect(lintHandoff('W3.md', GOOD)).toEqual([]);
  });

  it('reports a missing front matter', () => {
    expect(lintHandoff('W3.md', '# x')).toEqual(['W3.md: front matter is missing']);
  });

  it('reports a missing key and a missing section', () => {
    const broken = GOOD.replace('must_not_touch:\n  - src/engine/**\n', '').replace(
      '## Steps\n',
      ''
    );
    const problems = lintHandoff('W3.md', broken);
    expect(problems).toContain('W3.md: front matter key "must_not_touch" is missing');
    expect(problems).toContain('W3.md: section "Steps" is missing');
  });

  it('reports a workstream or branch that does not match the file name', () => {
    const problems = lintHandoff('W4.md', GOOD);
    expect(problems).toContain('W4.md: workstream must be W4');
    expect(problems).toContain('W4.md: branch must start with w4/');
  });
});

describe('minigame handoffs', () => {
  const MG = GOOD.replace('W3', 'A1').replace('w3/skeleton', 'mg/a1-persistence-roundtrip');

  it('accepts an mg branch named after its id', () => {
    expect(lintHandoff('A1.md', MG)).toEqual([]);
  });

  it('rejects an mg branch that does not match the file name', () => {
    expect(lintHandoff('A2.md', MG)).toEqual([
      'A2.md: workstream must be A2',
      'A2.md: branch must start with mg/a2-',
    ]);
  });

  it('derives the branch prefix from the id', () => {
    expect(branchPrefixOf('W12')).toBe('w12/');
    expect(branchPrefixOf('C7')).toBe('mg/c7-');
  });
});
