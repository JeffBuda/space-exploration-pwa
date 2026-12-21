import { describe, expect, it } from 'vitest';
import { pybotBundleProblems } from './pybotBundleProof.mjs';

describe('pybot bundle proof: the mobile bundle does not mention PyBot before Phase 8', () => {
  it('passes a bundle with no PyBot text', () => {
    expect(pybotBundleProblems([{ path: 'assets/index-abc.js', text: 'const game = 1;' }])).toEqual(
      []
    );
  });

  it('fails a bundle chunk that mentions PyBot in any case', () => {
    const problems = pybotBundleProblems([
      { path: 'assets/index-abc.js', text: 'const x = "PyBot";' },
      { path: 'index.html', text: '<!-- pybot -->' },
    ]);
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain('assets/index-abc.js mentions PyBot');
  });

  it('ignores the separately served IDE folder', () => {
    expect(pybotBundleProblems([{ path: 'pybot-ide/assets/app.js', text: 'PyBot IDE' }])).toEqual(
      []
    );
  });

  it('skips the PyBot mention check when gate G1 is approved', () => {
    expect(
      pybotBundleProblems([{ path: 'sw.js', text: 'pybot-ide' }], { gatesApproved: true })
    ).toEqual([]);
  });
});
