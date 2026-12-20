import { preludeMember } from './prelude';
import { moduleMember as mathMember } from './mathModule';
import { randomMemberName } from './random/randomTable';
import type { Value } from './values';

/**
 * A member of a module PyBot runs, as a value: math's functions and constants, random's functions (S2-5), and the
 * pybot module: its native queries (S3-3) and its helper library (S3-4).
 */
export function moduleMember(module: string, attr: string): Value | undefined {
  if (module === 'pybot') {
    return preludeMember(attr);
  }
  if (module !== 'random') {
    return mathMember(module, attr);
  }
  const name = randomMemberName(attr);
  return name === undefined ? undefined : { type: 'builtin', name };
}
