/**
 * Deterministic replies for lines that are a question, suggestion, negation or condition. None
 * of them changes the game: a question is answered from the planner, the rest are declined in
 * plain words.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { unparsedReply } from './copilotFallbacks';
import { isReadOnlyCommand } from './copilotReadOnly';
import type { NormalizedInput } from './copilotNormalization';
import type { ParsedCopilotProposal } from './shipCopilotParser';

const CANNOT_ANSWER =
  'I can\'t answer that one yet. Questions I can answer from the charts: "where am I", "what\'s here", "what can I mine here", "status", or "what should I do next?".';

/**
 * A question about a change says whether it is possible now, and never runs it. A question
 * about a read-only command that cannot answer here is not answered as that command.
 */
export function questionReply(proposal: ParsedCopilotProposal | null): string {
  const command = proposal?.command ?? null;
  if (proposal !== null && command === null && proposal.options.length > 0 && proposal.rejection) {
    return proposal.rejection;
  }
  if (proposal === null || command === null || isReadOnlyCommand(command)) {
    return CANNOT_ANSWER;
  }
  if (proposal.rejection !== null) return `Not right now. ${proposal.rejection}`;
  return `That's possible now: ${proposal.summary}. Give the order when you want it.`;
}

/** The reply for an unsafe speech act. The proposal is the line's parse, for questions only. */
export function speechActReply(
  normalized: NormalizedInput,
  text: string,
  proposal: ParsedCopilotProposal | null,
  state: GameState
): string {
  switch (normalized.speechAct) {
    case 'NEGATED_COMMAND':
      return "Okay — I won't do that. Tell me what you would like instead.";
    case 'QUESTION':
      return normalized.timeQuestion && proposal?.command === null && proposal.rejection !== null
        ? proposal.rejection
        : questionReply(proposal);
    case 'SUGGESTION':
      return 'I only act on a clear order. Say it plainly when you want it done.';
    case 'CONDITIONAL':
      return `I can't act on '${normalized.conditionWord ?? 'if'}'. Say plainly what you want done.`;
    case 'COMMAND':
    case 'UNKNOWN':
      return unparsedReply(text, state);
  }
}
