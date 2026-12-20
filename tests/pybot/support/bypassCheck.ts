import type { ModuleNode } from '../../../src/pybot/ast/nodes';
import type { CheckedProgram } from '../../../src/pybot/check/check';
import { functionScope, moduleBindings } from '../../../src/pybot/check/scope';
import { parseSource } from '../../../src/pybot/grammar/parse';

/** The checked-program shape of a parsed module, built without running Check. */
export function programOfTree(module: ModuleNode): CheckedProgram {
  const body = module.body;
  return {
    module,
    functions: body.flatMap((statement) =>
      statement.kind === 'FunctionDef' ? [functionScope(statement)] : []
    ),
    bindings: moduleBindings(body),
  };
}

/**
 * A program the VM runs even though Check refuses it. Only the run-time charters use this, to prove the VM refuses on its
 * own when Check is bypassed (SAFETY.md, defence in depth). Throws when the parser refuses the source.
 */
export function programWithoutCheck(source: string): CheckedProgram {
  const parsed = parseSource(source);
  if (!parsed.ok) {
    throw new Error('the bypass needs a script the parser accepts');
  }
  return programOfTree(parsed.module);
}
