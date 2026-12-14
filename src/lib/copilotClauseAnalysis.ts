/**
 * The one analysis of a clause: normalization, tokenizing, entity extraction and intent
 * classification run exactly once here and are shared by `parseClause`,
 * `proposalFromResolution` and the read-only gate, so no stage re-reads the clause
 * through a divergent second extraction. Pure: no state change.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { extractCopilotEntities } from './copilotEntityExtractor';
import { classifyCopilotIntent, type IntentClassification } from './copilotIntentClassifier';
import { normalizeCopilotInput, type NormalizedInput } from './copilotNormalization';
import { tokenize } from './copilotTokenize';
import type { ClauseAnalysis } from './copilotTypes';

/** Case-preserved whitespace tokens with surrounding punctuation stripped. */
export function rawTokensOf(clause: string): readonly string[] {
  return clause
    .split(/\s+/)
    .map((token) => token.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9-]+$/g, ''))
    .filter((token) => token !== '');
}

export interface ClauseAnalysisResult {
  readonly analysis: ClauseAnalysis;
  readonly normalized: NormalizedInput;
  readonly classification: IntentClassification;
}

/** Normalize, tokenize, extract and classify one clause, once. */
export function analyzeClause(clause: string, state: GameState): ClauseAnalysisResult {
  const trimmed = clause.trim();
  const normalized = normalizeCopilotInput(trimmed);
  const extracted = extractCopilotEntities(normalized.normalized, state);
  const classification = classifyCopilotIntent(normalized, extracted, state);
  const analysis: ClauseAnalysis = {
    clause: trimmed,
    rawTokens: rawTokensOf(trimmed),
    tokens: tokenize(trimmed),
    normalizedText: normalized.normalized,
    extracted,
    selectedIntentId: classification.selected?.intentId ?? null,
    score: classification.selected?.score ?? classification.candidates.at(0)?.score ?? null,
  };
  return { analysis, normalized, classification };
}
