/**
 * Ship Co-Pilot plans for mining colonies: read-only colony reports plus the
 * establishment and finish orders, which run through the normal planner,
 * validation and confirmation policy. Pure: plans against `state`, dispatches
 * nothing — the reducer is the source of truth for outcomes.
 */
import { lookup } from '@/lib/records';
import {
  bodyAnywhere,
  bodyNameOf,
  bodySystemId,
  colonyCriteria,
  colonyStatusView,
  establishBlocker,
  establishmentOf,
} from '@/engine/colony';
import { COLONY_CONSTANTS } from '@/engine/constants';
import { formatCredits, formatDuration } from '@/lib/game';
import { formatWholeNumber } from './formatNumber';
import {
  actionPlan,
  blockedPlan,
  readOnlyPlan,
  selectedBodyOf,
  systemNameOf,
} from './copilotPlanSupport';
import { bodyElsewhereText } from './copilotFlightPlanner';
import type { CopilotCommand, CopilotPlan } from './copilotTypes';
import type { GameState } from '@/engine/gameStateMachine.types';

export const COLONY_KINDS: ReadonlySet<CopilotCommand['kind']> = new Set([
  'colonies',
  'colony_status',
  'colony_establish',
  'colony_finish',
  'colony_remove',
]);

export function isColonyCommand(command: CopilotCommand): command is Extract<
  CopilotCommand,
  {
    readonly kind:
      'colonies' | 'colony_status' | 'colony_establish' | 'colony_finish' | 'colony_remove';
  }
> {
  return COLONY_KINDS.has(command.kind);
}

function locationOf(state: GameState, bodyId: string): string {
  const systemId = bodySystemId(state, bodyId);
  return systemId === undefined ? '' : ` (${systemNameOf(state, systemId)})`;
}

function bodyName(state: GameState, bodyId: string): string {
  return bodyNameOf(state, bodyId);
}

function colonyLine(
  state: GameState,
  colony: {
    readonly bodyId: string;
    readonly profitSharePct: number;
    readonly totalProfitCr: number;
  }
): string {
  return `• ${bodyName(state, colony.bodyId)}${locationOf(state, colony.bodyId)}: ${colony.profitSharePct}% profit share, ${formatCredits(colony.totalProfitCr)} CR paid so far`;
}

function buildLine(state: GameState, bodyId: string): string {
  const view = colonyStatusView(state, bodyId);
  const tier = view.kind === 'establishing' ? view.tier : 0;
  const outcome =
    tier >= COLONY_CONSTANTS.MIN_PROFIT_SHARE_PCT
      ? `leaving orbit locks in ${tier}%`
      : `leave before ${COLONY_CONSTANTS.MIN_PROFIT_SHARE_PCT}% and the build is lost`;
  return `• ${bodyName(state, bodyId)}${locationOf(state, bodyId)}: building, ${tier}% so far — not finished; ${outcome}.`;
}

/** "list colonies" / "ls colonies": every colony and build, read-only. */
function planColoniesList(state: GameState): CopilotPlan {
  const lines = [
    ...state.colonies.map((colony) => colonyLine(state, colony)),
    ...state.colonyEstablishments.map((build) => buildLine(state, build.bodyId)),
  ];
  if (lines.length === 0) {
    return readOnlyPlan('List colonies', {
      text: 'No mining colonies yet. Orbit a body and say "establish colony".',
    });
  }
  return readOnlyPlan('List colonies', { text: ['Mining colonies:', ...lines].join('\n') });
}

function activeStatusText(state: GameState, bodyId: string): string | null {
  const view = colonyStatusView(state, bodyId);
  if (view.kind !== 'active') return null;
  const name = bodyName(state, bodyId);
  return [
    `${name} has an active mining colony: ${view.profitSharePct}% profit share, paying about ${formatCredits(view.hourlyPayoutCr)} CR an hour.`,
    `It has paid ${formatCredits(view.totalProfitCr)} CR so far, and has been active for ${formatDuration(view.ageSeconds)}.`,
  ].join(' ');
}

function establishingStatusText(state: GameState, bodyId: string): string | null {
  const view = colonyStatusView(state, bodyId);
  if (view.kind !== 'establishing') return null;
  const name = bodyName(state, bodyId);
  const lines = [
    `Establishment in progress on ${name}: ${view.tier}% profit share earned so far (${formatWholeNumber(view.progressPct)}% to the next tier).`,
    `${formatDuration(view.secondsToNext)} to the next tier.`,
    view.finishable
      ? `Say "finish colony", or leave orbit, to lock in ${view.tier}%.`
      : `Keep building — ${COLONY_CONSTANTS.MIN_PROFIT_SHARE_PCT}% is the minimum to finish, and leaving orbit before then loses the build.`,
  ];
  return lines.join(' ');
}

