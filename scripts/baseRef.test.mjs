import { describe, expect, it } from 'vitest';
import { DEFAULT_BASE_BRANCH, resolveBaseRef } from './baseRef.mjs';

describe('resolveBaseRef', () => {
  it('uses the branch the pull request targets, so a stacked PR diffs against its parent', () => {
    expect(resolveBaseRef({ GITHUB_BASE_REF: 'mg/a1-persistence-roundtrip' })).toBe(
      'origin/mg/a1-persistence-roundtrip'
    );
  });

  it('still resolves a PR that targets main', () => {
    expect(resolveBaseRef({ GITHUB_BASE_REF: 'main' })).toBe('origin/main');
  });

  it('falls back to main when there is no PR base (push or local run)', () => {
    expect(resolveBaseRef({})).toBe(`origin/${DEFAULT_BASE_BRANCH}`);
  });

  it('treats an empty or blank base ref as absent', () => {
    expect(resolveBaseRef({ GITHUB_BASE_REF: '' })).toBe('origin/main');
    expect(resolveBaseRef({ GITHUB_BASE_REF: '   ' })).toBe('origin/main');
  });

  it('reads process.env by default', () => {
    expect(resolveBaseRef()).toMatch(/^origin\/.+/);
  });
});
