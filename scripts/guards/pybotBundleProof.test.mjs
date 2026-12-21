import { describe, expect, it } from 'vitest';
import { pybotBundleProblems } from './pybotBundleProof.mjs';

describe('pybot bundle proof: the mobile bundle isolates PyBot and never bundles the IDE', () => {
  it('passes a bundle with no PyBot text', () => {
    expect(pybotBundleProblems([{ path: 'assets/index-abc.js', text: 'const game = 1;' }])).toEqual(
      []
    );
  });

  it('fails a bundle chunk that mentions PyBot in any case before G1', () => {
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

  it('allows src/pybot runtime symbols in mobile assets when gate G2 is approved', () => {
    expect(
      pybotBundleProblems(
        [
          { path: 'assets/index-abc.js', text: 'const pybot = { mode: "IDLE" };' },
          { path: 'sw.js', text: 'navigateFallbackDenylist: [/pybot-ide/, /pybot-docs/]' },
          { path: 'pybot-ide/assets/app.js', text: 'PyBotIDE cm-editor @codemirror' },
        ],
        { gatesApproved: true, g2Approved: true }
      )
    ).toEqual([]);
  });

  it('forbids CodeMirror and PyBotIDE in mobile assets even when gate G2 is approved', () => {
    const problems = pybotBundleProblems(
      [
        { path: 'assets/index-abc.js', text: 'const editor = "cm-editor";' },
        { path: 'assets/vendor.js', text: 'import "@codemirror/view";' },
        { path: 'assets/other.js', text: 'const title = "PyBotIDE";' },
      ],
      { gatesApproved: true, g2Approved: true }
    );
    expect(problems).toHaveLength(3);
    expect(problems[0]).toContain('bundles PyBotIDE/CodeMirror');
  });
});
