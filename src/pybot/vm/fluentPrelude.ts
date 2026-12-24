import type { FunctionDefNode, Literal, ParamNode, Statement } from '../ast/nodes';
import { parseSource } from '../grammar/parse';
import { FLUENT_SOURCE } from '../prelude/fluent.generated';
import { boolValue, floatValue, intValue, NONE, strValue, type Value } from './values';

const MODULE_PREFIXES: readonly (readonly [string, string])[] = Object.freeze([
  ['pybot.v1.cargo', '__ship_cargo_'],
  ['pybot.v1.exchange', '__ship_exchange_'],
  ['pybot.v1.flight', '__ship_flight_'],
  ['pybot.v1.probe.recon', '__probe_recon_'],
  ['pybot.v1.freighter.route', '__freighter_route_'],
  ['pybot.v1.freighter.trade', '__freighter_trade_'],
]);

/** A prelude function written once that several modules publish under one public name. */
interface SharedFunction {
  readonly fn: string;
  readonly publicName: string;
  readonly modules: readonly string[];
}

const LOG_MODULES: readonly string[] = Object.freeze([
  'pybot.v1.probe.log',
  'pybot.v1.freighter.log',
]);

const SHARED_FUNCTIONS: readonly SharedFunction[] = Object.freeze([
  {
    fn: '__entity_first_action',
    publicName: 'first_action',
    modules: ['pybot.v1.flight', 'pybot.v1.probe.recon', 'pybot.v1.freighter.route'],
  },
  { fn: '__entity_log_info', publicName: 'info', modules: LOG_MODULES },
  { fn: '__entity_log_warn', publicName: 'warn', modules: LOG_MODULES },
  { fn: '__entity_log_error', publicName: 'error', modules: LOG_MODULES },
]);

interface Placement {
  readonly module: string;
  readonly publicName: string;
}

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

function placementsOf(fnName: string): readonly Placement[] {
  const shared = SHARED_FUNCTIONS.find((entry) => entry.fn === fnName);
  if (shared !== undefined) {
    return shared.modules.map((module): Placement => ({ module, publicName: shared.publicName }));
  }
  const matched = MODULE_PREFIXES.find(([, prefix]) => fnName.startsWith(prefix));
  return matched === undefined
    ? []
    : [{ module: matched[0], publicName: fnName.slice(matched[1].length) }];
}

type FluentModules = ReadonlyMap<string, ReadonlyMap<string, Value>>;

function withPlacement(
  modules: FluentModules,
  stmt: FunctionDefNode,
  placed: Placement
): FluentModules {
  const existing = modules.get(placed.module) ?? new Map<string, Value>();
  const nextMod = new Map([
    ...existing,
    [placed.publicName, functionValueOf(stmt, placed.publicName)],
  ]);
  return new Map([...modules, [placed.module, nextMod]]);
}

function buildFluentModules(): FluentModules {
  const outcome = parseSource(FLUENT_SOURCE);
  const body: readonly Statement[] = outcome.ok ? outcome.module.body : [];
  return body.reduce<FluentModules>(
    (modules, stmt) =>
      stmt.kind === 'FunctionDef'
        ? placementsOf(stmt.name).reduce((acc, placed) => withPlacement(acc, stmt, placed), modules)
        : modules,
    new Map()
  );
}

const FLUENT_MODULES: FluentModules = Object.freeze(buildFluentModules());

/** Returns a function value from a pure-Python `pybot.fluent.v1.*` submodule, or undefined if missing. */
export function fluentMember(moduleName: string, attr: string): Value | undefined {
  return FLUENT_MODULES.get(moduleName)?.get(attr);
}
