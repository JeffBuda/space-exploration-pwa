/**
 * Read-only inspection of a revealed system and its bodies: the planets, the space base, the job
 * board and the market. A revealed system's bodies are known. Minerals, spectral hints, the
 * market and the jobs are known only after a visit, and show as unknown until then. Pure.
 */
import type {
  CelestialBody,
  ContractDeadlineBucket,
  GameState,
} from '@/engine/gameStateMachine.types';
import { contractTitle, getAvailableContractsForPort } from '@/engine/contractEngine';
import { getPortMarket } from '@/lib/market';
import { lookup } from '@/lib/records';
import { plural, readOnlyPlan, systemNameOf } from './copilotPlanSupport';
import { isVisitedSystem, reachableSystemIds } from './copilotTargetScope';
import type { CopilotCardRow, CopilotPlan, InspectCommand } from './copilotTypes';

/** How many jobs a card lists before it reports the rest. */
const MAX_JOB_ROWS = 5;

const UNKNOWN_UNTIL_VISIT = 'Unknown until you visit';

const DEADLINE_LABELS: Record<ContractDeadlineBucket, string> = {
  sprint: 'Sprint',
  session: 'Session',
  multi_day: 'Multi-day',
  untimed: 'No deadline',
};

function listOr(names: readonly string[], empty: string): string {
  return names.length > 0 ? names.join(', ') : empty;
}

function uniqueSorted(values: readonly string[]): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

function bodiesOf(state: GameState, systemId: string): readonly CelestialBody[] {
  return state.universeBodies[systemId] ?? [];
}

/**
 * The summary rows of one system, shared by the telemetry card and `planInspectCommand`. The body
 * count is always known; minerals, hints and jobs wait for a visit.
 */
export function systemOverviewRows(state: GameState, systemId: string): CopilotCardRow[] {
  const node = lookup(state.universeNodes, systemId);
  const visited = isVisitedSystem(state, systemId);
  const bodies = bodiesOf(state, systemId);
  const scanned = bodies.filter((body) => state.scannedBodyIds.includes(body.id));
  const rows: CopilotCardRow[] = [
    { label: 'Safety', value: node?.safety ?? 'Unknown' },
    { label: 'Spaceport', value: node?.hasSpaceport ? 'Yes' : 'No' },
    { label: 'Frontier', value: node?.isFrontier ? 'Yes (unscanned)' : 'No' },
    { label: 'Stars', value: '1' },
    { label: 'Bodies', value: String(bodies.length) },
    {
      label: 'Minerals (scanned)',
      value: visited
        ? listOr(uniqueSorted(scanned.flatMap((body) => body.minableElements)), 'None scanned yet')
        : UNKNOWN_UNTIL_VISIT,
    },
    {
      label: 'Spectral hints',
      value: visited ? listOr(node?.resourceHints ?? [], 'None detected') : UNKNOWN_UNTIL_VISIT,
    },
  ];
  if (node?.hasSpaceport) {
    rows.push({
      label: 'Jobs posted',
      value: visited
        ? String(getAvailableContractsForPort(state, systemId).length)
        : UNKNOWN_UNTIL_VISIT,
    });
  }
  return rows;
}

function planPlanets(state: GameState, systemId: string): CopilotPlan {
  const name = systemNameOf(state, systemId);
  const intent = `List the bodies at ${name}`;
  const bodies = bodiesOf(state, systemId);
  const planets = bodies.filter((body) => body.kind === 'planet').map((body) => body.name);
  const moons = bodies.filter((body) => body.kind === 'moon').map((body) => body.name);
  return readOnlyPlan(intent, {
    text: `${name} has ${bodies.length} ${bodies.length === 1 ? 'body' : 'bodies'}. Ask about one by name for details.`,
    card: {
      title: name,
      rows: [
        { label: 'Planets', value: listOr(planets, 'None') },
        { label: 'Moons', value: listOr(moons, 'None') },
      ],
    },
  });
}

function portRows(state: GameState, systemId: string): CopilotCardRow[] {
  if (!isVisitedSystem(state, systemId)) {
    return [
      { label: 'Market', value: UNKNOWN_UNTIL_VISIT },
      { label: 'Jobs posted', value: UNKNOWN_UNTIL_VISIT },
    ];
  }
  const quoted = Object.keys(getPortMarket(systemId).prices).length;
  const jobs = getAvailableContractsForPort(state, systemId).length;
  return [
    { label: 'Market', value: `${quoted} elements quoted` },
    { label: 'Jobs posted', value: String(jobs) },
  ];
}

function planBase(state: GameState, systemId: string): CopilotPlan {
  const name = systemNameOf(state, systemId);
  const intent = `Check for a space base at ${name}`;
  if (!lookup(state.universeNodes, systemId)?.hasSpaceport) {
    return readOnlyPlan(intent, { text: `No space base at ${name}.` });
  }
  return readOnlyPlan(intent, {
    text: `${name} has a space base: a spaceport with a market and a job board.`,
    card: {
      title: name,
      rows: [{ label: 'Spaceport', value: 'Yes' }, ...portRows(state, systemId)],
    },
  });
}

