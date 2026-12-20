import { moduleMember as mathMember } from './mathModule';
import { randomMemberName } from './random/randomTable';
import type { Value } from './values';

/** A member of a module PyBot runs, as a value: math's functions and constants, and random's functions (S2-5). */
export function moduleMember(module: string, attr: string): Value | undefined {
  if (module !== 'random') {
    return mathMember(module, attr);
  }
  const name = randomMemberName(attr);
  return name === undefined ? undefined : { type: 'builtin', name };
}
