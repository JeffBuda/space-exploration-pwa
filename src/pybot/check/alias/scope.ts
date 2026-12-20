import { lookup } from '../../../lib/records';
import type { FunctionDefNode, ModuleNode, Statement } from '../../ast/nodes';
import { bodyContext, moduleContext, type ModuleNames } from '../context';
import { functionScope } from '../scope';
import { defBindings } from './bindings';
import { exprKind, joinKinds } from './kinds';
import type { Binding, DefScope, Kind, KindEnv } from './model';

/** What every def of one script shares. */
export interface ModuleFacts {
  readonly names: ModuleNames;
  readonly imported: Readonly<Record<string, string>>;
  readonly kinds: KindEnv;
}

function importedNames(statement: Statement): readonly (readonly [string, string])[] {
  if (statement.kind !== 'ImportFrom' || statement.module === null || statement.level > 0) {
    return [];
  }
  const module = statement.module;
  return statement.names
    .filter((alias) => alias.name !== '*')
    .map((alias): readonly [string, string] => [alias.asname ?? alias.name, module]);
}

function constantEntries(
  body: readonly Statement[],
  scope: DefScope
): readonly (readonly [string, Kind])[] {
  return body.flatMap((statement): readonly (readonly [string, Kind])[] => {
    if (statement.kind !== 'Assign') {
      return [];
    }
    const kind = exprKind(statement.value, scope);
    return statement.targets.flatMap((target): readonly (readonly [string, Kind])[] =>
      target.kind === 'Name' ? [[target.id, kind]] : []
    );
  });
}

function constantKinds(body: readonly Statement[]): KindEnv {
  const scope: DefScope = { context: moduleContext(body), imported: {}, kinds: {} };
  return constantEntries(body, scope).reduce<KindEnv>(
    (env, [name, kind]): KindEnv => ({
      ...env,
      [name]: joinKinds(lookup(env, name) ?? 'bottom', kind),
    }),
    {}
  );
}

export function moduleFacts(module: ModuleNode): ModuleFacts {
  return {
    names: moduleContext(module.body).names,
    imported: Object.fromEntries(module.body.flatMap(importedNames)),
    kinds: constantKinds(module.body),
  };
}

function bindingKind(item: Binding, scope: DefScope): Kind {
  if (item.fixedKind !== undefined) {
    return item.fixedKind;
  }
  return item.value === undefined ? 'other' : exprKind(item.value, scope);
}

function step(groups: ReadonlyMap<string, readonly Binding[]>, scope: DefScope): KindEnv {
  return Object.fromEntries(
    [...groups.keys()].map((name): readonly [string, Kind] => [
      name,
      (groups.get(name) ?? []).reduce<Kind>(
        (kind, item) => joinKinds(kind, bindingKind(item, scope)),
        'bottom'
      ),
    ])
  );
}

function sameKinds(first: KindEnv, second: KindEnv, names: readonly string[]): boolean {
  return names.every((name) => lookup(first, name) === lookup(second, name));
}

/**
 * Starts every local at `bottom` and re-reads its bindings until no kind changes, so `i = 0` then `i = i + 1` settles
 * on `numeric`. Kinds only move up, so it ends; a name still at `bottom` was bound only to itself, and is `other`.
 */
function settle(
  groups: ReadonlyMap<string, readonly Binding[]>,
  scope: DefScope,
  fuel: number
): KindEnv {
  const next = step(groups, scope);
  if (sameKinds(next, scope.kinds, [...groups.keys()])) {
    return next;
  }
  return fuel <= 0
    ? Object.fromEntries([...groups.keys()].map((name): readonly [string, Kind] => [name, 'other']))
    : settle(groups, { ...scope, kinds: { ...scope.kinds, ...next } }, fuel - 1);
}

function groupByName(bindings: readonly Binding[]): ReadonlyMap<string, readonly Binding[]> {
  const names = [...new Set(bindings.map((item) => item.name))];
  return new Map(
    names.map((name): readonly [string, readonly Binding[]] => [
      name,
      bindings.filter((item) => item.name === name),
    ])
  );
}

function resolved(kinds: KindEnv): KindEnv {
  return Object.fromEntries(
    Object.keys(kinds).map((name): readonly [string, Kind] => {
      const kind = lookup(kinds, name);
      return [name, kind === undefined || kind === 'bottom' ? 'other' : kind];
    })
  );
}

export interface DefFacts {
  readonly scope: DefScope;
  readonly bindings: readonly Binding[];
  readonly params: readonly string[];
}

/** The names of one def, with the kind of value each can hold. */
export function defFacts(definition: FunctionDefNode, facts: ModuleFacts): DefFacts {
  const bindings = defBindings(definition);
  const locals = functionScope(definition).locals;
  const start: KindEnv = {
    ...facts.kinds,
    ...Object.fromEntries(locals.map((name): readonly [string, Kind] => [name, 'bottom'])),
  };
  const base: DefScope = {
    context: bodyContext(facts.names, new Set(locals)),
    imported: facts.imported,
    kinds: start,
  };
  const kinds = settle(groupByName(bindings), base, bindings.length * 3 + 3);
  return {
    scope: { ...base, kinds: resolved({ ...start, ...kinds }) },
    bindings,
    params: definition.params.map((param) => param.name),
  };
}
