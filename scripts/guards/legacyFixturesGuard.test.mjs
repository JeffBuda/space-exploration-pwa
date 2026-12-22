import { describe, expect, it } from 'vitest';
import {
  LEGACY_FIXTURES_PREFIX,
  legacyFixtureProblems,
  parseNameStatus,
} from './legacyFixturesGuard.mjs';

describe('legacyFixturesGuard', () => {
  it('parses git diff --name-status lines including renames', () => {
    const parsed = parseNameStatus(
      [
        `A\t${LEGACY_FIXTURES_PREFIX}v2.json`,
        `M\t${LEGACY_FIXTURES_PREFIX}v1.json`,
        `R100\t${LEGACY_FIXTURES_PREFIX}old.json\t${LEGACY_FIXTURES_PREFIX}new.json`,
      ].join('\n')
    );
    expect(parsed).toEqual([
      { status: 'A', path: `${LEGACY_FIXTURES_PREFIX}v2.json` },
      { status: 'M', path: `${LEGACY_FIXTURES_PREFIX}v1.json` },
      { status: 'R100', path: `${LEGACY_FIXTURES_PREFIX}old.json` },
    ]);
  });

  it('allows adding new fixtures on any branch', () => {
    expect(
      legacyFixtureProblems({
        branch: 'feat/new-probes',
        changes: [{ status: 'A', path: `${LEGACY_FIXTURES_PREFIX}v2.json` }],
      })
    ).toEqual([]);
  });

  it('rejects modifying, deleting, or renaming existing fixtures on feature branches', () => {
    const problems = legacyFixtureProblems({
      branch: 't3/feat-refactor',
      changes: [
        { status: 'M', path: `${LEGACY_FIXTURES_PREFIX}pre-phase1.json` },
        { status: 'D', path: `${LEGACY_FIXTURES_PREFIX}old.json` },
      ],
    });
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.join('\n')).toContain('pre-phase1.json');
    expect(problems.join('\n')).toContain('old.json');
  });

  it('allows intentional guardrail branches (guards/, t3/guards/)', () => {
    expect(
      legacyFixtureProblems({
        branch: 't3/guards/fix-corrupt-fixture',
        changes: [{ status: 'M', path: `${LEGACY_FIXTURES_PREFIX}pre-phase1.json` }],
      })
    ).toEqual([]);
  });
});
