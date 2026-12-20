import { checkSource, type CheckedProgram } from '../../../src/pybot/check/check';
import { parseSource } from '../../../src/pybot/grammar/parse';
import { programOfTree } from './bypassCheck';

/**
 * The checked program of a script that no rule refuses except the aliasing rule (LANGUAGE.md section 3, S2-8), or
 * undefined when Check refuses it for another reason or cannot parse it. The VM still runs what that rule refuses, so the
 * tests and the fuzzer use this to show what the VM would have answered.
 */
export function programBeyondAliasing(source: string): CheckedProgram | undefined {
  const outcome = checkSource(source);
  if (outcome.ok) {
    return outcome.program;
  }
  if (!outcome.diagnostics.every((item) => item.code.startsWith('alias.'))) {
    return undefined;
  }
  const parsed = parseSource(source);
  if (!parsed.ok) {
    return undefined;
  }
  return programOfTree(parsed.module);
}
