import { describe, expect, it } from 'vitest';
import { REFERENCE_ENTRIES } from './commandReference';
import { commandExampleGroups } from './commandExamples';
import { REFERENCE_GROUPS } from './referenceGroups';
import type { ReferenceEntry } from './referenceTypes';

describe('commandExampleGroups', () => {
  const groups = commandExampleGroups();

  it('lists every reference entry with every one of its phrases, in intent order', () => {
    const listed = groups.flatMap((group) => group.commands);
    expect(listed).toHaveLength(REFERENCE_ENTRIES.length);
    const phrases = listed.flatMap((command) => command.phrases);
    const inIntentOrder = REFERENCE_GROUPS.flatMap((group) =>
      REFERENCE_ENTRIES.filter((entry) => entry.group === group).flatMap((entry) => entry.inputs)
    );
    expect(phrases).toEqual(inIntentOrder);
    expect(groups.map((group) => group.group)).toEqual(
      REFERENCE_GROUPS.filter((group) => groups.some((item) => item.group === group))
    );
  });

  it('gives each intent only the commands that belong to it', () => {
    for (const { group, commands } of groups) {
      const expected = REFERENCE_ENTRIES.filter((entry) => entry.group === group).map(
        (entry) => entry.name
      );
      expect(commands.map((command) => command.name)).toEqual(expected);
    }
  });

  it('keeps the "after" line of a command that needs one', () => {
    const copy = groups.flatMap((group) => group.commands).find((c) => c.name === 'copy the chat');
    expect(copy?.after).toBe('status');
  });

  it('leaves out an intent that has no command', () => {
    const onlyStatus: readonly ReferenceEntry[] = REFERENCE_ENTRIES.filter(
      (entry) => entry.name === 'status'
    );
    expect(commandExampleGroups(onlyStatus).map((group) => group.group)).toEqual(['Ship and chat']);
    expect(commandExampleGroups([])).toEqual([]);
  });
});
