import type { Observation } from '@/playkit/types';
import { lookup } from '../../lib/records';
import type { Host, HostScope } from '../vm/state';
import { listValue, strValue, type Value } from '../vm/values';
import { codexRecord, universeRecord } from './worldRecords';
import { clockRecord, minigameRecord, type RunnerClock } from './clockRecords';
import {
  contractsRecord,
  financesRecord,
  loansRecord,
  marketRecord,
  probesRecord,
} from './economyRecords';
import { shipRecord } from './shipRecords';
import { systemRecord } from './systemRecords';
import { legalVerbNames } from './intents';
import { planCommand, type PlanContext } from './planCommand';
import { answerQuery, type QueryWorld } from '../queries/answers';
import type { KnownMap } from '../queries/knownMap';

/**
 * What a run is given (SPEC.md section 2): the observation from `observe()`, the runner's own clock, and the map the ship
 * knows. The map is the fog-of-war subgraph with its travel costs, already filtered by the caller, so no hidden lane
 * reaches the host (S3-3).
 */
export interface HostInput {
  readonly observation: Observation;
  readonly runner: RunnerClock;
  readonly map: KnownMap;
}

/** The two rules planning needs from the composition root (PlanContext), beyond the observation the host reads. */
export type PlanRules = Pick<PlanContext, 'changesGame' | 'callable'>;

type Builder = (input: HostInput) => Value;

const observed =
  (build: (observation: Observation) => Value): Builder =>
  ({ observation }) =>
    build(observation);

/** The host globals (API.md section 2). `memory` belongs to the VM. */
const BUILDERS: Readonly<Record<string, Builder>> = Object.freeze({
  ship: observed(shipRecord),
  system: observed(systemRecord),
  universe: observed(universeRecord),
  market: observed(marketRecord),
  contracts: observed(contractsRecord),
  loans: observed(loansRecord),
  probes: observed(probesRecord),
  codex: observed(codexRecord),
  finances: observed(financesRecord),
  minigame: observed(minigameRecord),
  clock: ({ observation, runner }) => clockRecord(observation, runner),
  legal: observed((observation) => listValue(legalVerbNames(observation).map(strValue))),
});

/**
 * The host's globals for one observation. Each is built when the VM first reads it, so this function does no work
 * for a name a script never uses (SPEC.md section 9).
 */
export function hostScope(input: HostInput): HostScope {
  return (name) => lookup(BUILDERS, name)?.(input);
}

/** The queries' view of one observation: the map, the system the ship is in, its hold and the port's quotes. */
function queryWorldOf({ observation, map }: HostInput): QueryWorld {
  return {
    map,
    here: observation.currentLocationId,
    cargo: observation.cargo,
    quotes: observation.market,
  };
}

/**
 * Everything a run is given by the host: its globals and its native queries (S3-3). Given the planning rules, it also
 * answers `is_legal_action` with the planner the runner uses on the returned command, so the answer matches the outcome.
 */
export function hostOf(input: HostInput, rules?: PlanRules): Host {
  const world = queryWorldOf(input);
  return {
    global: hostScope(input),
    query: (name, args) => answerQuery(world, name, args),
    accepts:
      rules === undefined
        ? undefined
        : (verb, args) =>
            planCommand({ verb, args }, { ...rules, observation: input.observation }).ok,
  };
}
