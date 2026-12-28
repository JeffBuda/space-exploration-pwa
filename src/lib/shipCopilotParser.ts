/**
 * Zero-model, deterministic command parser for the Ship Co-Pilot chat.
 *
 * Free text goes through a fixed pipeline — no ML, no randomness, no state change:
 *   1. split into clauses on `. ! ? ;` and newlines
 *   2. a clause that opens with an onboarding question ("who are you", "how do I win",
 *      "where am I") is answered directly; otherwise the clause is tokenized
 *   3. strip greetings, polite filler and the articles `a` / `an` / `the`
 *   4. find the first command verb or alias (longest phrase wins) and take what follows as arguments
 *   5. fuzzy-match arguments, scoped strictly to what the player may know: revealed systems,
 *      the bodies of revealed systems (current system first), and the 118 Periodic Table elements
 *   6. resolve the command to a plan (summary, guard, engine actions) against the game state
 * A bigger command that changes the ship becomes a proposal the player must confirm before
 * anything runs; a routine one (see `copilotActionPolicy`) runs at once. Onboarding questions
 * are read-only and reply at once.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import {
  contractProposalFor,
  protectContractTitles,
  type ContractListOrder,
} from './copilotContractIntents';
import { helpCommandForTokens } from './copilotHelp';
import { planCopilotCommand } from './copilotPlanner';
import { resolveCommand, type Resolved } from './copilotResolution';
import { analyzeClause, type ClauseAnalysisResult } from './copilotClauseAnalysis';
import { splitOnSentenceBreaks } from './copilotClauses';
import type {
  ClauseAnalysis,
  OnboardingCommand,
  ParsedCopilotProposal,
  ProposalAudit,
} from './copilotTypes';
import { resolveDebugLine } from './copilotDebugParser';
import { resolvePybotLine } from './copilotPybotParser';
import { detectOnboardingCommand } from './copilotOnboardingIntents';
import { resolveInspectionQuestion } from './copilotInspectionParser';
import { loanProposalFor } from './copilotLoanIntents';
import { resolveLocatorQuestion } from './copilotLocatorParser';
import { resolvePriceQuestion } from './copilotPriceParser';
import { resolveProbeQuestion } from './copilotProbeParser';
import { TIME_QUESTION_UNANSWERED } from './copilotTimeQuestion';
import { extractCopilotEntities } from './copilotEntityExtractor';
import { matchExactLine } from './copilotExactLine';
import { isHesitantSpeechAct, REFUSING_REASONS } from './copilotIntentClassifier';
import { intentsForCommand } from './copilotIntentCatalog';
import { normalizeCopilotInput } from './copilotNormalization';
import { tokenize } from './copilotTokenize';
import { optionsForMention, type ConversationOption } from './copilotConversation';
import type { Failure } from './copilotTargetReply';
import {
  chooseVerb,
  correctionNote,
  correctionOf,
  entityTokens,
  scanVerbs,
  selectedKindOf,
  verbAmbiguityReply,
  type VerbHit,
} from './copilotVerbSelection';
import { CANCEL_WORDS, CONFIRM_WORDS } from './copilotVocabulary';

export type { ParsedCopilotProposal };
export { SELF_LOCATION_ALIASES } from './copilotSubjectless';

// ── Public API ───────────────────────────────────────────────────────────────

function failureOptions(clause: string, failure: Failure): readonly ConversationOption[] {
  if (failure.ambiguity) {
    return optionsForMention(clause, failure.ambiguity.query, failure.ambiguity.choices);
  }
  return failure.options ?? [];
}

/** Audit defaults for a clause a pre-parser claimed before the verb scan ran. */
function preParserAudit(
  selectedIntentId: string | null,
  score: number | null = null
): ProposalAudit {
  return { selectedIntentId, selectionPath: 'pre_parser', score, resolvedVia: 'exact' };
}

/** The catalog intent of a resolved command, for the audit of a clause a pre-parser claimed. */
function intentIdOf(resolved: Resolved): string | null {
  return 'command' in resolved
    ? (intentsForCommand(resolved.command.kind).at(0)?.id ?? null)
    : null;
}

