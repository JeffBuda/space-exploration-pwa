/**
 * Multi-token body mentions for the Ship Co-Pilot entity extractor: a
 * "<body> in <system>" locator ("Hawking c-1 in Hawking" — the body scoped to
 * its revealed system, which also disambiguates same-named bodies) and a split
 * body designator ("hawking c one"). Claiming a mention records its body (and
 * the system a locator names) and marks every token it spans, so the per-word
 * rules in the extractor never re-read the pieces. Pure.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { matchTarget, normalizeKey, type MatchCandidate, type MatchVia } from './copilotMatch';
import { spokenDigitKey, spokenWordValue } from './copilotSpokenNumbers';
import { bodyLocatorAt } from './copilotTargetScope';
import type { EntityExtractionResult, ExtractedEntity } from './copilotTypes';

export interface MentionToken {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

export interface MentionSink {
  readonly entities: ExtractedEntity[];
  readonly ambiguities: EntityExtractionResult['ambiguities'];
  readonly entityTokenIndices: Set<number>;
  readonly targetTokenIndices: Set<number>;
  readonly compositeTokenIndices: Set<number>;
}

function isSingleLetterToken(token: MentionToken): boolean {
  return /^[A-Za-z]$/.test(token.text);
}

/** A digit token or a spoken number word (cardinal or ordinal). */
function isNumberToken(token: MentionToken): boolean {
  const lower = token.text.toLowerCase();
  return /^\d+$/.test(lower) || spokenWordValue(lower) !== undefined;
}

/** A letter-number designator token: "c1", "c-1" or a dictated "c-one". */
function isLetterNumberToken(token: MentionToken): boolean {
  const match = /^([a-z])(?:-?(\d+|[a-z]+))$/.exec(token.text.toLowerCase());
  if (match?.[2] === undefined) return false;
  return /^\d+$/.test(match[2]) || spokenWordValue(match[2]) !== undefined;
}

/**
 * The last token of a split body designator starting at `i`, or null when the
 * next tokens cannot be one: "<system> <letter> <number>" ("hawking c one"),
 * "<system> <letter-number>" ("hawking c-1") or "<system> <letter>" (the
 * planet "hawking c"). The caller still verifies the joined text names a body.
 */
function compositeEnd(tokens: readonly MentionToken[], i: number): number | null {
  if (i + 1 >= tokens.length) return null;
  const next = tokens[i + 1];
  if (isLetterNumberToken(next)) return i + 1;
  if (!isSingleLetterToken(next)) return null;
  return i + 2 < tokens.length && isNumberToken(tokens[i + 2]) ? i + 2 : i + 1;
}

function spanToken(text: string, first: MentionToken, last: MentionToken): MentionToken {
  return { text: text.slice(first.start, last.end), start: first.start, end: last.end };
}

function markClaimed(sink: MentionSink, i: number, end: number): void {
  for (let k = i; k <= end; k++) {
    sink.compositeTokenIndices.add(k);
    sink.targetTokenIndices.add(k);
  }
}

function matchedEntity(
  type: ExtractedEntity['type'],
  token: MentionToken,
  value: string,
  via: MatchVia,
  normalizedText: string
): ExtractedEntity {
  return {
    type,
    rawText: token.text,
    normalizedText,
    value,
    canonicalId: value,
    start: token.start,
    end: token.end,
    matchedBy: via === 'typo' ? 'fuzzy' : via,
  };
}

/**
 * Claim a multi-token body mention starting at token `i`, or return null to fall
 * through to the per-word rules. A locator runs first so "Hawking c-1 in Hawking"
 * binds its body inside Hawking rather than reading the tail as a second mention.
 * A split designator counts only when the joined tokens name a body in scope; a
 * tie stays an ambiguity. Returns the last claimed token index.
 */
export function claimCompositeMention(
  tokens: readonly MentionToken[],
  i: number,
  text: string,
  scope: {
    readonly systems: readonly MatchCandidate<string>[];
    readonly bodies: readonly MatchCandidate<string>[];
  },
  state: GameState,
  sink: MentionSink
): number | null {
  const token = tokens[i];
  const { entities, ambiguities, entityTokenIndices } = sink;
  const located = bodyLocatorAt(tokens, i, scope.systems, state);
  if (located !== null) {
    const last = tokens[located.end];
    markClaimed(sink, i, located.end);
    const systemToken = spanToken(text, tokens[located.systemStart], last);
    entities.push(
      matchedEntity(
        'system',
        systemToken,
        located.systemId,
        located.systemVia,
        normalizeKey(systemToken.text)
      )
    );
    entityTokenIndices.add(located.systemStart);
    const bodyToken = spanToken(text, token, last);
    if (located.body.status === 'match') {
      entityTokenIndices.add(i);
      entities.push(
        matchedEntity(
          'body',
          bodyToken,
          located.body.value,
          located.body.via,
          normalizeKey(bodyToken.text)
        )
      );
    } else if (located.body.status === 'ambiguous') {
      ambiguities.push({
        type: 'body',
        rawText: bodyToken.text,
        candidateIds: located.body.values,
      });
    }
    return located.end;
  }

  const end = compositeEnd(tokens, i);
  if (end !== null) {
    const query = tokens
      .slice(i, end + 1)
      .map((part) => part.text)
      .join(' ');
    const resolution = matchTarget(query, scope.bodies);
    if (resolution.status !== 'none') {
      const rawText = text.slice(token.start, tokens[end].end);
      markClaimed(sink, i, end);
      if (resolution.status === 'match') {
        entityTokenIndices.add(i);
        entities.push(
          matchedEntity(
            'body',
            spanToken(text, token, tokens[end]),
            resolution.value,
            resolution.via,
            spokenDigitKey(rawText)
          )
        );
      } else {
        ambiguities.push({
          type: 'body',
          rawText,
          candidateIds: resolution.values,
        });
      }
      return end;
    }
  }
  return null;
}
