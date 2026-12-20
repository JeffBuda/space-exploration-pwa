import { checkSource, type CheckedProgram } from '../../../src/pybot/check/check';
import { functionScope, moduleBindings } from '../../../src/pybot/check/scope';
import { parseSource } from '../../../src/pybot/grammar/parse';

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
  const body = parsed.module.body;
  return {
    module: parsed.module,
    functions: body.flatMap((statement) =>
      statement.kind === 'FunctionDef' ? [functionScope(statement)] : []
    ),
    bindings: moduleBindings(body),
  };
}