/** The proposal for one resolved command, or for the reason it could not be resolved. */
function proposalFromResolution(
  clause: string,
  resolved: Resolved,
  state: GameState,
  verbCorrection?: ParsedCopilotProposal['verbCorrection'],
  analysis?: ClauseAnalysis,
  audit?: ProposalAudit
): ParsedCopilotProposal {
  const shared = {
    ...(analysis ? { clauseAnalysis: analysis } : {}),
    audit: audit ?? preParserAudit(analysis?.selectedIntentId ?? null, analysis?.score ?? null),
    entities: analysis?.extracted.entities ?? extractCopilotEntities(clause, state).entities,
  };
  if ('error' in resolved) {
    return {
      command: null,
      clause,
      summary: '',
      rejection: resolved.error,
      note: null,
      options: failureOptions(clause, resolved),
      ...shared,
    };
  }
  const plan = planCopilotCommand(resolved.command, state);
  const resolvedVia = verbCorrection
    ? 'typo'
    : (resolved.resolvedVia ?? shared.audit.resolvedVia ?? 'exact');
  return {
    command: resolved.command,
    clause,
    summary: plan.summary,
    rejection: plan.blocked,
    note: correctionNote(verbCorrection, resolved.note),
    ...(verbCorrection ? { verbCorrection } : {}),
    options: [],
    ...shared,
    audit: { ...shared.audit, resolvedVia },
  };
}

function buildProposal(
  clause: string,
  verb: VerbHit,
  tokens: readonly string[],
  state: GameState,
  analysis: ClauseAnalysis,
  audit: ProposalAudit
): ParsedCopilotProposal {
  const args = tokens.slice(verb.index + verb.length);
  const verbTokens = tokens.slice(verb.index, verb.index + verb.length);
  const resolved = resolveCommand(
    verb.kind,
    args,
    tokens,
    state,
    verb.preferBody,
    analysis.rawTokens,
    verbTokens
  );
  return proposalFromResolution(clause, resolved, state, correctionOf(verb), analysis, audit);
}

/** An onboarding question: read-only, so its plan is shown now and needs no confirmation. */
function onboardingProposal(
  clause: string,
  command: OnboardingCommand,
  state: GameState
): ParsedCopilotProposal {
  const plan = planCopilotCommand(command, state);
  return {
    command,
    clause,
    summary: plan.summary,
    rejection: null,
    note: null,
    entities: extractCopilotEntities(clause, state).entities,
    options: [],
    audit: preParserAudit(null),
  };
}

/** A non-executable reply: the clause is named, nothing is proposed. */
function refusalProposal(
  clause: string,
  reply: string,
  state: GameState,
  analysis?: ClauseAnalysis,
  audit?: ProposalAudit
): ParsedCopilotProposal {
  return {
    command: null,
    clause,
    summary: '',
    rejection: reply,
    note: null,
    entities: analysis?.extracted.entities ?? extractCopilotEntities(clause, state).entities,
    options: [],
    ...(analysis ? { clauseAnalysis: analysis } : {}),
    audit: audit ?? preParserAudit(analysis?.selectedIntentId ?? null, analysis?.score ?? null),
  };
}

/** Classify one clause (one shared analysis) and build its proposal. `null` when no usable verb. */
function parseClause(clause: string, state: GameState): ParsedCopilotProposal | null {
  const { analysis, normalized, classification }: ClauseAnalysisResult = analyzeClause(
    clause,
    state
  );
  const tokens = analysis.tokens;
  const scan = scanVerbs(tokens, entityTokens(analysis.extracted));
  if (scan.hits.length === 0 && scan.ambiguity === null) return null;
  const topCandidate = classification.candidates.at(0);
  const auditFor = (selectionPath: ProposalAudit['selectionPath']): ProposalAudit => ({
    selectedIntentId: classification.selected?.intentId ?? topCandidate?.intentId ?? null,
    selectionPath,
    score: classification.selected?.score ?? topCandidate?.score ?? null,
    resolvedVia: null,
  });
  if (REFUSING_REASONS.has(classification.reason)) {
    return refusalProposal(
      clause.trim(),
      classification.clarification ?? '',
      state,
      analysis,
      auditFor('classifier')
    );
  }
  if (scan.ambiguity !== null) {
    return refusalProposal(
      clause.trim(),
      verbAmbiguityReply(scan.ambiguity),
      state,
      analysis,
      auditFor('verb_fallback')
    );
  }
  // A help ask names its topic after the verb ("help mining"); a negation on it is refused.
  const help = helpCommandForTokens(tokens);
  if (help !== null) {
    const act = normalized.speechAct;
    const helpAudit = preParserAudit('check_help', analysis.score);
    if (act === 'NEGATED_COMMAND' || act === 'SUGGESTION' || act === 'CONDITIONAL') {
      return refusalProposal(
        clause.trim(),
        'Say "help" or "help <topic>" directly.',
        state,
        analysis,
        helpAudit
      );
    }
    return proposalFromResolution(
      clause.trim(),
      { command: help, note: null },
      state,
      undefined,
      analysis,
      helpAudit
    );
  }
  const selectedKind = selectedKindOf(classification);
  const verb = chooseVerb([...scan.hits], selectedKind, isHesitantSpeechAct(normalized.speechAct));
  if (!verb) return null;
  const audit: ProposalAudit = {
    ...auditFor(
      classification.selected && verb.kind === selectedKind ? 'classifier' : 'verb_fallback'
    ),
    resolvedVia: verb.via === 'typo' ? 'typo' : null,
  };
  return buildProposal(clause.trim(), verb, tokens, state, analysis, audit);
}