function jobRows(state: GameState, systemId: string): CopilotCardRow[] {
  const jobs = getAvailableContractsForPort(state, systemId);
  const shown = jobs.slice(0, MAX_JOB_ROWS).map((job) => ({
    label: contractTitle(job),
    value: `to ${systemNameOf(state, job.destinationSystemId)} · ${plural(job.hopCount, 'hop')} · ${job.bidCredits} CR · ${DEADLINE_LABELS[job.deadlineBucket]}`,
  }));
  const more = jobs.length - shown.length;
  return more > 0 ? [...shown, { label: 'More', value: `${more} more on the job board` }] : shown;
}

function planContracts(state: GameState, systemId: string): CopilotPlan {
  const name = systemNameOf(state, systemId);
  const intent = `List jobs at ${name}`;
  if (!lookup(state.universeNodes, systemId)?.hasSpaceport) {
    return readOnlyPlan(intent, { text: `No space base at ${name}, so no jobs are posted there.` });
  }
  if (!isVisitedSystem(state, systemId)) {
    return readOnlyPlan(intent, {
      text: `The jobs at ${name} are unknown until you visit ${name}.`,
    });
  }
  const count = getAvailableContractsForPort(state, systemId).length;
  if (count === 0) {
    return readOnlyPlan(intent, { text: `No jobs you can see are posted at ${name} right now.` });
  }
  return readOnlyPlan(intent, {
    text: `${plural(count, 'job')} posted at ${name}. Open the job board at the spaceport to accept one.`,
    card: { title: `Jobs at ${name}`, rows: jobRows(state, systemId) },
  });
}

function planMarket(state: GameState, systemId: string): CopilotPlan {
  const name = systemNameOf(state, systemId);
  const intent = `List elements for sale at ${name}`;
  if (!lookup(state.universeNodes, systemId)?.hasSpaceport) {
    return readOnlyPlan(intent, {
      text: `No space base at ${name}, so nothing is for sale there.`,
    });
  }
  if (!isVisitedSystem(state, systemId)) {
    return readOnlyPlan(intent, {
      text: `The market at ${name} is unknown until you visit ${name}.`,
    });
  }
  const quotes = Object.values(getPortMarket(systemId).prices);
  const discovered = state.discoveredElementIds;
  const fresh = quotes.filter((quote) => !discovered.includes(quote.atomicNumber)).length;
  return readOnlyPlan(intent, {
    text: `${name}'s market quotes ${quotes.length} elements, ${fresh} new to your Codex. Dock, then open the market to trade.`,
  });
}

function planBody(state: GameState, bodyId: string): CopilotPlan {
  const body = bodiesOfRevealedSystems(state).find((candidate) => candidate.id === bodyId);
  if (!body)
    return readOnlyPlan('Inspect a body', { text: "I don't have that body on my charts." });
  const systemName = systemNameOf(state, body.systemId);
  const parent = body.parentBodyId
    ? bodiesOf(state, body.systemId).find((candidate) => candidate.id === body.parentBodyId)
    : undefined;
  const type = parent ? `Moon of ${parent.name}` : 'Planet';
  const visited = isVisitedSystem(state, body.systemId);
  return readOnlyPlan(`Inspect ${body.name}`, {
    text: `${body.name} in ${systemName}:`,
    card: {
      title: body.name,
      rows: [
        { label: 'System', value: systemName },
        { label: 'Type', value: type },
        { label: 'Safety', value: body.safety },
        {
          label: 'Spectral hints',
          value: visited ? listOr(body.resourceHints, 'None detected') : UNKNOWN_UNTIL_VISIT,
        },
        { label: 'Minerals', value: mineralsOf(state, body, visited) },
      ],
    },
  });
}

function mineralsOf(state: GameState, body: CelestialBody, visited: boolean): string {
  if (!visited) return UNKNOWN_UNTIL_VISIT;
  return state.scannedBodyIds.includes(body.id)
    ? listOr(body.minableElements, 'None')
    : 'Not scanned yet';
}

function bodiesOfRevealedSystems(state: GameState): readonly CelestialBody[] {
  return reachableSystemIds(state).flatMap((systemId) => bodiesOf(state, systemId));
}

/** Resolve one inspection command against `state`. Every command is read-only. */
export function planInspectCommand(command: InspectCommand, state: GameState): CopilotPlan {
  if (command.kind === 'inspect_body') return planBody(state, command.bodyId);
  switch (command.aspect) {
    case 'planets':
      return planPlanets(state, command.systemId);
    case 'base':
      return planBase(state, command.systemId);
    case 'contracts':
      return planContracts(state, command.systemId);
    case 'market':
      return planMarket(state, command.systemId);
  }
}
