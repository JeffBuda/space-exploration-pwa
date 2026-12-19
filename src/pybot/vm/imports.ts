import type { ImportFromNode, ImportNode, Span } from '../ast/nodes';
import { errorAt, type PyError } from './errors';
import { moduleMember } from './mathModule';
import { done, failure, type Step, type VmState } from './state';
import { bindName } from './scope';
import type { Value } from './values';

/** The modules the VM runs. Check allows `random` and `pybot` too (PB-048, PB-144); their runtime arrives in S2-5 and S3-4. */
const RUNNABLE: readonly string[] = Object.freeze(['math']);

function notRunYet(module: string, span: Span): PyError {
  const message =
    module === 'pybot'
      ? 'PyBot does not run the pybot helper library yet'
      : `PyBot does not run the ${module} module yet`;
  return errorAt('NotYetSupported', message, span);
}

/** The first module in the list that the VM does not run, as the fault it raises. */
function unrunnable(modules: readonly string[], span: Span): PyError | undefined {
  const module = modules.find((name) => !RUNNABLE.includes(name));
  return module === undefined ? undefined : notRunYet(module, span);
}

interface ImportedMember {
  readonly name: string;
  readonly member: Value | undefined;
}

function bindAll(state: VmState, bindings: readonly (readonly [string, Value])[]): VmState {
  return bindings.reduce((next, [name, value]) => bindName(next, name, value), state);
}

/** `import math`: binds the module name, so `math.sqrt` can be read through it (LANGUAGE.md section 4). */
export function execImport(state: VmState, node: ImportNode): Step<null> {
  const modules = node.names.map((alias) => alias.name);
  const refused = unrunnable(modules, node.span);
  if (refused !== undefined) {
    return failure(state, refused);
  }
  const bindings = modules.map((name): readonly [string, Value] => [
    name,
    { type: 'module', name },
  ]);
  return done(bindAll(state, bindings), null);
}

/** `from math import sqrt, pi`: binds each named member directly, with no module name in between. */
export function execImportFrom(state: VmState, node: ImportFromNode): Step<null> {
  const module = node.module ?? '';
  const refused = unrunnable([module], node.span);
  if (refused !== undefined) {
    return failure(state, refused);
  }
  const members = node.names.map((alias): ImportedMember => ({
    name: alias.name,
    member: moduleMember(module, alias.name),
  }));
  const missing = members.find((entry) => entry.member === undefined);
  if (missing !== undefined) {
    const message = `PyBot cannot import ${missing.name} from ${module}`;
    return failure(state, errorAt('NotYetSupported', message, node.span));
  }
  const bindings = members.flatMap((entry): readonly (readonly [string, Value])[] =>
    entry.member === undefined ? [] : [[entry.name, entry.member] as const]
  );
  return done(bindAll(state, bindings), null);
}
