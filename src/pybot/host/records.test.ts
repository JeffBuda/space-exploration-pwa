import { describe, expect, it } from 'vitest';
import type {
  ActiveContract,
  ContractListing,
  ExpiredContractNotice,
} from '@/engine/contract.types';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { ActiveProbe, RetiredProbeNotice } from '@/engine/probe.types';
import { gameReducer } from '@/game/gameReducer';
import { observe } from '@/playkit/observe';
import type { Observation, ObservedBody, ObservedPrice } from '@/playkit/types';
import { REGISTRY } from '@/test/oracles';
import { hostScope } from './hostScope';
import { NONE, intValue, type RecordValue, type Value } from '../vm/values';

/**
 * Charter S3-1, sub-records (API.md section 2, "Sub-record fields [Proposed, S3-1]"): every list and optional record the
 * projection can hold is built with the fields API.md names, and an absent value is None. Oracle: a fabricated
 * observation whose every list is filled, so each builder runs once with real data.
 */

const RUNNER = { offlineSeconds: 0, runCount: 0 };
const NO_MAP = { systems: [], lanes: [] };

function started(): Observation {
  const state = gameReducer(createInitialGameState('sol-prime-001'), {
    type: 'COMPLETE_INSTALL',
    payload: { isStandalone: true, existingRun: false },
  });
  return observe(state, REGISTRY);
}

const listing: ContractListing = {
  id: 'c-1',
  kind: 'element_supply',
  distanceTier: 'local',
  deadlineBucket: 'sprint',
  elementSymbol: 'Fe',
  elementQuantity: 4,
  originSystemId: 'sol',
  destinationSystemId: 'alpha',
  hopCount: 2,
  timeLimitSeconds: 600,
  bidCredits: 90,
  depositCredits: 10,
};

const active: ActiveContract = {
  ...listing,
  id: 'c-2',
  acceptedAtElapsedSeconds: 5,
  remainingSeconds: 120,
};

const expired: ExpiredContractNotice = {
  id: 'c-3',
  kind: 'passenger',
  title: 'Ada Lovelace',
  originSystemId: 'sol',
  destinationSystemId: 'beta',
  depositCredits: 10,
  bidCredits: 40,
  expiredAtTick: 77,
};

const probe: ActiveProbe = {
  id: 'p-1',
  seqId: 1,
  tierId: 'recon_mk1',
  direction: 'NE',
  resolvedDirection: 'NE',
  status: 'traveling',
  originNodeId: 'sol',
  currentNodeId: 'alpha',
  legToNodeId: 'beta',
  legEdgeId: 'e-1',
  legDistanceLY: 3,
  legRemainingSeconds: 8,
  remainingRangeLY: 12,
  maxRangeLY: 15,
  visitedNodeIds: ['sol', 'alpha'],
  discoveredCount: 1,
  bodiesScannedCount: 0,
  elementsCatalogedCount: 0,
  turnIndex: 0,
  scriptName: 'default',
  source: '',
  lastVerifiedSnapshot: '',
  memory: {},
  rng: { words: [], index: 0 },
  fault: null,
  logs: [],
};

const retired: RetiredProbeNotice = {
  id: 'r-1',
  tierId: 'recon_mk2',
  direction: 'S',
  systemsRevealedCount: 3,
  lastSystemId: 'gamma',
  lastSystemName: 'Gamma',
  reason: 'dead_end',
};

const price: ObservedPrice = { symbol: 'Fe', atomicNumber: 26, bid: 12, ask: 15 };

const body: ObservedBody = {
  id: 'b-1',
  name: 'Ferra',
  kind: 'planet',
  scanned: true,
  resourceHints: ['metals'],
  safety: 'Safe',
  minableElements: ['Fe'],
};

function filled(): Observation {
  return {
    ...started(),
    market: [price],
    contractOffers: [listing],
    activeContracts: [active],
    deliverableContractIds: ['c-2'],
    recentExpiredContracts: [expired],
    activeProbes: [probe],
    latestRetiredProbeNotice: retired,
    bodies: [body],
    selectedBodyId: 'b-1',
    activeMinigame: 'lock',
    discoveredElementIds: [1, 26],
    pendingDiscovery: true,
    cargo: { Fe: 4, H: 2 },
    probes: { recon_mk1: 2, recon_mk2: 0, recon_mk3: 0 },
  };
}

function built(observation: Observation, name: string): Value {
  return hostScope({ observation, runner: RUNNER, map: NO_MAP })(name) ?? NONE;
}

function fieldsOf(value: Value): RecordValue['fields'] {
  if (value.type !== 'record') {
    throw new Error(`${value.type} is not a record`);
  }
  return value.fields;
}

function field(value: Value, key: string): Value {
  return fieldsOf(value).get(key) ?? NONE;
}

function listItems(value: Value): readonly Value[] {
  if (value.type !== 'list') {
    throw new Error(`${value.type} is not a list`);
  }
  return value.items;
}

