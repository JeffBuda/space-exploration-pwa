import type { GameState } from '@/engine/gameStateMachine.types';
import { extractCopilotEntities, type ExtractedEntity } from '@/lib/copilotEntityExtractor';
import { normalizeCopilotInput } from '@/lib/copilotNormalization';

/** The normalized line, with each resolved mention replaced by its type. Unresolved words stay. */
export function patternOf(input: string, state: GameState): string {
  const text = normalizeCopilotInput(input).normalized;
  return replaceMentions(text, extractCopilotEntities(text, state).entities);
}

/** Lines that read the same once their words are normalized. Used to find conflicting labels. */
export function normalizedKey(input: string): string {
  return normalizeCopilotInput(input).normalized;
}

function replaceMentions(text: string, mentions: readonly ExtractedEntity[]): string {
  return [...mentions]
    .sort((a, b) => b.start - a.start)
    .reduce(
      (current, mention) =>
        `${current.slice(0, mention.start)}<${mention.type}>${current.slice(mention.end)}`,
      text
    );
}
