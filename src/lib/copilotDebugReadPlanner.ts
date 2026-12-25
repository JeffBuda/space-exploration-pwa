/**
 * The reads of the `debug` commands: every freighter, the systems with a colony, and the systems
 * that hold an element. They list the whole sector, revealed or not. Pure and read-only.
 */
import { findBodyById } from '@/engine/gameStateMachine.debugMove';
import type { CelestialBody, GameState } from '@/engine/gameStateMachine.types';
import { hackBotsOf } from '@/engine/hackBotFleet';
import type { HackBotRecord } from '@/engine/hackBot.types';
import { getElementBySymbol } from '@/lib/game';
import { countdownText, plural, readOnlyPlan } from './copilotPlanSupport';
import { systemLabel } from './copilotDebugPlaces';
import type { CopilotPlan } from './copilotTypes';

const MOVE_HINT = 'Put the ship at one with "debug move <id>".';

function freighterPlace(state: GameState, bot: HackBotRecord): string {
  if (bot.leg === null) return `docked at ${systemLabel(state, bot.nodeId)}`;
  const eta = countdownText(Math.max(0, bot.leg.arriveAtSeconds - state.elapsedSeconds));
  return `flying ${systemLabel(state, bot.nodeId)} -> ${systemLabel(state, bot.leg.toNodeId)}, arrives in ${eta}`;
}

export function planDebugFreighters(state: GameState): CopilotPlan {
  const bots = hackBotsOf(state);
  if (bots.length === 0)
    return readOnlyPlan('Debug: freighters', { text: 'There are no freighters.' });
  const lines = bots.map(
    (bot) => `- ${bot.name}${bot.hijacked ? ' [hacked]' : ''}: ${freighterPlace(state, bot)}`
  );
  return readOnlyPlan('Debug: freighters', {
    text: [`${plural(bots.length, 'freighter')}:`, ...lines, MOVE_HINT].join('\n'),
  });
}

function colonyBodies(state: GameState): readonly { body: CelestialBody; note: string }[] {
  const active = state.colonies.map((colony) => ({
    bodyId: colony.bodyId,
    note: `${colony.profitSharePct}% profit share`,
  }));
  const building = state.colonyEstablishment;
  const pending = building === null ? [] : [{ bodyId: building.bodyId, note: 'being established' }];
  return [...active, ...pending].flatMap(({ bodyId, note }) => {
    const body = findBodyById(state, bodyId);
    return body === undefined ? [] : [{ body, note }];
  });
}

export function planDebugColonies(state: GameState): CopilotPlan {
  const found = colonyBodies(state);
  if (found.length === 0) {
    return readOnlyPlan('Debug: colonies', { text: 'No system has a colony yet.' });
  }
  const systemIds = [...new Set(found.map(({ body }) => body.systemId))];
  const lines = systemIds.map((systemId) => {
    const here = found.filter(({ body }) => body.systemId === systemId);
    const bodies = here.map(({ body, note }) => `${body.name} (${body.id}, ${note})`);
    return `- ${systemLabel(state, systemId)}: ${bodies.join(', ')}`;
  });
  return readOnlyPlan('Debug: colonies', {
    text: [`${plural(systemIds.length, 'system')} with a colony:`, ...lines, MOVE_HINT].join('\n'),
  });
}

export function planDebugFindElement(state: GameState, symbol: string): CopilotPlan {
  const element = getElementBySymbol(symbol);
  const title = element === undefined ? symbol : `${element.name} (${symbol})`;
  const hits = Object.values(state.universeNodes)
    .map((node) => ({
      node,
      bodies: (state.universeBodies[node.id] ?? []).filter((body) =>
        body.minableElements.includes(symbol)
      ),
    }))
    .filter(({ bodies }) => bodies.length > 0)
    .sort((a, b) => (a.node.name < b.node.name ? -1 : a.node.name > b.node.name ? 1 : 0));
  if (hits.length === 0) {
    return readOnlyPlan(`Debug: ${title}`, { text: `No system has ${title} to mine.` });
  }
  const lines = hits.map(
    ({ node, bodies }) =>
      `- ${systemLabel(state, node.id)}: ${bodies.map((body) => body.name).join(', ')}`
  );
  return readOnlyPlan(`Debug: ${title}`, {
    text: [`${title} is minable in ${plural(hits.length, 'system')}:`, ...lines, MOVE_HINT].join(
      '\n'
    ),
  });
}