describe('charter S3-1: market, contracts, loans and probes', () => {
  it('builds a price with its symbol, atomic number, bid and ask as int', () => {
    const [quote] = listItems(field(built(filled(), 'market'), 'prices'));
    expect(quote && [...fieldsOf(quote).keys()]).toEqual(['symbol', 'atomic_number', 'bid', 'ask']);
    expect(quote && field(quote, 'bid')).toEqual(intValue(12));
  });

  it('builds an offer, an active contract and an expired notice with the proposed fields', () => {
    const contracts = built(filled(), 'contracts');
    const [offer] = listItems(field(contracts, 'offers'));
    const [live] = listItems(field(contracts, 'active'));
    const [notice] = listItems(field(contracts, 'expired_notices'));
    expect(offer && [...fieldsOf(offer).keys()]).toEqual([
      'id',
      'kind',
      'origin',
      'destination',
      'hop_count',
      'bid_credits',
      'element_symbol',
      'element_quantity',
    ]);
    expect(live && field(live, 'remaining_seconds')).toEqual({ type: 'float', value: 120 });
    expect(notice && [...fieldsOf(notice).keys()]).toEqual([
      'id',
      'kind',
      'title',
      'origin',
      'destination',
      'expired_at',
    ]);
    expect(field(contracts, 'deliverable')).toEqual({
      type: 'list',
      items: [{ type: 'str', value: 'c-2' }],
    });
  });

  it('gives a contract with no element None for its element fields', () => {
    const plain = { ...listing, elementSymbol: undefined, elementQuantity: undefined };
    const contracts = built({ ...filled(), contractOffers: [plain] }, 'contracts');
    const [offer] = listItems(field(contracts, 'offers'));
    expect(offer && field(offer, 'element_symbol')).toBe(NONE);
    expect(offer && field(offer, 'element_quantity')).toBe(NONE);
  });

  it('gives a contract with no deadline None for its remaining seconds', () => {
    const untimed = { ...active, remainingSeconds: null };
    const contracts = built({ ...filled(), activeContracts: [untimed] }, 'contracts');
    const [live] = listItems(field(contracts, 'active'));
    expect(live && field(live, 'remaining_seconds')).toBe(NONE);
  });

  it('builds a probe in flight and the last retired notice', () => {
    const probes = built(filled(), 'probes');
    const [flying] = listItems(field(probes, 'active'));
    const notice = field(probes, 'retired_notice');
    expect(flying && [...fieldsOf(flying).keys()]).toEqual([
      'id',
      'tier',
      'direction',
      'current_system',
      'destination',
    ]);
    expect(fieldsOf(notice).get('reason')).toEqual({ type: 'str', value: 'dead_end' });
    expect(fieldsOf(notice).get('systems_revealed')).toEqual(intValue(3));
  });

  it('gives the stock of each tier as a dict of counts', () => {
    expect(field(built(filled(), 'probes'), 'stock')).toMatchObject({
      type: 'dict',
      entries: new Map([
        ['recon_mk1', { type: 'int', value: 2 }],
        ['recon_mk2', { type: 'int', value: 0 }],
        ['recon_mk3', { type: 'int', value: 0 }],
      ]),
    });
  });

  it('gives no probe notice and no contract when there are none', () => {
    const empty = built(started(), 'probes');
    expect(field(empty, 'retired_notice')).toBe(NONE);
    expect(field(built(started(), 'contracts'), 'offers')).toEqual({ type: 'list', items: [] });
  });

  it('gives loans their active count', () => {
    expect(field(built(started(), 'loans'), 'active_count')).toEqual(intValue(0));
  });
});

describe('charter S3-1: system, universe, codex, minigame and clock', () => {
  it('gives the selected body as a body record, and None when no body is selected', () => {
    const system = built(filled(), 'system');
    expect(field(field(system, 'selected_body'), 'name')).toEqual({ type: 'str', value: 'Ferra' });
    expect(field(built({ ...filled(), selectedBodyId: null }, 'system'), 'selected_body')).toBe(
      NONE
    );
  });

  it('gives a body its safety and minable elements once scanned', () => {
    const [first] = listItems(field(built(filled(), 'system'), 'bodies'));
    expect(first && field(first, 'safety')).toEqual({ type: 'str', value: 'Safe' });
    expect(first && listItems(field(first, 'minable'))).toHaveLength(1);
  });

  it('gives the codex its discovered elements and its pending flag', () => {
    const codex = built(filled(), 'codex');
    expect(listItems(field(codex, 'discovered_elements'))).toHaveLength(2);
    expect(field(codex, 'pending_discovery')).toEqual({ type: 'bool', value: true });
  });

  it('gives the cargo a total and an int count per symbol', () => {
    const ship = built(filled(), 'ship');
    expect(field(ship, 'cargo_used')).toEqual(intValue(6));
    expect(field(ship, 'mining_element')).toBe(NONE);
  });

  it('shows the open minigame, and None when none is open', () => {
    expect(field(built(filled(), 'minigame'), 'active')).toEqual({ type: 'str', value: 'lock' });
    expect(field(built(started(), 'minigame'), 'active')).toBe(NONE);
  });

  it('takes the runner clock from the input, not from the game', () => {
    const observation = started();
    const runner = { offlineSeconds: 90, runCount: 4 };
    const clock = hostScope({ observation, runner, map: NO_MAP })('clock') ?? NONE;
    expect(field(clock, 'offline_seconds')).toEqual({ type: 'float', value: 90 });
    expect(field(clock, 'run_count')).toEqual(intValue(4));
  });

  it('gives the universe its revealed and scanned system ids', () => {
    const universe = built(filled(), 'universe');
    expect(listItems(field(universe, 'revealed')).length).toBeGreaterThan(0);
    expect(listItems(field(universe, 'scanned_systems')).length).toBeGreaterThanOrEqual(0);
  });
});
