import type { AliasNode, ImportFromNode, ImportNode, Span } from '../ast/nodes';
import { isImportable } from '../check/names';
import { errorAt, type PyError } from './errors';
import { isStateMember, moduleMember } from './modules';
import { bindImportedState, bindName } from './scope';
import { done, failure, type Step, type VmState } from './state';
import type { Value } from './values';

/** The first module in the list that is not whitelisted, as a runtime ImportError fault. */
function disallowedModule(modules: readonly string[], span: Span): PyError | undefined {
  const module = modules.find((name) => !isImportable(name));
  return module === undefined
    ? undefined
    : errorAt('ImportError', `No module named '${module}'`, span);
}

function importBinding(alias: AliasNode): readonly [string, Value] {
  if (alias.asname !== null) {
    return [alias.asname, { type: 'module', name: alias.name }];
  }
  const dot = alias.name.indexOf('.');
  const root = dot < 0 ? alias.name : alias.name.slice(0, dot);
  return [root, { type: 'module', name: root }];
}

/** `import math`, `import pybot.v1 as v1`, `import pybot.v1.probe.log as log`: binds each whitelisted module or alias. */
export function execImport(state: VmState, node: ImportNode): Step<null> {
  const modules = node.names.map((alias) => alias.name);
  const refused = disallowedModule(modules, node.span);
  if (refused !== undefined) {
    return failure(state, refused);
  }
  const next = node.names.reduce<VmState>((acc, alias) => {
    const [localName, value] = importBinding(alias);
    return bindName(acc, localName, value);
  }, state);
  return done(next, null);
}

function bindOneFrom(state: VmState, module: string, alias: AliasNode, span: Span): Step<null> {
  const localName = alias.asname ?? alias.name;
  if (isStateMember(module, alias.name)) {
    return done(bindImportedState(state, localName, alias.name), null);
  }
  const member = moduleMember(module, alias.name);
  if (member === undefined) {
    return failure(
      state,
      errorAt('ImportError', `cannot import name '${alias.name}' from '${module}'`, span)
    );
  }
  return done(bindName(state, localName, member), null);
}

/**
 * `from <module> import <names>`: explicitly binds each named member or submodule (with optional `as` alias).
 * Wildcard (`*`), relative, and non-whitelisted imports defensively FAULT at runtime even if Check was bypassed.
 */
export function execImportFrom(state: VmState, node: ImportFromNode): Step<null> {
  if (node.level > 0 || node.module === null) {
    return failure(
      state,
      errorAt('ImportError', 'relative imports are not allowed in PyBot', node.span)
    );
  }
  if (node.names.some((alias) => alias.name === '*')) {
    return failure(
      state,
      errorAt('SyntaxError', 'wildcard imports (import *) are not allowed in PyBot', node.span)
    );
  }
  const module = node.module;
  const refused = disallowedModule([module], node.span);
  if (refused !== undefined) {
    return failure(state, refused);
  }
  return node.names.reduce<Step<null>>(
    (acc, alias) => (acc.ok ? bindOneFrom(acc.state, module, alias, node.span) : acc),
    done(state, null)
  );
}
