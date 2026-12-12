/**
 * The question a bare "mine" asks: which element, with the local minable elements as the answer.
 * Pure. A ship that cannot mine here gets the planner's reason instead, because there is no
 * element to ask about.
 */
import { getElementBySymbol } from '@/lib/game';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { ConversationOption } from './copilotConversation';
import { miningBlock, minableElementsOf } from './copilotFlightPlanner';
import { listNames } from './copilotTargetScope';

export interface MiningPrompt {
  readonly error: string;
  readonly options?: readonly ConversationOption[];
}

export function miningPrompt(state: GameState): MiningPrompt {
  const blocked = miningBlock(state);
  if (blocked !== null) return { error: blocked };
  const options: ConversationOption[] = minableElementsOf(state).map((symbol) => {
    const name = getElementBySymbol(symbol)?.name ?? symbol;
    return { id: symbol, label: name, type: 'element', rewrite: `mine ${name}` };
  });
  if (options.length === 0) {
    return { error: 'Which element would you like to mine? Nothing minable is listed here.' };
  }
  const choices = options.map((option) => `${option.label} (${option.id})`);
  return {
    error: `Which element would you like to mine? You can mine here: ${listNames(choices)}.`,
    options,
  };
}
