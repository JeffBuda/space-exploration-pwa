import { REFERENCE_ENTRIES } from './commandReference';
import { REFERENCE_GROUPS } from './referenceGroups';
import type { ReferenceEntry, ReferenceGroup } from './referenceTypes';

export interface CommandExample {
  readonly name: string;
  /** Every phrase that triggers the command; the first is the canonical one. */
  readonly phrases: readonly string[];
  /** A line the player must send first, when the phrases only work after it. */
  readonly after?: string;
}

export interface CommandExampleGroup {
  readonly group: ReferenceGroup;
  readonly commands: readonly CommandExample[];
}

/** Every command StarBot understands, grouped by intent. An intent with no command is left out. */
export function commandExampleGroups(
  entries: readonly ReferenceEntry[] = REFERENCE_ENTRIES
): readonly CommandExampleGroup[] {
  return REFERENCE_GROUPS.flatMap((group) => {
    const commands = entries
      .filter((entry) => entry.group === group)
      .map(({ name, inputs, after }) => ({ name, phrases: inputs, after }));
    return commands.length === 0 ? [] : [{ group, commands }];
  });
}
