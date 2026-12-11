/**
 * Read-only inspection of a charted system and its bodies: the planets, the space base, the job
 * board and the market. Counts are split into what the player has charted and what the sector
 * generated, and nothing here reads a body, resource or job the player may not know. Pure.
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
import { isChartedSystem } from './copilotTargetScope';
import type { CopilotCardRow, CopilotPlan, InspectCommand } from './copilotTypes';

/** How many jobs a card lists before it reports the rest. */
const MAX_JOB_ROWS = 5;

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
  return [...new Set(values)].sort();
}

function bodiesOf(state: GameState, systemId: string): readonly CelestialBody[] {
  return state.universeBodies[systemId] ?? [];
}

/**
 * The summary rows of one system, shared by the telemetry card and `planInspectCommand`. Body
 * and mineral rows appear only for a charted system; the generated total is always shown.
 */
export function systemOverviewRows(state: GameState, systemId: string): CopilotCardRow[] {
  const node = lookup(state.universeNodes, systemId);
  const charted = isChartedSystem(state, systemId);
  const bodies = bodiesOf(state, systemId);
  const generated = node?.bodyCount ?? 0;
  const scanned = bodies.filter((body) => state.scannedBodyIds.includes(body.id));
  const rows: CopilotCardRow[] = [
    { label: 'Safety', value: node?.safety ?? 'Unknown' },
    { label: 'Spaceport', value: node?.hasSpaceport ? 'Yes' : 'No' },
    { label: 'Frontier', value: node?.isFrontier ? 'Yes (unscanned)' : 'No' },
    { label: 'Stars', value: '1' },
    {
      label: 'Bodies',
      value: charted
        ? `${bodies.length} charted · ${generated} generated`
        : `Not charted yet · ${generated} generated`,
    },
    {
      label: 'Minerals (scanned)',
      value: charted
        ? listOr(uniqueSorted(scanned.flatMap((body) => body.minableElements)), 'None scanned yet')
        : 'Not charted yet',
    },
    {
      label: 'Spectral hints',
      value: charted ? listOr(node?.resourceHints ?? [], 'None detected') : 'Not charted yet',
    },
  ];
  if (node?.hasSpaceport && charted) {
    rows.push({
      label: 'Jobs posted',
      value: String(getAvailableContractsForPort(state, systemId).length),
    });
  }
  return rows;
}

function planPlanets(state: GameState, systemId: string): CopilotPlan {
  const name = systemNameOf(state, systemId);
  const intent = `List the bodies at ${name}`;
  const node = lookup(state.universeNodes, systemId);
  if (!isChartedSystem(state, systemId)) {
    return readOnlyPlan(intent, {
      text: `${name} isn't charted yet, so I don't know its bodies. Visit it to chart them.`,
    });
  }
  const bodies = bodiesOf(state, systemId);
  const generated = node?.bodyCount ?? 0;
  const planets = bodies.filter((body) => body.kind === 'planet').map((body) => body.name);
  const moons = bodies.filter((body) => body.kind === 'moon').map((body) => body.name);
  return readOnlyPlan(intent, {
    text: `${name}: ${bodies.length} charted of ${generated} generated. Ask about one by name for details.`,
    card: {
      title: name,
      rows: [
        { label: 'Planets', value: listOr(planets, 'None charted') },
        { label: 'Moons', value: listOr(moons, 'None charted') },
      ],
    },
  });
}

function planBase(state: GameState, systemId: string): CopilotPlan {
  const name = systemNameOf(state, systemId);
  const intent = `Check for a space base at ${name}`;
  if (!lookup(state.universeNodes, systemId)?.hasSpaceport) {
    return readOnlyPlan(intent, { text: `No space base at ${name}.` });
  }
  const rows: CopilotCardRow[] = [{ label: 'Spaceport', value: 'Yes' }];
  if (isChartedSystem(state, systemId)) {
    const quoted = Object.keys(getPortMarket(systemId).prices).length;
    const jobs = getAvailableContractsForPort(state, systemId).length;
    rows.push(
      { label: 'Market', value: `${quoted} elements quoted` },
      { label: 'Jobs posted', value: String(jobs) }
    );
  } else {
    rows.push({ label: 'Market', value: 'Not charted yet' });
  }
  return readOnlyPlan(intent, {
    text: `${name} has a space base: a spaceport with a market and a job board.`,
    card: { title: name, rows },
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
  if (!isChartedSystem(state, systemId)) {
    return readOnlyPlan(intent, { text: `${name} isn't charted yet, so its jobs are unknown.` });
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
  if (!isChartedSystem(state, systemId)) {
    return readOnlyPlan(intent, { text: `${name} isn't charted yet, so its market is unknown.` });
  }
  const quotes = Object.values(getPortMarket(systemId).prices);
  const discovered = state.discoveredElementIds;
  const fresh = quotes.filter((quote) => !discovered.includes(quote.atomicNumber)).length;
  return readOnlyPlan(intent, {
    text: `${name}'s market quotes ${quotes.length} elements, ${fresh} new to your Codex. Dock, then open the market to trade.`,
  });
}

function planBody(state: GameState, bodyId: string): CopilotPlan {
  const body = bodiesInCharted(state).find((candidate) => candidate.id === bodyId);
  if (!body)
    return readOnlyPlan('Inspect a body', { text: "I don't have that body on my charts." });
  const systemName = systemNameOf(state, body.systemId);
  const parent = body.parentBodyId
    ? bodiesOf(state, body.systemId).find((candidate) => candidate.id === body.parentBodyId)
    : undefined;
  const type = parent ? `Moon of ${parent.name}` : 'Planet';
  const scanned = state.scannedBodyIds.includes(body.id);
  return readOnlyPlan(`Inspect ${body.name}`, {
    text: `${body.name} in ${systemName}:`,
    card: {
      title: body.name,
      rows: [
        { label: 'System', value: systemName },
        { label: 'Type', value: type },
        { label: 'Safety', value: body.safety },
        { label: 'Spectral hints', value: listOr(body.resourceHints, 'None detected') },
        {
          label: 'Minerals',
          value: scanned ? listOr(body.minableElements, 'None') : 'Not scanned yet',
        },
      ],
    },
  });
}

function bodiesInCharted(state: GameState): readonly CelestialBody[] {
  return Object.keys(state.universeBodies)
    .filter((systemId) => isChartedSystem(state, systemId))
    .flatMap((systemId) => bodiesOf(state, systemId));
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
