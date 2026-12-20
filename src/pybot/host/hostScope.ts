import type { Observation } from '@/playkit/types';
import { lookup } from '../../lib/records';
import type { HostScope } from '../vm/state';
import { listValue, strValue, type Value } from '../vm/values';
import { codexRecord, universeRecord } from './worldRecords';
import { clockRecord, minigameRecord, type RunnerClock } from './clockRecords';
import { contractsRecord, loansRecord, marketRecord, probesRecord } from './economyRecords';
import { shipRecord } from './shipRecords';
import { systemRecord } from './systemRecords';
import { legalVerbNames } from './intents';

/** What a run is given: the observation from `observe()` and the runner's own clock (SPEC.md section 2). */
export interface HostInput {
  readonly observation: Observation;
  readonly runner: RunnerClock;
}

type Builder = (input: HostInput) => Value;

const observed =
  (build: (observation: Observation) => Value): Builder =>
  ({ observation }) =>
    build(observation);

/**
 * The host globals (API.md section 2). A name not listed here is not a host global: `finances` is not built yet, so a
 * script that reads it gets a NameError, and `memory` belongs to the VM.
 */
const BUILDERS: Readonly<Record<string, Builder>> = Object.freeze({
  ship: observed(shipRecord),
  system: observed(systemRecord),
  universe: observed(universeRecord),
  market: observed(marketRecord),
  contracts: observed(contractsRecord),
  loans: observed(loansRecord),
  probes: observed(probesRecord),
  codex: observed(codexRecord),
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
