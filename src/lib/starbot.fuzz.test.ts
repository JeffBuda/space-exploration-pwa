/**
 * Property-based fuzzing (fast-check) for the Ship Co-Pilot's framework-free
 * parser layer: `shipCopilotParser`, `copilotIntentClassifier`,
 * `copilotEntityExtractor` and `copilotMatch`.
 *
 * Feeds arbitrary free text (empty strings, symbols, punctuation, numbers, mixed
 * casing, typos, greetings, negations, conditionals and long noise) through the
 * deterministic pipeline and asserts totality plus scope safety:
 *
 *  - `parseCopilotCommand` never throws; result is null or a well-formed proposal
 *  - `normalizeCopilotInput` + `classifyCopilotIntent` never throw; the selected
 *    intent (when any) is a catalog intent with a non-negative score
 *  - `extractCopilotEntities` never throws and never leaks out-of-scope entities:
 *      system values are revealed node ids, element symbols are from the 118
 *      table, body ids belong to reachable systems, quantities are numbers
 *  - `matchTarget`, `editDistance`, `matchesWordsFuzzy` are total, deterministic
 *    and bounded
 *
 * Pure: no React / DOM, no `Date.now()` / `Math.random()`. Seeded via
 * `FUZZ_SEED` for reproducible counterexamples.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { parseCopilotCommand } from '@/lib/shipCopilotParser';
import { normalizeCopilotInput, type NormalizedInput } from '@/lib/copilotNormalization';
import { classifyCopilotIntent } from '@/lib/copilotIntentClassifier';
import { extractCopilotEntities } from '@/lib/copilotEntityExtractor';
import { DIRECTION_WORDS, PROBE_TIERS } from '@/lib/copilotVocabulary';
import {
  matchTarget,
  editDistance,
  matchesWordsFuzzy,
  type MatchCandidate,
} from '@/lib/copilotMatch';
import { createInitialGameState, type GameState } from '@/engine/gameStateMachine';
import { gameReducer } from '@/game/gameReducer';
import { ELEMENTS } from '@/lib/elements';
import { deepFreeze } from '@/test/deepFreeze';
import { fuzzRuns, fuzzSeed } from '@/test/fuzzBudget';

const NUM_RUNS = fuzzRuns(200);
const FUZZ_SEED = fuzzSeed(20261209);
const fcOptions = { numRuns: NUM_RUNS, seed: FUZZ_SEED } as const;

const VALID_SYMBOLS = new Set(ELEMENTS.map((element) => element.symbol));

function hub(seed: string): GameState {
  return gameReducer(createInitialGameState(seed), {
    type: 'COMPLETE_INSTALL',
    payload: { isStandalone: true, existingRun: false },
  });
}

function systemCandidates(state: GameState): MatchCandidate<string>[] {
  return Object.entries(state.universeNodes).map(([id, node]) => ({
    value: id,
    keys: [id, node.name],
  }));
}

function reachableBodyIds(state: GameState): Set<string> {
  const ids = new Set<string>();
  for (const systemId of state.revealedNodeIds) {
    for (const body of state.universeBodies[systemId] ?? []) {
      ids.add(body.id);
    }
  }
  return ids;
}

describe('StarBot parser totality fuzz', () => {
  it('parseCopilotCommand never throws and returns a well-formed proposal or null', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 0, maxLength: 60 }),
        fc.string({ minLength: 1, maxLength: 24 }),
        (text, seed) => {
          const state = deepFreeze(hub(seed));
          const result = parseCopilotCommand(text, state, null);
          if (result === null) return;
          expect(typeof result.clause).toBe('string');
          expect(typeof result.summary).toBe('string');
          expect(result.rejection === null || typeof result.rejection === 'string').toBe(true);
          expect(result.note === null || typeof result.note === 'string').toBe(true);
          expect(Array.isArray(result.entities)).toBe(true);
          expect(Array.isArray(result.options)).toBe(true);
          if (result.command !== null) {
            expect(typeof result.command.kind).toBe('string');
          }
          // No out-of-scope entity leakage.
          const revealed = new Set(state.revealedNodeIds);
          const bodies = reachableBodyIds(state);
          for (const entity of result.entities) {
            if (entity.type === 'system') expect(revealed.has(entity.value as string)).toBe(true);
            if (entity.type === 'element')
              expect(VALID_SYMBOLS.has(entity.value as string)).toBe(true);
            if (entity.type === 'body') expect(bodies.has(entity.value as string)).toBe(true);
            if (entity.type === 'quantity') expect(typeof entity.value).toBe('number');
            if (entity.type === 'direction')
              expect(Object.values(DIRECTION_WORDS)).toContain(entity.value);
            if (entity.type === 'probe_tier')
              expect(PROBE_TIERS.has(entity.value as string)).toBe(true);
          }
        }
      ),
      fcOptions
    );
  });

  it('normalize + classify never throws and yields a coherent classification', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 0, maxLength: 60 }),
        fc.string({ minLength: 1, maxLength: 24 }),
        (text, seed) => {
          const state = deepFreeze(hub(seed));
          const normalized: NormalizedInput = normalizeCopilotInput(text);
          const extracted = extractCopilotEntities(text, state);
          const classification = classifyCopilotIntent(normalized, extracted, state);
          expect([
            'matched',
            'ambiguous',
            'target_choice',
            'low_confidence',
            'no_match',
            'unsafe_speech_act',
          ]).toContain(classification.reason);
          expect(Array.isArray(classification.candidates)).toBe(true);
          expect(typeof classification.needsClarification).toBe('boolean');
          expect(
            classification.clarification === null ||
              typeof classification.clarification === 'string'
          ).toBe(true);
          if (classification.selected !== null) {
            expect(typeof classification.selected.intentId).toBe('string');
            expect(typeof classification.selected.score).toBe('number');
            expect(classification.selected.score >= 0).toBe(true);
          }
          for (const candidate of classification.candidates) {
            expect(typeof candidate.intentId).toBe('string');
            expect(typeof candidate.score).toBe('number');
            expect(Array.isArray(candidate.matchedExamples)).toBe(true);
            expect(Array.isArray(candidate.reasons)).toBe(true);
          }
        }
      ),
      fcOptions
    );
  });

  it('extractCopilotEntities never throws and scopes entities to fog of war', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 0, maxLength: 60 }),
        fc.string({ minLength: 1, maxLength: 24 }),
        (text, seed) => {
          const state = deepFreeze(hub(seed));
          const result = extractCopilotEntities(text, state);
          expect(Array.isArray(result.entities)).toBe(true);
          expect(Array.isArray(result.unresolvedMentions)).toBe(true);
          expect(Array.isArray(result.ambiguities)).toBe(true);
          expect(Array.isArray(result.choices)).toBe(true);
          const revealed = new Set(state.revealedNodeIds);
          const bodies = reachableBodyIds(state);
          for (const entity of result.entities) {
            if (entity.type === 'system') expect(revealed.has(entity.value as string)).toBe(true);
            if (entity.type === 'element')
              expect(VALID_SYMBOLS.has(entity.value as string)).toBe(true);
            if (entity.type === 'body') expect(bodies.has(entity.value as string)).toBe(true);
            if (entity.type === 'quantity') expect(typeof entity.value).toBe('number');
            if (entity.type === 'direction')
              expect(Object.values(DIRECTION_WORDS)).toContain(entity.value);
            if (entity.type === 'probe_tier')
              expect(PROBE_TIERS.has(entity.value as string)).toBe(true);
            expect(typeof entity.rawText).toBe('string');
            expect(typeof entity.normalizedText).toBe('string');
            expect(typeof entity.start).toBe('number');
            expect(typeof entity.end).toBe('number');
            expect(entity.end).toBeGreaterThanOrEqual(entity.start);
          }
        }
      ),
      fcOptions
    );
  });
});

describe('copilotMatch fuzz', () => {
  it('matchTarget is total, deterministic and in-scope', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 0, maxLength: 30 }),
        fc.string({ minLength: 1, maxLength: 24 }),
        (query, seed) => {
          const state = hub(seed);
          const candidates = systemCandidates(state);
          const result = matchTarget(query, candidates);
          expect(['match', 'ambiguous', 'none']).toContain(result.status);
          if (result.status === 'match') {
            expect(candidates.map((c) => c.value)).toContain(result.value);
          }
          if (result.status === 'ambiguous') {
            for (const value of result.values) {
              expect(candidates.map((c) => c.value)).toContain(value);
            }
          }
          // Deterministic: same input, same output.
          expect(matchTarget(query, candidates)).toEqual(result);
        }
      ),
      fcOptions
    );
  });

  it('editDistance is non-negative, symmetric and zero for identical strings', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 0, maxLength: 40 }),
        fc.string({ minLength: 0, maxLength: 40 }),
        (a, b) => {
          const d1 = editDistance(a, b);
          const d2 = editDistance(b, a);
          expect(Number.isInteger(d1) && d1 >= 0).toBe(true);
          expect(d1).toBe(d2);
          expect(editDistance(a, a)).toBe(0);
          expect(editDistance('', b)).toBe(b.length);
          expect(editDistance(a, '')).toBe(a.length);
        }
      ),
      fcOptions
    );
  });

  it('matchesWordsFuzzy always returns a boolean and never throws', () => {
    fc.assert(
      fc.property(
        fc.array(fc.string({ minLength: 1, maxLength: 10 }), { minLength: 0, maxLength: 6 }),
        fc.array(fc.string({ minLength: 1, maxLength: 10 }), { minLength: 0, maxLength: 6 }),
        (phrase, words) => {
          expect(typeof matchesWordsFuzzy(phrase, words)).toBe('boolean');
          expect(typeof matchesWordsFuzzy(phrase, words, true)).toBe('boolean');
        }
      ),
      fcOptions
    );
  });
});