/**
 * Parse free text into a confirmable proposal. A clause that is a whole-line command
 * (`copilotExactCommands`) is read first. Returns `null` when no clause holds a known command
 * verb or onboarding question. Pure: never touches `state`.
 */
/** The clause a pre-parser claims before the verb scan, or null for the ordinary clause path. */
function preParserProposal(
  clause: string,
  state: GameState,
  contractOrder: ContractListOrder | null
): ParsedCopilotProposal | null {
  const debug = resolveDebugLine(clause);
  if (debug) {
    const audit = preParserAudit(intentIdOf(debug));
    return proposalFromResolution(clause.trim(), debug, state, undefined, undefined, audit);
  }
  const pybot = resolvePybotLine(clause, state);
  if (pybot) {
    const audit = preParserAudit(intentIdOf(pybot));
    return proposalFromResolution(clause.trim(), pybot, state, undefined, undefined, audit);
  }
  const normalized = normalizeCopilotInput(clause);
  if (normalized.timeQuestion) return timeQuestionProposal(clause, state);
  const onboarding = detectOnboardingCommand(clause);
  if (onboarding) return onboardingProposal(clause.trim(), onboarding, state);
  const probeQuestion = resolveProbeQuestion(clause, state);
  if (probeQuestion) return proposalFromResolution(clause.trim(), probeQuestion, state);
  const inspection = resolveInspectionQuestion(clause, state);
  if (inspection) return proposalFromResolution(clause.trim(), inspection, state);
  const located = resolveLocatorQuestion(clause, state);
  if (located) return proposalFromResolution(clause.trim(), located, state);
  const price = resolvePriceQuestion(clause, state);
  if (price) return proposalFromResolution(clause.trim(), price, state);
  const helpCommand = helpCommandForTokens(tokenize(clause));
  const helpAct = normalized.speechAct;
  if (helpCommand !== null && (helpAct === 'COMMAND' || helpAct === 'QUESTION')) {
    return proposalFromResolution(clause.trim(), { command: helpCommand, note: null }, state);
  }
  const loan = loanProposalFor(clause, state);
  if (loan) return loan;
  const contract = contractProposalFor(clause, state, contractOrder);
  if (contract) return contract;
  return null;
}

/**
 * A timing question is answered by the probe templates or refused. No other parser reads it: the
 * onboarding and verb finders would answer a different question from a word in the line ("when
 * can I afford 2 probes" is not "list probes", "what do I do once I am in orbit" is not advice).
 */
function timeQuestionProposal(clause: string, state: GameState): ParsedCopilotProposal {
  const probe = resolveProbeQuestion(clause, state);
  return probe
    ? proposalFromResolution(clause.trim(), probe, state)
    : refusalProposal(clause.trim(), TIME_QUESTION_UNANSWERED, state);
}

export function parseCopilotCommand(
  input: string,
  state: GameState,
  contractOrder: ContractListOrder | null = null
): ParsedCopilotProposal | null {
  const titled = protectContractTitles(input);
  for (const typed of splitOnSentenceBreaks(titled)) {
    const exact = matchExactLine(typed);
    if (exact?.kind === 'command') {
      const intentId = intentsForCommand(exact.command.kind).at(0)?.id ?? null;
      return proposalFromResolution(
        typed.trim(),
        { command: exact.command, note: null },
        state,
        undefined,
        undefined,
        preParserAudit(intentId)
      );
    }
    const clause = exact?.text ?? typed;
    const claimed = preParserProposal(clause, state, contractOrder);
    if (claimed) return claimed;
    const proposal = parseClause(clause, state);
    if (proposal) return proposal;
  }
  return null;
}

/**
 * Read a reply to a pending proposal: `confirm` (yes / y / confirm / ok…),
 * `cancel` (no / n / cancel / abort…) or null when it is neither.
 */
export function parseConfirmation(input: string): 'confirm' | 'cancel' | null {
  const text = tokenize(input.replace(/[.!?;]+/g, ' ')).join(' ');
  if (CONFIRM_WORDS.has(text)) return 'confirm';
  if (CANCEL_WORDS.has(text)) return 'cancel';
  return null;
}
