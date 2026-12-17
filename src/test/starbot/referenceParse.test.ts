import { describe, expect, it } from 'vitest';
import { parseReferenceTable } from '@/starbot/reference/referenceParse';

describe('parseReferenceTable', () => {
  it('parses a row with every optional field set', () => {
    const [entry] = parseReferenceTable(
      'Flight | warp | requires-confirmation | routed | engage_warp | ENGAGE_WARP | {"kind":"warp","seconds":5} | status | Proceed? | Starts the jump. | warp; engage'
    );
    expect(entry).toEqual({
      group: 'Flight',
      name: 'warp',
      result: 'Starts the jump.',
      expects: { kind: 'warp', seconds: 5 },
      policy: 'requires-confirmation',
      engine: ['ENGAGE_WARP'],
      intentId: 'engage_warp',
      replyIncludes: 'Proceed?',
      after: 'status',
      scenario: 'routed',
      inputs: ['warp', 'engage'],
    });
  });

  it('leaves optional fields absent and reads an empty expects as chat-only', () => {
    const [entry] = parseReferenceTable(
      'Conversation | greeting | chat-only |  |  |  |  |  | StarBot | A hello. | hi'
    );
    expect(entry?.expects).toBeNull();
    expect(entry).not.toHaveProperty('engine');
    expect(entry).not.toHaveProperty('intentId');
    expect(entry).not.toHaveProperty('after');
    expect(entry).not.toHaveProperty('scenario');
  });

  it('skips blank lines and #-comment lines', () => {
    const entries = parseReferenceTable(
      '# group | name | ...\n\nConversation | greeting | chat-only |  |  |  |  |  | StarBot | A hello. | hi\n'
    );
    expect(entries).toHaveLength(1);
    expect(entries[0]?.name).toBe('greeting');
  });

  it('rejects a row with the wrong number of columns', () => {
    expect(() => parseReferenceTable('Flight | warp | read-only')).toThrow(
      'reference line 1: expected 11 columns, found 3'
    );
  });

  it('rejects an unknown group and an unknown intentId', () => {
    expect(() =>
      parseReferenceTable('Nope | warp | read-only |  |  |  | {"kind":"warp"} |  | x | y | warp')
    ).toThrow('unknown group "Nope"');
    expect(() =>
      parseReferenceTable(
        'Flight | warp | read-only |  | no_such_intent |  | {"kind":"warp"} |  | x | y | warp'
      )
    ).toThrow('unknown intentId "no_such_intent"');
  });

  it('rejects a non-object expects', () => {
    expect(() =>
      parseReferenceTable('Flight | warp | read-only |  |  |  | 42 |  | x | y | warp')
    ).toThrow('expects must be a JSON object or empty');
  });
});
