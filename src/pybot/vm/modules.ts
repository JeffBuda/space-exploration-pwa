import { isQueryName } from '../queries/spec';
import { moduleMember as mathMember } from './mathModule';
import { randomMemberName } from './random/randomTable';
import type { Value } from './values';

/**
 * A member of a module PyBot runs, as a value: math's functions and constants, random's functions (S2-5), and the native
 * queries of the pybot module (S3-3). The helper library is not a member until S3-4.
 */
export function moduleMember(module: string, attr: string): Value | undefined {
  if (module === 'pybot') {
    return isQueryName(attr) ? { type: 'builtin', name: attr } : undefined;
  }
  if (module !== 'random') {
    return mathMember(module, attr);
  }
  const name = randomMemberName(attr);
  return name === undefined ? undefined : { type: 'builtin', name };
}
