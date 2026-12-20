import type { Statement } from '../ast/nodes';
import { parseSource } from '../grammar/parse';
import { PRELUDE_SOURCE } from '../prelude/helpers.generated';
import { queryNames } from '../queries/spec';
import type { Value } from './values';

/**
 * The `pybot` module (API.md sections 2 to 3, LANGUAGE.md section 4): the helper library's defs, parsed from the source
 * it is committed as, and the native queries. Its names are the only globals a helper reads, so the script's own
 * globals cannot reach it (PB-144). A name that starts with `_` is private to the library and is not importable.
 */
const MODULE_NAMES: ReadonlyMap<string, Value> = Object.freeze(buildModule());

/**
 * The library is committed and tested to parse (helpers.test.ts). A copy that did not would leave the module with no
 * helpers, which that test reports, so the module is built from whatever parses.
 */
function buildModule(): ReadonlyMap<string, Value> {
  const outcome = parseSource(PRELUDE_SOURCE);
  const body = outcome.ok ? outcome.module.body : [];
  return new Map([...helperEntries(body), ...queryEntries()]);
}

function helperEntries(body: readonly Statement[]): readonly (readonly [string, Value])[] {
  return body.flatMap((statement): readonly (readonly [string, Value])[] =>
    statement.kind === 'FunctionDef'
      ? [[statement.name, { type: 'function', definition: statement, home: 'pybot' }]]
      : []
  );
}

function queryEntries(): readonly (readonly [string, Value])[] {
  return queryNames().map((name): readonly [string, Value] => [name, { type: 'builtin', name }]);
}

/** The names a helper's body reads as globals: the whole module, private helpers included. */
export function preludeNames(): ReadonlyMap<string, Value> {
  return MODULE_NAMES;
}

function isPublic(name: string): boolean {
  return !name.startsWith('_');
}

/** One member of `pybot`, as `from pybot import name` or `pybot.name` sees it; undefined for a private or missing name. */
export function preludeMember(name: string): Value | undefined {
  return isPublic(name) ? MODULE_NAMES.get(name) : undefined;
}

/** Every public member of `pybot`, the names `from pybot import *` binds. */
export function publicPreludeMembers(): readonly (readonly [string, Value])[] {
  return [...MODULE_NAMES].filter(isPublicEntry);
}

function isPublicEntry([name]: readonly [string, Value]): boolean {
  return isPublic(name);
}
