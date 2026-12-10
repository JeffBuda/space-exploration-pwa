import { describe, expect, it } from 'vitest';
import { formatId, nextDecisionId, rebuildDecisionLog } from './decisionIds.mjs';

const HEAD = '# Decisions\n\n| ID | Date | Decision | Why |\n| --- | --- | --- | --- |\n';
const row = (id, text = 'a decision') => `| D-${id} | 2026-12-09 | ${text} | why |`;
const log = (...rows) => `${HEAD}${rows.join('\n')}\n`;

describe('nextDecisionId', () => {
  it('is one more than the highest ID in any text given', () => {
    expect(nextDecisionId(log(row('056')), log(row('057')))).toBe('D-058');
    expect(nextDecisionId(log(row('057')), log(row('056')))).toBe('D-058');
  });

  it('starts at D-001 when there are no rows', () => {
    expect(nextDecisionId('# Decisions\n')).toBe('D-001');
  });

  it('pads to three digits', () => {
    expect(formatId(9)).toBe('D-009');
  });
});

describe('rebuildDecisionLog', () => {
  it('appends this branch rows to origin/main', () => {
    const main = log(row('056'));
    const working = log(row('056'), row('057', 'branch'));
    expect(rebuildDecisionLog({ mainText: main, workingText: working })).toBe(
      log(row('056'), row('057', 'branch'))
    );
  });

  it('gives a branch row that main already uses the next free ID', () => {
    const main = log(row('057', 'main owns it'));
    const working = log(row('057', 'branch wants it'));
    expect(rebuildDecisionLog({ mainText: main, workingText: working })).toBe(
      log(row('057', 'main owns it'), row('058', 'branch wants it'))
    );
  });

  it('numbers two branch rows that share an ID apart', () => {
    const main = log(row('056'));
    const working = log(row('056'), row('057', 'first'), row('057', 'second'));
    expect(rebuildDecisionLog({ mainText: main, workingText: working })).toBe(
      log(row('056'), row('057', 'first'), row('058', 'second'))
    );
  });

  it('does not duplicate a main row that a re-aligned table pads differently', () => {
    const main = log('| D-056 | 2026-12-09 | a decision | why |');
    const working = log('| D-056 | 2026-12-09 | a decision       | why      |');
    expect(rebuildDecisionLog({ mainText: main, workingText: working })).toBe(main);
  });

  it('adds a row built from the next free ID', () => {
    const main = log(row('057'));
    const next = rebuildDecisionLog({
      mainText: main,
      workingText: main,
      newRow: (id) => row(id.slice(2), 'new game'),
    });
    expect(next.trimEnd().split('\n').at(-1)).toBe(row('058', 'new game'));
  });

  it('refuses an edit outside the rows', () => {
    const main = log(row('057'));
    expect(() =>
      rebuildDecisionLog({ mainText: main, workingText: main.replace('# Decisions', '# Edited') })
    ).toThrow(/edits outside new rows/);
  });

  it('takes the rows main gained since the branch began', () => {
    const branch = log(row('056'), row('057', 'branch'));
    const main = log(row('056'), row('057', 'main'));
    expect(rebuildDecisionLog({ mainText: main, workingText: branch })).toBe(
      log(row('056'), row('057', 'main'), row('058', 'branch'))
    );
  });
});
