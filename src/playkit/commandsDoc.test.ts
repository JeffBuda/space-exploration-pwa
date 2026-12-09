/**
 * COMMANDS.md drift test (GRD-037): the committed file must equal the rendering of the ledger.
 * Run with `UPDATE_DOCS=1`, then prettier, to rewrite it.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderCommandsDoc } from './commandsDoc';
import { ledgerIntents, ledgerKeysWithStatus } from './ledgerView';

const DOC = new URL('../../docs/starbot/COMMANDS.md', import.meta.url);

describe('COMMANDS.md', () => {
  it('lists every intent, missing action, and internal action of the ledger', () => {
    const doc = renderCommandsDoc();
    for (const { key } of ledgerIntents()) expect(doc).toContain(`\`${key}\``);
    for (const key of [...ledgerKeysWithStatus('missing'), ...ledgerKeysWithStatus('internal')]) {
      expect(doc).toContain(`\`${key}\``);
    }
    expect(doc).toContain(`## Intents (${ledgerIntents().length})`);
  });

  it('matches the committed file', () => {
    const rendered = renderCommandsDoc();
    if (process.env.UPDATE_DOCS) writeFileSync(DOC, rendered);
    const committed = readFileSync(DOC, 'utf8').replace(/\r\n/g, '\n');
    expect(committed).toBe(rendered);
  });
});
