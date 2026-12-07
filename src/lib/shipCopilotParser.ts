/**
 * Zero-model, deterministic command parser for the Ship Co-Pilot chat.
 *
 * Free text goes through a fixed pipeline — no ML, no randomness, no state change:
 *   1. split into clauses on `. ! ? ;` and newlines; clauses without a known verb are ignored
 *   2. strip greetings, polite filler and the articles `a` / `an` / `the`
 *   3. find the first command verb or alias (longest phrase wins) and take what follows as arguments
 *   4. fuzzy-match arguments, scoped strictly to what the player may know: revealed systems,
 *      the bodies of the current system, and the 118 Periodic Table elements
 *   5. resolve the command to a plan (summary, guard, engine actions) against the game state
 * Every recognized command becomes a proposal the player must confirm before anything runs.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import type { ProbeDirection, ProbeTierId } from '@/engine/probe.types';
import { ELEMENTS } from '@/lib/elements';
import { matchTarget, type MatchCandidate, type MatchResult } from './copilotMatch';
import { COPILOT_EXAMPLES } from './copilotInfoPlanner';
import { planCopilotCommand } from './copilotPlanner';
import type { CopilotCommand } from './copilotTypes';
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
  VERBS,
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
}

type VerbKind = CopilotCommand['kind'];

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

interface VerbHit {
  readonly kind: VerbKind;
  readonly index: number;
  readonly length: number;
}

function matchesAt(tokens: readonly string[], phrase: readonly string[], index: number): boolean {
  return phrase.every((word, offset) => tokens[index + offset] === word);
}

function findVerb(tokens: readonly string[]): VerbHit | null {
  for (let index = 0; index < tokens.length; index++) {
    const verb = VERBS.find((candidate) => matchesAt(tokens, candidate.tokens, index));
    if (verb) return { kind: verb.kind, index, length: verb.tokens.length };
  }
  return null;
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

type Resolved = { readonly command: CopilotCommand } | { readonly error: string };

function systemCandidates(state: GameState): MatchCandidate<string>[] {
  return state.revealedNodeIds.map((id) => ({
    value: id,
    keys: [id, state.universeNodes[id]?.name ?? id],
  }));
}

function bodyCandidates(state: GameState): MatchCandidate<string>[] {
  return (state.universeBodies[state.currentLocationId] ?? []).map((body) => ({
    value: body.id,
    keys: [body.id, body.name],
  }));
}

function elementCandidates(): MatchCandidate<string>[] {
  return ELEMENTS.map((element) => ({
    value: element.symbol,
    keys: [element.symbol, element.name],
  }));
}

function listNames(names: readonly string[]): string {
  const shown = names.slice(0, 8).join(', ');
  return names.length > 8 ? `${shown}, …` : shown;
}

/** Match `query`; on failure explain what was ambiguous or what is in scope. */
function resolveTarget(
  query: string,
  candidates: readonly MatchCandidate<string>[],
  noun: string,
  nameOf: (value: string) => string
): { readonly value: string } | { readonly error: string } {
  const result: MatchResult<string> = matchTarget(query, candidates);
  if (result.status === 'match') return { value: result.value };
  if (result.status === 'ambiguous') {
    const names = result.values.map(nameOf);
    return { error: `"${query}" matches several ${noun}s: ${listNames(names)}. Which one?` };
  }
  const known = listNames(candidates.map((candidate) => nameOf(candidate.value)));
  return { error: `I couldn't find a ${noun} matching "${query}". I know: ${known}.` };
}

function resolveSystemCommand(
  kind: 'select' | 'deselect' | 'info',
  args: readonly string[],
  state: GameState
): Resolved {
  const query = targetText(args);
  if (query === '') {
    if (kind === 'deselect') return { command: { kind: 'undo' } };
    if (kind === 'info') return { command: { kind, systemId: state.currentLocationId } };
    return { error: 'Which system? For example: "select <system>".' };
  }
  const target = resolveTarget(
    query,
    systemCandidates(state),
    'known system',
    (id) => state.universeNodes[id]?.name ?? id
  );
  return 'error' in target ? target : { command: { kind, systemId: target.value } };
}