/** "colony status": the colony or establishment of the body the ship orbits, with the rules it has not met. */
function planColonyStatus(state: GameState): CopilotPlan {
  const body = selectedBodyOf(state);
  if (!body) {
    return blockedPlan(
      'Colony status',
      'Orbit a body first — select a body, then ask about its colony. Say "colonies" to see the ones you have.'
    );
  }
  const name = bodyName(state, body.id);
  const active = activeStatusText(state, body.id);
  if (active !== null) return readOnlyPlan(`Colony on ${name}`, { text: active });
  const building = establishingStatusText(state, body.id);
  if (building !== null) return readOnlyPlan(`Establishment on ${name}`, { text: building });
  const unmet = colonyCriteria(state, body.id).flatMap((rule) =>
    rule.reason === null ? [] : [rule.reason]
  );
  if (unmet.length === 0) {
    return readOnlyPlan(`Colony on ${name}`, {
      text: `No mining colony on ${name} yet. Say "establish colony" to start (${formatCredits(COLONY_CONSTANTS.ESTABLISH_COST_CR)} CR upfront).`,
    });
  }
  return readOnlyPlan(`Colony on ${name}`, {
    text: `No mining colony on ${name} yet. Not yet possible: ${unmet.join(' ')}`,
  });
}

/** "establish colony": begins establishment on the selected body, costs upfront. */
function planEstablishColony(
  command: Extract<CopilotCommand, { readonly kind: 'colony_establish' }>,
  state: GameState
): CopilotPlan {
  const bodyId = command.bodyId ?? state.selectedBodyId;
  if (!bodyId) {
    return blockedPlan(
      'Establish mining colony',
      'Orbit a body first, then say "establish colony".'
    );
  }
  const body = bodyAnywhere(state, bodyId);
  if (body?.systemId !== state.currentLocationId) {
    return blockedPlan('Establish mining colony', bodyElsewhereText(state, bodyId));
  }
  const blocker = establishBlocker(state, bodyId);
  if (blocker !== null) {
    return blockedPlan('Establish mining colony', blocker);
  }
  const action = { type: 'ESTABLISH_COLONY', payload: { bodyId } } as const;
  return actionPlan(state, `Establish mining colony on ${body.name}`, [action], () => ({
    text: `Mining colony established on ${body.name}. It costs ${formatCredits(
      COLONY_CONSTANTS.ESTABLISH_COST_CR
    )} CR upfront and builds from 0% profit share while you stay in orbit — leaving locks in the whole percent earned, ${COLONY_CONSTANTS.MIN_PROFIT_SHARE_PCT}% at the least.`,
  }));
}

/** "finish colony": locks in the earned tier and activates the colony. */
function planFinishColony(
  command: Extract<CopilotCommand, { readonly kind: 'colony_finish' }>,
  state: GameState
): CopilotPlan {
  const bodyId = command.bodyId ?? state.selectedBodyId;
  if (!bodyId) {
    return blockedPlan('Finish colony', 'Orbit a body first, then say "finish colony".');
  }
  const body = lookup(state.universeBodies, state.currentLocationId)?.find((b) => b.id === bodyId);
  if (!body) {
    return blockedPlan('Finish colony', bodyElsewhereText(state, bodyId));
  }
  const establishment = establishmentOf(state, bodyId);
  if (!establishment) {
    return blockedPlan('Finish colony', `No establishment in progress on ${body.name}.`);
  }
  const view = colonyStatusView(state, bodyId);
  if (view.kind !== 'establishing' || !view.finishable) {
    const tier = view.kind === 'establishing' ? view.tier : 0;
    return blockedPlan(
      'Finish colony',
      `Keep building: ${body.name} is at ${tier}% — ${COLONY_CONSTANTS.MIN_PROFIT_SHARE_PCT}% is the minimum to finish.`
    );
  }
  const action = { type: 'FINISH_COLONY', payload: { bodyId } } as const;
  return actionPlan(state, `Finish colony on ${body.name}`, [action], () => ({
    text: `Colony active on ${body.name}: ${view.tier}% profit share, paying out hourly.`,
  }));
}

/** "remove colony": ends an active colony, or cancels the build under way, on the selected body. */
function planRemoveColony(
  command: Extract<CopilotCommand, { readonly kind: 'colony_remove' }>,
  state: GameState
): CopilotPlan {
  const bodyId = command.bodyId ?? state.selectedBodyId;
  if (!bodyId) {
    return blockedPlan('Remove colony', 'Orbit the body first, then say "remove colony".');
  }
  const name = bodyName(state, bodyId);
  const view = colonyStatusView(state, bodyId);
  if (view.kind === 'none') {
    return blockedPlan('Remove colony', `${name} has no mining colony or build to remove.`);
  }
  const action = { type: 'REMOVE_COLONY', payload: { bodyId } } as const;
  const building = view.kind === 'establishing';
  return actionPlan(
    state,
    building ? `Cancel the colony build on ${name}` : `Remove the mining colony on ${name}`,
    [action],
    () => ({
      text: building
        ? `Colony build on ${name} cancelled. Nothing is refunded; you can start again.`
        : `Mining colony on ${name} removed. Nothing is refunded; you can build a new one.`,
    })
  );
}

/** Resolve one colony command against `state`. `command` is narrowed by `isColonyCommand` in the router. */
export function planColonyCommand(
  command: Extract<
    CopilotCommand,
    {
      readonly kind:
        'colonies' | 'colony_status' | 'colony_establish' | 'colony_finish' | 'colony_remove';
    }
  >,
  state: GameState
): CopilotPlan {
  switch (command.kind) {
    case 'colonies':
      return planColoniesList(state);
    case 'colony_status':
      return planColonyStatus(state);
    case 'colony_establish':
      return planEstablishColony(command, state);
    case 'colony_finish':
      return planFinishColony(command, state);
    case 'colony_remove':
      return planRemoveColony(command, state);
  }
}
