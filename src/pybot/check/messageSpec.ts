import type { LadderStep } from './codes';

/** What a message names: the identifier, operator or type at the problem, and a second value such as a module. */
export interface Detail {
  readonly subject: string;
  readonly extra: string;
}

export interface MessageSpec {
  readonly text: (detail: Detail) => string;
  readonly ladder: LadderStep | null;
}

/** A message that does not name anything from the script. */
export function fixed(text: string, ladder: LadderStep | null = null): MessageSpec {
  return { text: () => text, ladder };
}
