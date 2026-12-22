import type { CallNode, Expression } from '../../ast/nodes';
import { diagnostic, type Diagnostic } from '../diagnostic';
import type { AnalysedDef } from './analysis';
import { calleeOf } from './calls';
import { literalKey, ownExpressions, subexpressions, textOf } from './exprs';
import { statementKept } from './kept';
import type { Site } from './model';
import { isOwned } from './owned';
import { MEMORY } from './rules';

/** Which `memory` keys hold a list or dict that this script changes in place (`any` when a key is computed). */
export interface HotKeys {
  readonly any: boolean;
  readonly keys: readonly string[];
}

/** `memory` methods that copy or expose what is stored, which would keep a second reference to a list in place. */
const BULK_METHODS: readonly string[] = Object.freeze([
  'values',
  'items',
  'copy',
  'update',
  'setdefault',
]);

function isString(value: string | undefined): value is string {
  return value !== undefined;
}

/** The items of `memory` that a program changes in place: a change one level below `memory[key]`. */
export function hotKeys(defs: readonly AnalysedDef[]): HotKeys {
  const literals = defs
    .flatMap((def) => def.sites)
    .filter((item) => item.site.root === MEMORY && item.site.level >= 1)
    .map((item) => literalKey(item.site.key));
  return { any: literals.some((key) => key === undefined), keys: literals.filter(isString) };
}

function isHot(hot: HotKeys, key: Expression | undefined): boolean {
  if (!hot.any && hot.keys.length === 0) {
    return false;
  }
  const literal = literalKey(key);
  return hot.any || literal === undefined || hot.keys.includes(literal);
}

/** `memory[key]` as the player wrote it, or plain `memory` when the key is not known. */
function memoryText(key: Expression | undefined): string {
  return key === undefined ? MEMORY : `${MEMORY}[${textOf(key)}]`;
}

function isBareMemory(node: Expression): boolean {
  return node.kind === 'Name' && node.id === MEMORY;
}

function keptDiagnostics(def: AnalysedDef, hot: HotKeys): readonly Diagnostic[] {
  return def.placed
    .flatMap((item) => statementKept(item.statement, def.facts.scope))
    .filter((use) => use.root === MEMORY)
    .flatMap((use): readonly Diagnostic[] => {
      if (use.bare) {
        return [diagnostic('alias.memory_bare', use.span)];
      }
      return isHot(hot, use.key)
        ? [diagnostic('alias.memory_read', use.span, memoryText(use.key))]
        : [];
    });
}

function isPlainStore(site: Site): boolean {
  return site.root === MEMORY && site.form === 'store' && site.level === 0;
}

/** A value stored under a key that is changed in place must be new, or something else could share the stored list. */
function valueDiagnostics(def: AnalysedDef, hot: HotKeys): readonly Diagnostic[] {
  return def.sites
    .map((item) => item.site)
    .filter((site) => isPlainStore(site) && isHot(hot, site.key))
    .filter((site) => site.stored === undefined || !isOwned(site.stored, def.facts.scope))
    .map((site) => diagnostic('alias.memory_value', site.span, memoryText(site.key)));
}

function bulkCall(call: CallNode, def: AnalysedDef): boolean {
  const callee = calleeOf(call, def.facts.scope);
  if (callee.tag === 'method') {
    return isBareMemory(callee.receiver) && BULK_METHODS.includes(callee.attr);
  }
  return callee.tag === 'builtin' && callee.name === 'dict' && call.args.some(isBareMemory);
}

function methodDiagnostics(def: AnalysedDef, hot: HotKeys): readonly Diagnostic[] {
  if (!hot.any && hot.keys.length === 0) {
    return [];
  }
  return def.placed
    .flatMap((item): readonly Expression[] =>
      ownExpressions(item.statement).flatMap(subexpressions)
    )
    .flatMap((node): readonly CallNode[] =>
      node.kind === 'Call' && bulkCall(node, def) ? [node] : []
    )
    .map((call) => diagnostic('alias.memory_method', call.span, textOf(call)));
}

function isMemoryModule(def: AnalysedDef): boolean {
  return def.facts.scope.context.names.modules.get(MEMORY) === 'pybot.memory';
}

/** The `memory` rules of one def (LANGUAGE.md section 3), given the keys the whole script changes in place. */
export function memoryDiagnostics(def: AnalysedDef, hot: HotKeys): readonly Diagnostic[] {
  if (isMemoryModule(def)) {
    return [];
  }
  return [
    ...keptDiagnostics(def, hot),
    ...valueDiagnostics(def, hot),
    ...methodDiagnostics(def, hot),
  ];
}