function resolveOrbit(args: readonly string[], state: GameState): Resolved {
  const query = targetText(args);
  const candidates = bodyCandidates(state);
  const nameOf = (id: string) => candidates.find((c) => c.value === id)?.keys[1] ?? id;
  if (query === '') {
    return {
      error: `Which body? Bodies here: ${listNames(candidates.map((c) => nameOf(c.value)))}.`,
    };
  }
  const target = resolveTarget(query, candidates, 'body in this system', nameOf);
  return 'error' in target ? target : { command: { kind: 'orbit', bodyId: target.value } };
}

function resolveElement(query: string): { readonly value: string } | { readonly error: string } {
  if (query === '') return { error: 'Which element? Use a name or symbol, e.g. "iron" or "Fe".' };
  const nameOf = (symbol: string) => ELEMENTS.find((e) => e.symbol === symbol)?.name ?? symbol;
  return resolveTarget(query, elementCandidates(), 'element', nameOf);
}

function resolveMine(args: readonly string[]): Resolved {
  const target = resolveElement(targetText(args, true));
  return 'error' in target ? target : { command: { kind: 'mine', symbol: target.value } };
}

function resolveTrade(kind: 'buy' | 'sell', args: readonly string[]): Resolved {
  const quantityToken = args.find((token) => /^\d+$/.test(token));
  const quantity = quantityToken === undefined ? 1 : parseInt(quantityToken, 10);
  if (quantity < 1 || quantity > MAX_TRADE_QUANTITY) {
    return { error: `Quantity must be between 1 and ${MAX_TRADE_QUANTITY}.` };
  }
  const words = args.filter((token) => token !== quantityToken);
  const target = resolveElement(targetText(words, true));
  return 'error' in target ? target : { command: { kind, symbol: target.value, quantity } };
}

function resolveProbe(args: readonly string[]): Resolved {
  const tierId = args.find((token) => PROBE_TIERS.has(token)) as ProbeTierId | undefined;
  const direction = args
    .map((token) => DIRECTION_WORDS[token])
    .find((value): value is ProbeDirection => value !== undefined);
  if (!tierId || !direction) {
    return {
      error:
        'Say which probe and heading, e.g. "probe recon NE". Probes: recon, survey. Headings: N, NE, E, SE, S, SW, W, NW.',
    };
  }
  return { command: { kind: 'probe', tierId, direction } };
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
  if (kind === 'buy' || kind === 'sell') return resolveTrade(kind, args);
  // "launch a recon probe east": the tier may come before the verb word `probe`.
  if (kind === 'probe') return resolveProbe(clauseTokens);
  if (kind === 'export') {
    return { command: { kind: args.some((a) => FILE_FLAGS.has(a)) ? 'export_file' : 'export' } };
  }
  return { command: { kind } as CopilotCommand };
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
    return { command: null, clause, summary: '', rejection: resolved.error };
  }
  const plan = planCopilotCommand(resolved.command, state);
  return { command: resolved.command, clause, summary: plan.summary, rejection: plan.blocked };
}

/**
 * Parse free text into a confirmable proposal. Returns `null` when no clause holds a
 * known command verb. Pure: never touches `state`.
 */
export function parseCopilotCommand(input: string, state: GameState): ParsedCopilotProposal | null {
  for (const clause of input.split(SENTENCE_SPLIT)) {
    const tokens = tokenize(clause);
    const verb = findVerb(tokens);
    if (verb) return buildProposal(clause.trim(), verb, tokens, state);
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

/** Friendly reply for input that holds no command: valid examples, no state change. */
export function copilotFallbackText(): string {
  const examples = COPILOT_EXAMPLES.map((example) => `• ${example}`);
  return ["Sorry, I didn't catch a command. Try one of these:", ...examples].join('\n');
}
