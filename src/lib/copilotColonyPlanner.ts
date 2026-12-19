/**
 * Ship Co-Pilot plans for mining colonies: read-only colony reports plus the
 * establishment and finish orders, which run through the normal planner,
 * validation and confirmation policy. Pure: plans against `state`, dispatches
 * nothing — the reducer is the source of truth for outcomes.
 */
import { lookup } from '@/lib/records';
import { earnedProfitSharePct, establishBlocker, progressToNextTier } from '@/engine/colony';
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
]);

export function isColonyCommand(
  command: CopilotCommand
): command is Extract<
  CopilotCommand,
  { readonly kind: 'colonies' | 'colony_status' | 'colony_establish' | 'colony_finish' }
> {
  return COLONY_KINDS.has(command.kind);
}

function bodyName(state: GameState, bodyId: string): string {
  const bodies = lookup(state.universeBodies, state.currentLocationId);
  return bodies?.find((body) => body.id === bodyId)?.name ?? bodyId;
}

function colonyLine(
  state: GameState,
  colony: { readonly bodyId: string; readonly profitSharePct: number }
): string {
  const bodies = lookup(state.universeBodies, state.currentLocationId);
  const body = bodies?.find((candidate) => candidate.id === colony.bodyId);
  return `• ${bodyName(state, colony.bodyId)}${
    body?.systemId === undefined ? '' : ` (${systemNameOf(state, body.systemId)})`
  }: ${colony.profitSharePct}% profit share`;
}

/** "list colonies" / "ls colonies": every active colony, read-only. */
function planColoniesList(state: GameState): CopilotPlan {
  if (state.colonies.length === 0) {
    return readOnlyPlan('List colonies', { text: 'No mining colonies yet.' });
  }
  const lines = state.colonies.map((colony) => colonyLine(state, colony));
  return readOnlyPlan('List colonies', { text: [`Mining colonies:`, ...lines].join('\n') });
}

/** "colony status": the colony or establishment of the body the ship orbits. */
function planColonyStatus(state: GameState): CopilotPlan {
  const body = selectedBodyOf(state);
  if (!body) {
    return blockedPlan(
      'Colony status',
      'Orbit a body first — select a body, then ask about its colony.'
    );
  }
  const name = bodyName(state, body.id);
  const colony = state.colonies.find((c) => c.bodyId === body.id);
  if (colony) {
    return readOnlyPlan(`Colony on ${name}`, {
      text: `${name} has an active mining colony: ${colony.profitSharePct}% profit share, paying out hourly.`,
    });
  }
  const establishment =
    state.colonyEstablishment?.bodyId === body.id ? state.colonyEstablishment : null;
  if (establishment) {
    const { tier, progressPct, secondsToNext } = progressToNextTier(establishment);
    const lines = [
      `Establishment in progress on ${name}: ${tier}% profit share earned so far (${formatWholeNumber(progressPct)}% to the next tier).`,
      `${formatDuration(secondsToNext)} to the next tier.`,
    ];
    if (tier >= COLONY_CONSTANTS.MIN_SHARE_PCT) {
      lines.push(`Say "finish colony" to lock in ${tier}%.`);
    } else {
      lines.push(`Keep building — ${COLONY_CONSTANTS.MIN_SHARE_PCT}% is the minimum to finish.`);
    }
    return readOnlyPlan(`Establishment on ${name}`, { text: lines.join(' ') });
  }
  const blocker = establishBlocker(state, body.id);
  if (blocker === null) {
    return readOnlyPlan(`Colony on ${name}`, {
      text: `No mining colony on ${name} yet. Say "establish colony" to start (${formatCredits(COLONY_CONSTANTS.BASE_ESTABLISH_COST_CR)} CR upfront).`,
    });
  }
  return readOnlyPlan(`Colony on ${name}`, { text: `No mining colony on ${name}. ${blocker}` });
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
  const body = lookup(state.universeBodies, state.currentLocationId)?.find((b) => b.id === bodyId);
  if (!body) {
    return blockedPlan('Establish mining colony', bodyElsewhereText(state, bodyId));
  }
  const blocker = establishBlocker(state, bodyId);
  if (blocker !== null) {
    return blockedPlan('Establish mining colony', blocker);
  }
  const action = { type: 'ESTABLISH_COLONY', payload: { bodyId } } as const;
  return actionPlan(state, `Establish mining colony on ${body.name}`, [action], () => ({
    text: `Mining colony established on ${body.name}. It costs ${formatCredits(
      COLONY_CONSTANTS.BASE_ESTABLISH_COST_CR
    )} CR upfront and builds from 0% profit share — finish at ${COLONY_CONSTANTS.MIN_SHARE_PCT}% or higher.`,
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
  const establishment =
    state.colonyEstablishment?.bodyId === bodyId ? state.colonyEstablishment : null;
  if (!establishment) {
    return blockedPlan('Finish colony', `No establishment in progress on ${body.name}.`);
  }
  const tier = earnedProfitSharePct(establishment.progressSeconds);
  if (tier < COLONY_CONSTANTS.MIN_SHARE_PCT) {
    return blockedPlan(
      'Finish colony',
      `Keep building: ${body.name} is at ${tier}% — ${COLONY_CONSTANTS.MIN_SHARE_PCT}% is the minimum to finish.`
    );
  }
  const action = { type: 'FINISH_COLONY', payload: { bodyId } } as const;
  return actionPlan(state, `Finish colony on ${body.name}`, [action], () => ({
    text: `Colony active on ${body.name}: ${tier}% profit share, paying out hourly.`,
  }));
}

/** Resolve one colony command against `state`. `command` is narrowed by `isColonyCommand` in the router. */
export function planColonyCommand(
  command: Extract<
    CopilotCommand,
    { readonly kind: 'colonies' | 'colony_status' | 'colony_establish' | 'colony_finish' }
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
  }
}
