/**
 * Element price drill-down for the Ship Co-Pilot: "what does iron cost?". Read-only.
 * Live Bid/Ask numbers come from the port market only while the ship is in the
 * Spaceport Market of the named (or current) system; everywhere else the reply
 * says where live prices can be seen and fabricates no numbers. A market is
 * known only after a visit, matching the inspection replies. Pure.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { formatCredits, getElementBySymbol } from '@/lib/game';
import { getPortMarket } from '@/lib/market';
import { lookup } from '@/lib/records';
import { readOnlyPlan, systemNameOf } from './copilotPlanSupport';
import { isVisitedSystem } from './copilotTargetScope';
import type { CopilotPlan, InfoCommand } from './copilotTypes';

type PriceCommand = Extract<InfoCommand, { readonly kind: 'element_price' }>;

const DOCK_HINT = 'Dock at the spaceport (say "port"), then open the market (say "market").';

function livePricePlan(command: PriceCommand, state: GameState, name: string): CopilotPlan {
  const element = getElementBySymbol(command.symbol);
  const price = lookup(getPortMarket(state, state.currentLocationId).prices, command.symbol);
  if (element === undefined || price === undefined) {
    return readOnlyPlan('Price of an element', {
      text: `${name}'s market does not trade ${command.symbol}. Travel to another Spaceport that lists it.`,
    });
  }
  return readOnlyPlan(`Price of ${element.name} (${element.symbol})`, {
    text: `${element.name} (${element.symbol}) at ${name}: Bid ${formatCredits(price.bid)} CR, Ask ${formatCredits(price.ask)} CR. Bid is what the port pays you; Ask is what buying costs.`,
    card: {
      title: `${element.name} price`,
      rows: [
        { label: 'Element', value: `${element.name} (${element.symbol})` },
        { label: 'Bid', value: `${formatCredits(price.bid)} CR` },
        { label: 'Ask', value: `${formatCredits(price.ask)} CR` },
        { label: 'Port', value: name },
      ],
    },
  });
}

/** Resolve one element-price question against `state`. Every answer is read-only. */
export function planElementPrice(command: PriceCommand, state: GameState): CopilotPlan {
  const element = getElementBySymbol(command.symbol);
  const label = element === undefined ? command.symbol : `${element.name} (${element.symbol})`;
  const intent = `Price of ${label}`;
  const targetId = command.systemId ?? state.currentLocationId;
  const targetName = systemNameOf(state, targetId);
  const here = targetId === state.currentLocationId;
  if (here && state.gamePhase === 'SPACEPORT_MARKET') {
    return livePricePlan(command, state, targetName);
  }
  const node = lookup(state.universeNodes, targetId);
  if (node?.hasSpaceport !== true) {
    return readOnlyPlan(intent, {
      text: here
        ? `No space base here, so there are no live market prices for ${label}. Travel to a system with a spaceport.`
        : `No space base at ${targetName}, so no live market prices for ${label} there.`,
    });
  }
  if (!isVisitedSystem(state, targetId)) {
    return readOnlyPlan(intent, {
      text: `The market at ${targetName} is unknown until you visit ${targetName}, so I can't quote live prices for ${label} there yet.`,
    });
  }
  return readOnlyPlan(intent, {
    text: here
      ? `Live Bid/Ask prices for ${label} need the Spaceport Market. ${DOCK_HINT}`
      : `Live Bid/Ask prices for ${label} need the Spaceport Market at ${targetName}. Travel there first. ${DOCK_HINT}`,
  });
}
