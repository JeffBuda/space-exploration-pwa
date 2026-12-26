/** Money and work: colonies, the contract catalog, loans and the ledger. */
import { earnedProfitSharePct } from '@/engine/colony';
import type { ColonyEstablishment, MiningColony } from '@/engine/colony.types';
import { contractTitle, generatePortContractCatalog } from '@/engine/contractEngine';
import { findBodyById } from '@/engine/gameStateMachine.debugMove';
import type { ContractListing, GameState } from '@/engine/gameStateMachine.types';
import type { RouteEdge } from '@/engine/mapTypes';
import { getKnownUniverseSubgraph } from '@/engine/starMapDiscovery';
import { formatDuration } from '../../game';
import type { DebugRow } from '../types';
import { yn, type NounSource } from './shared';

function colonyRow(state: GameState, bodyId: string, fields: DebugRow['fields']): DebugRow {
  const body = findBodyById(state, bodyId);
  const systemId = body?.systemId ?? 'unknown';
  return {
    id: bodyId,
    name: body?.name ?? bodyId,
    place: bodyId,
    systems: [systemId],
    fields: { system: systemId, ...fields },
  };
}

const activeColonyRow = (state: GameState, colony: MiningColony): DebugRow =>
  colonyRow(state, colony.bodyId, {
    state: 'active',
    share: colony.profitSharePct,
    profit: colony.totalProfitCr,
    age: formatDuration(state.elapsedSeconds - colony.establishedAtElapsedSeconds),
  });

const buildingColonyRow = (state: GameState, build: ColonyEstablishment): DebugRow =>
  colonyRow(state, build.bodyId, {
    state: 'building',
    share: earnedProfitSharePct(build.progressSeconds),
    profit: 0,
    age: formatDuration(state.elapsedSeconds - build.establishedAtElapsedSeconds),
  });

function reachableFrom(edges: readonly RouteEdge[], start: string): ReadonlySet<string> {
  const next = new Map<string, string[]>();
  for (const edge of edges) {
    next.set(edge.sourceId, [...(next.get(edge.sourceId) ?? []), edge.targetId]);
    next.set(edge.targetId, [...(next.get(edge.targetId) ?? []), edge.sourceId]);
  }
  const seen = new Set([start]);
  const queue = [start];
  for (const current of queue) {
    for (const neighbor of next.get(current) ?? []) {
      if (seen.has(neighbor)) continue;
      seen.add(neighbor);
      queue.push(neighbor);
    }
  }
  return seen;
}

interface ContractContext {
  readonly revealed: ReadonlySet<string>;
  readonly active: ReadonlyMap<string, number | null>;
  readonly reach: ReadonlySet<string>;
}

function contractRow(listing: ContractListing, context: ContractContext): DebugRow {
  const accepted = context.active.has(listing.id);
  const seen =
    context.revealed.has(listing.destinationSystemId) &&
    context.reach.has(listing.destinationSystemId) &&
    !accepted;
  return {
    id: listing.id,
    name: contractTitle(listing),
    place: listing.originSystemId,
    destPlace: listing.destinationSystemId,
    systems: [listing.originSystemId, listing.destinationSystemId],
    elements: listing.elementSymbol === undefined ? [] : [listing.elementSymbol],
    fields: {
      kind: listing.kind === 'passenger' ? 'passenger' : 'supply',
      from: listing.originSystemId,
      to: listing.destinationSystemId,
      hops: listing.hopCount,
      pay: listing.bidCredits,
      deposit: listing.depositCredits,
      due: listing.timeLimitSeconds === null ? 'none' : formatDuration(listing.timeLimitSeconds),
      tier: listing.distanceTier,
      status: accepted ? 'active' : 'listed',
      visible: yn(seen),
    },
  };
}

function contractRows(state: GameState): readonly DebugRow[] {
  const { knownEdges } = getKnownUniverseSubgraph(
    state.universeNodes,
    state.universeEdges,
    state.revealedNodeIds,
    state.scannedSystemIds,
    state.probeChartedEdgeIds
  );
  const revealed = new Set(state.revealedNodeIds);
  const active = new Map(state.activeContracts.map((held) => [held.id, held.remainingSeconds]));
  return Object.values(state.universeNodes)
    .filter((node) => node.hasSpaceport)
    .flatMap((node) => {
      const reach = reachableFrom(knownEdges, node.id);
      return generatePortContractCatalog(state, node.id).map((listing) =>
        contractRow(listing, { revealed, active, reach })
      );
    });
}

export const COLONIES: NounSource = {
  id: 'colonies',
  singular: 'colony',
  plural: 'colonies',
  columns: ['system', 'state', 'share', 'profit'],
  rows: (state) => [
    ...state.colonies.map((colony) => activeColonyRow(state, colony)),
    ...state.colonyEstablishments.map((build) => buildingColonyRow(state, build)),
  ],
};

export const CONTRACTS: NounSource = {
  id: 'contracts',
  singular: 'contract',
  plural: 'contracts',
  columns: ['kind', 'from', 'to', 'hops', 'pay', 'deposit', 'due', 'status', 'visible'],
  rows: contractRows,
};

export const LOANS: NounSource = {
  id: 'loans',
  singular: 'loan',
  plural: 'loans',
  columns: ['system', 'principal', 'owed', 'left', 'billed'],
  rows: (state) =>
    state.activeLoans.map((loan) => ({
      id: loan.id,
      name: loan.id,
      place: loan.systemId,
      systems: [loan.systemId],
      fields: {
        system: loan.systemId,
        principal: loan.principalCredits,
        owed: loan.totalOwedCredits,
        left: loan.remainingPrincipalCredits,
        billed: `${String(loan.hoursBilled)}/${String(loan.termHours)}h`,
        rate: loan.interestRate,
      },
    })),
};

export const LEDGER: NounSource = {
  id: 'ledger',
  singular: 'ledger entry',
  plural: 'ledger entries',
  columns: ['at', 'kind', 'delta', 'balance'],
  rows: (state) =>
    state.financialLedger.map((entry) => ({
      id: entry.id,
      name: entry.description,
      place: entry.systemId,
      systems: [entry.systemId],
      fields: {
        at: formatDuration(entry.timestampElapsedSeconds),
        kind: entry.kind,
        delta: entry.deltaCredits,
        balance: entry.balanceAfter,
        system: entry.systemId,
      },
    })),
};
