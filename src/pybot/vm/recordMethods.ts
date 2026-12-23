import { lookup } from '../../lib/records';
import type { Span } from '../ast/nodes';
import { errorAt } from './errors';
import { arityError, plain, type Method, type MethodResult } from './methodTypes';
import { fail, type Outcome } from './outcome';
import { boolValue, intValue, typeName, type RecordValue, type Value } from './values';

type RecordMethod = Method<RecordValue>;

const DOCKED_PHASES: readonly string[] = Object.freeze([
  'SPACEPORT_WELCOME',
  'SPACEPORT_MARKET',
  'SPACEPORT_JOB_BOARD',
  'SPACEPORT_BANK',
]);

function phaseOf(record: RecordValue): string {
  const field = record.fields.get('phase');
  return field?.type === 'str' ? field.value : '';
}

function zeroArg(name: string, compute: (record: RecordValue) => Value): RecordMethod {
  return (receiver, args, span) => {
    const wrong = arityError(`${receiver.name}.${name}`, args.length, [0, 0], span);
    return wrong === undefined ? plain(compute(receiver)) : fail(wrong);
  };
}

function phaseCheck(name: string, expected: string): RecordMethod {
  return zeroArg(name, (record) => boolValue(phaseOf(record) === expected));
}

function cargoAmount(
  receiver: RecordValue,
  args: readonly Value[],
  span: Span
): Outcome<MethodResult> {
  const wrong = arityError(`${receiver.name}.cargo_amount`, args.length, [1, 1], span);
  if (wrong !== undefined) {
    return fail(wrong);
  }
  const symbol = args[0];
  if (symbol.type !== 'str') {
    return fail(
      errorAt('TypeError', `ship.cargo_amount() expects str symbol, got ${typeName(symbol)}`, span)
    );
  }
  const cargo = receiver.fields.get('cargo');
  const held = cargo?.type === 'dict' ? cargo.entries.get(symbol.value) : undefined;
  return plain(held?.type === 'int' ? held : intValue(0));
}

const SHIP_METHODS: Readonly<Record<string, RecordMethod>> = Object.freeze({
  in_star_system_hub: phaseCheck('in_star_system_hub', 'STAR_SYSTEM_HUB'),
  in_spaceport_welcome: phaseCheck('in_spaceport_welcome', 'SPACEPORT_WELCOME'),
  in_spaceport_market: phaseCheck('in_spaceport_market', 'SPACEPORT_MARKET'),
  in_market: phaseCheck('in_market', 'SPACEPORT_MARKET'),
  in_spaceport_job_board: phaseCheck('in_spaceport_job_board', 'SPACEPORT_JOB_BOARD'),
  in_job_board: phaseCheck('in_job_board', 'SPACEPORT_JOB_BOARD'),
  in_spaceport_bank: phaseCheck('in_spaceport_bank', 'SPACEPORT_BANK'),
  in_bank: phaseCheck('in_bank', 'SPACEPORT_BANK'),
  is_docked: zeroArg('is_docked', (record) => boolValue(DOCKED_PHASES.includes(phaseOf(record)))),
  in_transit: phaseCheck('in_transit', 'IN_TRANSIT'),
  in_pirate_loss: phaseCheck('in_pirate_loss', 'PIRATE_LOSS'),
  is_orbiting: phaseCheck('is_orbiting', 'ORBITING_BODY'),
  in_minigame: phaseCheck('in_minigame', 'MINIGAME'),
  is_mining: phaseCheck('is_mining', 'LANDED_MINING'),
  has_route: zeroArg('has_route', (record) => {
    const route = record.fields.get('route');
    return boolValue(route?.type === 'list' && route.items.length > 0);
  }),
  has_cargo: zeroArg('has_cargo', (record) => {
    const used = record.fields.get('cargo_used');
    return boolValue(used?.type === 'int' && used.value > 0);
  }),
  cargo_amount: cargoAmount,
});

const RECORD_METHOD_TABLES: Readonly<Record<string, Readonly<Record<string, RecordMethod>>>> =
  Object.freeze({
    ship: SHIP_METHODS,
  });

/** Looks up a read-only convenience method on a host record (such as `ship.in_star_system_hub()`). */
export function recordMethodOf(record: RecordValue, name: string): RecordMethod | undefined {
  const table = lookup(RECORD_METHOD_TABLES, record.name);
  return table === undefined ? undefined : lookup(table, name);
}
