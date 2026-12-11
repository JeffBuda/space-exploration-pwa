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
 * Every command that changes the ship becomes a proposal the player must confirm before
 * anything runs. Onboarding questions are read-only and reply at once.
 */
import { lookup } from '@/lib/records';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { ProbeDirection, ProbeTierId } from '@/engine/probe.types';
import { matchTarget, type MatchCandidate, type MatchResult } from './copilotMatch';
import { isReferencePhrase, UNCLEAR_REFERENCE_TEXT } from './copilotFallbacks';
import { planCopilotCommand } from './copilotPlanner';
import type { CopilotCommand, OnboardingCommand } from './copilotTypes';
import { detectOnboardingCommand } from './copilotOnboardingIntents';
import { extractCopilotEntities, type ExtractedEntity } from './copilotEntityExtractor';
import { intentOfId } from './copilotIntentCatalog';
import {
  classifyCopilotIntent,
  isHesitantSpeechAct,
  type IntentClassification,
} from './copilotIntentClassifier';
import { normalizeCopilotInput } from './copilotNormalization';
import {
  optionsForMention,
  type ConversationOption,
  type MentionChoice,
  type ReferableType,
} from './copilotConversation';
import {
  bodyCandidates,
  elementCandidates,
  listNames,
  matchInScopes,
  systemCandidates,
} from './copilotTargetScope';
import { chooseVerb, verbHits, type VerbHit, type VerbKind } from './copilotVerbSelection';
import {
  ARGUMENT_NOISE,
  CANCEL_WORDS,
  CONFIRM_WORDS,
  DIRECTION_WORDS,
  FILE_FLAGS,
  FILLER_PHRASES,
  MAX_TRADE_QUANTITY,
  NOISE_TOKENS,
  PROBE_TIERS,
  PROBE_WORDS,
  WAIT_UNIT_SECONDS,
} from './copilotVocabulary';

/** A recognized command (or a recognized verb whose argument failed) awaiting confirmation. */
export interface ParsedCopilotProposal {
  /** The resolved command; null when the verb was found but its target could not be resolved. */
  readonly command: CopilotCommand | null;
  /** The clause of the input the command was found in. */
  readonly clause: string;
  /** Human-readable interpretation the player is asked to confirm. Empty when `command` is null. */
  readonly summary: string;
  /** Why the command cannot run right now (unknown target, wrong phase, not enough Energy…). */
  readonly rejection: string | null;
  /** Lightweight auto-correction note when a typo was matched to a known name, else null. */
  readonly note: string | null;
  /** Entities extracted from the clause, independent of where the verb sits. */
  readonly entities: readonly ExtractedEntity[];
  /** The choices of a name that matched several targets, each one re-running this clause. */
  readonly options: readonly ConversationOption[];
}

/** A name that matched several targets: the query, and the targets it could mean. */
interface Ambiguity {
  readonly query: string;
  readonly choices: readonly MentionChoice[];
}

/** A failed resolution: the reply to show, plus the choices when the name was ambiguous. */
interface Failure {
  readonly error: string;
  readonly ambiguity?: Ambiguity;
}

const SENTENCE_SPLIT = /[.!?;\n]+/;

// ── Tokenizing ───────────────────────────────────────────────────────────────

function stripPhrases(text: string): string {
  return FILLER_PHRASES.reduce(
    (current, phrase) => current.split(` ${phrase} `).join(' '),
    ` ${text} `
  );
}

