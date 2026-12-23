import type { FunctionDefNode, Literal, ParamNode, Statement } from '../ast/nodes';
import { parseSource } from '../grammar/parse';
import { FLUENT_SOURCE } from '../prelude/fluent.generated';
import { boolValue, floatValue, intValue, NONE, strValue, type Value } from './values';

const MODULE_PREFIXES: readonly (readonly [string, string])[] = Object.freeze([
  ['pybot.fluent.v1.ship.cargo', '__ship_cargo_'],
  ['pybot.fluent.v1.ship.exchange', '__ship_exchange_'],
  ['pybot.fluent.v1.ship.flight', '__ship_flight_'],
  ['pybot.fluent.v1.probe.log', '__probe_log_'],
  ['pybot.fluent.v1.probe.recon', '__probe_recon_'],
]);

function constantDefault(literal: Literal): Value {
  switch (literal.type) {
    case 'None':
      return NONE;
    case 'bool':
      return boolValue(literal.value);
    case 'int':
      return intValue(Number(literal.value));
    case 'float':
      return floatValue(literal.value);
    case 'str':
      return strValue(literal.value);
  }
}

function defaultsOf(params: readonly ParamNode[]): ReadonlyMap<string, Value> {
  return new Map(
    params.flatMap((param): readonly (readonly [string, Value])[] =>
      param.default?.kind === 'Constant'
        ? [[param.name, constantDefault(param.default.literal)]]
        : []
    )
  );
}

function functionValueOf(definition: FunctionDefNode, publicName: string): Value {
  return {
    type: 'function',
    definition: { ...definition, name: publicName },
    home: 'pybot',
    defaults: defaultsOf(definition.params),
  };
}

function matchPrefix(fnName: string): readonly [string, string] | undefined {
  const matched = MODULE_PREFIXES.find(([, prefix]) => fnName.startsWith(prefix));
  return matched === undefined ? undefined : [matched[0], fnName.slice(matched[1].length)];
}

function buildFluentModules(): ReadonlyMap<string, ReadonlyMap<string, Value>> {
  const outcome = parseSource(FLUENT_SOURCE);
  const body: readonly Statement[] = outcome.ok ? outcome.module.body : [];
  return body.reduce<ReadonlyMap<string, ReadonlyMap<string, Value>>>((modules, stmt) => {
    if (stmt.kind !== 'FunctionDef') {
      return modules;
    }
    const matched = matchPrefix(stmt.name);
    if (matched === undefined) {
      return modules;
    }
    const [moduleName, publicName] = matched;
    const existing = modules.get(moduleName) ?? new Map<string, Value>();
    const nextMod = new Map([...existing, [publicName, functionValueOf(stmt, publicName)]]);
    return new Map([...modules, [moduleName, nextMod]]);
  }, new Map());
}

const FLUENT_MODULES: ReadonlyMap<string, ReadonlyMap<string, Value>> = Object.freeze(
  buildFluentModules()
);

/** Returns a function value from a pure-Python `pybot.fluent.v1.*` submodule, or undefined if missing. */
export function fluentMember(moduleName: string, attr: string): Value | undefined {
  return FLUENT_MODULES.get(moduleName)?.get(attr);
}
