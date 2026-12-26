import type { NounId } from '../types';
import { COLONIES, CONTRACTS, LEDGER, LOANS } from './economy';
import { FLEET, FREIGHTERS, PROBES } from './fleet';
import { BODIES, LANES, PIRATES, PORTS, SYSTEMS } from './map';
import { ELEMENT_TABLE, GOALS, NOTES } from './progress';
import type { NounSource } from './shared';

export type { NounSource } from './shared';

const SOURCES: Readonly<Record<NounId, NounSource>> = {
  systems: SYSTEMS,
  lanes: LANES,
  bodies: BODIES,
  elements: ELEMENT_TABLE,
  ports: PORTS,
  colonies: COLONIES,
  contracts: CONTRACTS,
  probes: PROBES,
  freighters: FREIGHTERS,
  fleet: FLEET,
  pirates: PIRATES,
  notes: NOTES,
  loans: LOANS,
  ledger: LEDGER,
  goals: GOALS,
};

export const sourceOf = (noun: NounId): NounSource => SOURCES[noun];