/** Lower-case word tokens with filler, greetings and articles removed (hyphens are kept). */
function tokenize(clause: string): string[] {
  const text = clause.toLowerCase().replace(/[“”"'`,:()]/g, ' ');
  return stripPhrases(text)
    .split(/\s+/)
    .filter((token) => token.length > 0 && !NOISE_TOKENS.has(token));
}

function selectedKindOf(classification: IntentClassification): VerbKind | null {
  if (classification.selected === null) return null;
  return intentOfId(classification.selected.intentId)?.commandKind ?? null;
}

/**
 * The target words of an argument list. With `keepIfEmpty`, a list made only of noise words
 * is kept as typed, so the symbols `In` and `At` still resolve to Indium and Astatine.
 */
function targetText(args: readonly string[], keepIfEmpty = false): string {
  const kept = args.filter((token) => !ARGUMENT_NOISE.has(token));
  return (kept.length === 0 && keepIfEmpty ? args : kept).join(' ');
}

// ── Argument resolution ──────────────────────────────────────────────────────

/** A resolved command, plus the auto-correction note when a typo was matched. */
interface Resolution {
  readonly command: CopilotCommand;
  readonly note: string | null;
}

type Resolved = Resolution | Failure;

/** A matched target id, plus its auto-correction note. */
type Target = { readonly value: string; readonly note: string | null } | Failure;

/** Wording of one kind of target: the list heading, the ambiguity and the "not found" reply. */
interface TargetLabels {
  readonly plural: string;
  readonly entityType: ReferableType;
  readonly missing: (query: string, known: string) => string;
}

const SYSTEM_LABELS: TargetLabels = {
  plural: 'known systems',
  entityType: 'system',
  missing: (query, known) => `“${query}” isn't on my known charts. I know: ${known}.`,
};

const BODY_LABELS: TargetLabels = {
  plural: 'known bodies',
  entityType: 'body',
  missing: (query, known) =>
    `I couldn't find a known body matching “${query}”. Bodies here: ${known}.`,
};

const ELEMENT_LABELS: TargetLabels = {
  plural: 'elements',
  entityType: 'element',
  missing: (query) => `I couldn't find an element matching “${query}”.`,
};

/** Turn a match into a target id, a clarifying question, or a "not on my charts" reply. */
function interpretMatch(
  query: string,
  result: MatchResult<string>,
  labels: TargetLabels,
  known: readonly string[],
  nameOf: (value: string) => string
): Target {
  if (result.status === 'match') {
    const note =
      result.via === 'typo' ? `I took “${query}” to mean ${nameOf(result.value)}.` : null;
    return { value: result.value, note };
  }
  if (result.status === 'ambiguous') {
    const names = result.values.map(nameOf);
    const choices = result.values.map((id) => ({ id, label: nameOf(id), type: labels.entityType }));
    return {
      error: `“${query}” matches several ${labels.plural}: ${listNames(names)}. Which one?`,
      ambiguity: { query, choices },
    };
  }
  if (isReferencePhrase(query)) return { error: UNCLEAR_REFERENCE_TEXT };
  return { error: labels.missing(query, listNames(known)) };
}

/** Match `query` against one candidate list and interpret the result. */
function resolveTarget(
  query: string,
  candidates: readonly MatchCandidate<string>[],
  labels: TargetLabels
): Target {
  const nameOf = (value: string) => candidates.find((c) => c.value === value)?.keys[1] ?? value;
  const known = candidates.map((candidate) => nameOf(candidate.value));
  return interpretMatch(query, matchTarget(query, candidates), labels, known, nameOf);
}

function resolveSystemCommand(
  kind: 'select' | 'deselect' | 'info',
  args: readonly string[],
  state: GameState
): Resolved {
  const query = targetText(args);
  if (query === '') {
    if (kind === 'deselect') return { command: { kind: 'undo' }, note: null };
    if (kind === 'info')
      return { command: { kind, systemId: state.currentLocationId }, note: null };
    return { error: 'Which system? For example: "select <system>".' };
  }
  const target = resolveTarget(query, systemCandidates(state), SYSTEM_LABELS);
  return 'error' in target
    ? target
    : { command: { kind, systemId: target.value }, note: target.note };
}

/**
 * `orbit <body>`: the ship's own system is searched first, then the other revealed systems,
 * so an unrevealed body can never be matched. A body elsewhere is resolved and the flight
 * planner explains where it is.
 */
function resolveOrbit(args: readonly string[], state: GameState): Resolved {
  const query = targetText(args);
  const here = bodyCandidates([state.currentLocationId], state);
  if (query === '') {
    const names = here.map((candidate) => candidate.keys[1]);
    return { error: `Which body? Bodies here: ${listNames(names)}.` };
  }
  const elsewhere = bodyCandidates(
    state.revealedNodeIds.filter((id) => id !== state.currentLocationId),
    state
  );
  const everyone = [...here, ...elsewhere];
  const nameOf = (id: string) => everyone.find((c) => c.value === id)?.keys[1] ?? id;
  const result = matchInScopes(query, [here, elsewhere]);
  const target = interpretMatch(
    query,
    result,
    BODY_LABELS,
    here.map((c) => nameOf(c.value)),
    nameOf
  );
  return 'error' in target
    ? target
    : { command: { kind: 'orbit', bodyId: target.value }, note: target.note };
}

function resolveElement(query: string): Target {
  if (query === '') return { error: 'Which element? Use a name or symbol, e.g. "iron" or "Fe".' };
  return resolveTarget(query, elementCandidates(), ELEMENT_LABELS);
}

function resolveMine(args: readonly string[]): Resolved {
  const target = resolveElement(targetText(args, true));
  return 'error' in target
    ? target
    : { command: { kind: 'mine', symbol: target.value }, note: target.note };
}

/** "buy 2 recon probes": probes are bought like elements but resolve to a tier, not a symbol. */
function resolveProbePurchase(
  kind: 'buy' | 'sell',
  tierId: ProbeTierId | undefined,
  quantity: number
): Resolved {
  if (kind === 'sell') return { error: 'Probes cannot be sold back to the port.' };
  if (!tierId) return { error: 'Which probe? Recon or Survey, e.g. "buy 2 recon probes".' };
  return { command: { kind: 'buy_probe', tierId, quantity }, note: null };
}

function resolveTrade(kind: 'buy' | 'sell', args: readonly string[]): Resolved {
  const quantityToken = args.find((token) => /^\d+$/.test(token));
  const quantity = quantityToken === undefined ? 1 : Number.parseInt(quantityToken, 10);
  if (quantity < 1 || quantity > MAX_TRADE_QUANTITY) {
    return { error: `Quantity must be between 1 and ${MAX_TRADE_QUANTITY}.` };
  }
  const words = args.filter((token) => token !== quantityToken);
  const tierId = words.find((token) => PROBE_TIERS.has(token)) as ProbeTierId | undefined;
  if (tierId || words.some((token) => PROBE_WORDS.has(token))) {
    return resolveProbePurchase(kind, tierId, quantity);
  }
  const target = resolveElement(targetText(words, true));
  return 'error' in target
    ? target
    : { command: { kind, symbol: target.value, quantity }, note: target.note };
}

function resolveProbe(args: readonly string[]): Resolved {
  const tierId = args.find((token) => PROBE_TIERS.has(token)) as ProbeTierId | undefined;
  const direction = args
    .map((token) => lookup(DIRECTION_WORDS, token))
    .find((value): value is ProbeDirection => value !== undefined);
  if (!tierId || !direction) {
    return {
      error:
        'Say which probe and heading, e.g. "probe recon NE". Probes: recon, survey. Headings: N, NE, E, SE, S, SW, W, NW.',
    };
  }
  return { command: { kind: 'probe', tierId, direction }, note: null };
}

/** "wait 3 minutes": a bare number is seconds; a unit token (or `30s`/`3m`) scales it. */
function resolveWait(args: readonly string[]): Resolved {
  const at = args.findIndex((token) => /^\d+[sm]?$/.test(token));
  if (at < 0) return { command: { kind: 'wait' }, note: null };
  const unit = lookup(WAIT_UNIT_SECONDS, args[at + 1] ?? '') ?? (args[at].endsWith('m') ? 60 : 1);
  const seconds = Number.parseInt(args[at], 10) * unit;
  return seconds > 0
    ? { command: { kind: 'wait', seconds }, note: null }
    : { error: 'How long should I wait? For example: "wait 30 seconds".' };
}

function resolveCommand(
  kind: VerbKind,
  args: readonly string[],
  clauseTokens: readonly string[],
  state: GameState
): Resolved {
  if (kind === 'select' || kind === 'deselect' || kind === 'info') {
    return resolveSystemCommand(kind, args, state);
  }
  if (kind === 'orbit') return resolveOrbit(args, state);
  if (kind === 'mine') return resolveMine(args);
  if (kind === 'wait') return resolveWait(args);
  if (kind === 'buy' || kind === 'sell') return resolveTrade(kind, args);
  // "launch a recon probe east": the tier may come before the verb word `probe`.
  if (kind === 'probe') return resolveProbe(clauseTokens);
  if (kind === 'export') {
    const command = args.some((a) => FILE_FLAGS.has(a)) ? 'export_file' : 'export';
    return { command: { kind: command }, note: null };
  }
  return { command: { kind } as CopilotCommand, note: null };
}

// ── Public API ───────────────────────────────────────────────────────────────

function buildProposal(
  clause: string,
  verb: VerbHit,
  tokens: readonly string[],
  state: GameState
): ParsedCopilotProposal {
  const args = tokens.slice(verb.index + verb.length);
  const resolved = resolveCommand(verb.kind, args, tokens, state);
  if ('error' in resolved) {
    return {
      command: null,
      clause,
      summary: '',
      rejection: resolved.error,
      note: null,
      entities: [],
      options: resolved.ambiguity
        ? optionsForMention(clause, resolved.ambiguity.query, resolved.ambiguity.choices)
        : [],
    };
  }
  const plan = planCopilotCommand(resolved.command, state);
  return {
    command: resolved.command,
    clause,
    summary: plan.summary,
    rejection: plan.blocked,
    note: resolved.note,
    entities: extractCopilotEntities(clause, state).entities,
    options: [],
  };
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
  };
}

/** A non-executable reply: the clause is named, nothing is proposed. */
function refusalProposal(clause: string, reply: string, state: GameState): ParsedCopilotProposal {
  return {
    command: null,
    clause,
    summary: '',
    rejection: reply,
    note: null,
    entities: extractCopilotEntities(clause, state).entities,
    options: [],
  };
}

/** Classify one clause and build its proposal. `null` when the clause holds no usable verb. */
function parseClause(clause: string, state: GameState): ParsedCopilotProposal | null {
  const tokens = tokenize(clause);
  const hits = verbHits(tokens);
  if (hits.length === 0) return null;
  const normalized = normalizeCopilotInput(clause);
  const extracted = extractCopilotEntities(normalized.normalized, state);
  const classification = classifyCopilotIntent(normalized, extracted, state);
  if (classification.reason === 'unsafe_speech_act' || classification.reason === 'ambiguous') {
    return refusalProposal(clause.trim(), classification.clarification ?? '', state);
  }
  const verb = chooseVerb(
    hits,
    selectedKindOf(classification),
    isHesitantSpeechAct(normalized.speechAct)
  );
  return verb ? buildProposal(clause.trim(), verb, tokens, state) : null;
}

/**
 * Parse free text into a confirmable proposal. Returns `null` when no clause holds a
 * known command verb or onboarding question. Pure: never touches `state`.
 */
export function parseCopilotCommand(input: string, state: GameState): ParsedCopilotProposal | null {
  for (const clause of input.split(SENTENCE_SPLIT)) {
    const onboarding = detectOnboardingCommand(clause);
    if (onboarding) return onboardingProposal(clause.trim(), onboarding, state);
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
