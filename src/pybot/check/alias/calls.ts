import { lookup } from '../../../lib/records';
import type { CallNode, Expression } from '../../ast/nodes';
import { ALLOWED_BUILTINS } from '../names';
import { isBound } from '../resolve';
import type { DefScope } from './model';

/** What a call runs: a builtin, a function of a whitelisted module, a method on a value, or anything else. */
export type Callee =
  | { readonly tag: 'builtin'; readonly name: string }
  | { readonly tag: 'module'; readonly module: string; readonly member: string }
  | { readonly tag: 'method'; readonly receiver: Expression; readonly attr: string }
  | { readonly tag: 'user' };

const user = (): Callee => ({ tag: 'user' });

/** The pybot helpers are PyBot source that could keep their arguments, so they count as the script's own functions. */
function fromModule(module: string, member: string): Callee {
  return module === 'pybot' || module === 'pybot.helpers'
    ? user()
    : { tag: 'module', module, member };
}

function isLocal(name: string, scope: DefScope): boolean {
  return scope.context.locals?.has(name) === true;
}

function nameCallee(name: string, scope: DefScope): Callee {
  if (isLocal(name, scope)) {
    return user();
  }
  const imported = lookup(scope.imported, name);
  if (imported !== undefined) {
    return fromModule(imported, name);
  }
  if (isBound(name, scope.context)) {
    return user();
  }
  return ALLOWED_BUILTINS.includes(name) ? { tag: 'builtin', name } : user();
}

function attributeCallee(receiver: Expression, attr: string, scope: DefScope): Callee {
  const moduleName =
    receiver.kind === 'Name' && !isLocal(receiver.id, scope)
      ? scope.context.names.modules.get(receiver.id)
      : undefined;
  return moduleName !== undefined
    ? fromModule(moduleName, attr)
    : { tag: 'method', receiver, attr };
}

export function calleeOf(call: CallNode, scope: DefScope): Callee {
  const func = call.func;
  if (func.kind === 'Name') {
    return nameCallee(func.id, scope);
  }
  return func.kind === 'Attribute' ? attributeCallee(func.value, func.attr, scope) : user();
}
