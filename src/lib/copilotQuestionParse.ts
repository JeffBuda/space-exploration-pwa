/**
 * What a question asks, read for the chat session: the command it names, checked against the
 * contract lists the player was last shown.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { questionSubject } from './copilotNormalization';
import { isAnswerableNow } from './copilotReadOnly';
import { liveContractList } from './copilotConversation';
import type { ContractListOrder } from './copilotContractIntents';
import type { CopilotSession } from './copilotTypes';
import { parseCopilotCommand, type ParsedCopilotProposal } from './shipCopilotParser';

/**
 * What a question asks. The question as typed is read first, because a contract question ("can I
 * accept contract 1?") is answered as a check. Otherwise the command inside the question
 * ("can I mine iron?" asks about "mine iron") is what the reply says is possible.
 */
export function parseQuestion(
  question: string,
  session: CopilotSession,
  state: GameState
): ParsedCopilotProposal | null {
  const order = contractOrderOf(session, state);
  const asked = parseCopilotCommand(question, state, order);
  if (asked && isAnswerableNow(asked, state)) return asked;
  return parseCopilotCommand(questionSubject(question), state, order) ?? asked;
}

/** The contract lists shown earlier in this scope, for index follow-ups. */
export function contractOrderOf(
  session: CopilotSession,
  state: GameState
): ContractListOrder | null {
  const memory = liveContractList(session.context, state);
  return memory === null
    ? null
    : {
        availableIds: memory.availableIds,
        activeIds: memory.activeIds,
        lastKind: memory.lastKind,
      };
}
