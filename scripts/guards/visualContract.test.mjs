import { describe, expect, it } from 'vitest';
import { readText } from './shared.mjs';
import {
  VISUAL_CONTRACT_MARKERS,
  VISUAL_CONTRACT_PATH,
  checkVisualContract,
  runVisualContract,
} from './visualContract.mjs';

const validSource = VISUAL_CONTRACT_MARKERS.map(({ needle }) => needle).join('\n');

describe('checkVisualContract', () => {
  it('accepts a source carrying every required marker', () => {
    expect(checkVisualContract(validSource)).toEqual([]);
  });

  it('reports the heading when it is missing', () => {
    expect(checkVisualContract(validSource.replace('Visual UX and Layout Contract', ''))).toEqual([
      'is missing the Visual UX and Layout Contract heading',
    ]);
  });

  it('reports the no-document-scroll rule when it is missing', () => {
    expect(checkVisualContract(validSource.replace('must not scroll', ''))).toEqual([
      'is missing the no-document-scroll rule',
    ]);
  });

  it('reports the disclaimer when it is missing', () => {
    expect(
      checkVisualContract(validSource.replace('does not establish visual correctness', ''))
    ).toEqual(['is missing the "does not establish visual correctness" disclaimer']);
  });
});

describe('runVisualContract', () => {
  it('passes on the real CLAUDE.md', () => {
    expect(runVisualContract()).toEqual([]);
    expect(checkVisualContract(readText(VISUAL_CONTRACT_PATH))).toEqual([]);
  });

  it('reports a missing file', () => {
    expect(runVisualContract('CLAUDE.missing.md')).toEqual(['CLAUDE.missing.md is missing']);
  });
});
