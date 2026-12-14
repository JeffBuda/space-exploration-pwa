/**
 * Follow-up references for the Ship Co-Pilot: "it", "there", "that", "again", "the second
 * one" and "the other one". A reference becomes explicit words only when exactly one live
 * antecedent fits. Any other reference becomes a question, never a guess.
 *
 * Pure. The rewritten text still goes through the normal parser and planners, which check
 * it against the live state, so a reference can never reach a hidden entity or skip a guard.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { lookup } from '@/lib/records';
import { extractCopilotEntities } from './copilotEntityExtractor';
import {
  isReferableType,
  liveContractClarification,
  liveEntities,
  liveOptions,
  type ConversationContext,
  type ConversationEntity,
} from './copilotConversation';
import { type ContractClarificationDraft } from './copilotContractIntents';
import { contractClarificationText, pickContractsByName } from './copilotContractSelector';
import { availableContracts } from './copilotContractBoard';
import { contractOrderLabel } from './contractView';
import { countdownText, systemNameOf } from './copilotPlanSupport';

export type ReferenceOutcome =
  | { readonly kind: 'literal' }
  | {
      readonly kind: 'rewritten';
      readonly text: string;
      /** What the Co-Pilot says it took the reference to mean, shown before the reply. */
      readonly echo: string;
      /** True when the rewrite picks from the option list, which then stays current. */
      readonly keepsOptions: boolean;
    }
  | { readonly kind: 'clarify'; readonly question: string };

type Pronoun = 'it' | 'there';

interface PronounHit {
  readonly pronoun: Pronoun;
  readonly start: number;
  readonly end: number;
}

const THAT_PHRASE = /^(?:(?:do|run|use|go with|go ahead with) )?that(?: one)?$/;
const AGAIN_PHRASE = /^(?:(?:do|say|run) )?(?:(?:it|that|this) )?again$/;
const ORDINAL_PHRASE = /^(?:the )?(first|second|third|fourth) one$/;
const OTHER_PHRASE = /^(?:the )?other one$/;
const ORDINAL_INDEX: Readonly<Record<string, number>> = {
  first: 0,
  second: 1,
  third: 2,
  fourth: 3,
};
const WORD = /[a-z'’]+/gi;
/** Phrases that name the active trip's destination rather than a system by name. */
const DESTINATION_PHRASE =
  /\b(?:our destination|the destination|where we['’]?re going|where we are going|where are we going)\b/gi;

/** The system the ship is flying to (or will fly to first), when the player may know it. */
export function activeDestinationEntity(state: GameState): ConversationEntity | null {
  const id = state.activeHop?.toNodeId ?? state.activeRoute[0];
  if (!state.revealedNodeIds.includes(id)) return null;
  const node = lookup(state.universeNodes, id);
  return node === undefined ? null : { id, type: 'system', label: node.name };
}

const ETA_PHRASE = /\bhow (?:long|much longer|far)|time until|how long until|eta\b/i;
const THERE_OR_DESTINATION =
  /\bthere\b|our destination|the destination|we['’]?re going|we are going|get to|arrive/i;
/** True when a line asks where the active trip ends or how long it has left. */
export function isDestinationQuestion(input: string): boolean {
  const phrase = phraseOf(input);
  if (
    /^(?:i mean|mean|yes)?\s*(?:our|the)?\s*destination$/.test(phrase) ||
    /^(?:i mean|mean|yes)?\s*(?:our|the)?\s*(?:trip|route|destination)$/.test(phrase)
  ) {
    return true;
  }
  if (ETA_PHRASE.test(phrase) && THERE_OR_DESTINATION.test(input)) return true;
  if (/\bwhere (?:we'?re|we are|are we) going\b/i.test(input)) return true;
  if (
    /\b(?:our|the) destination\b/i.test(input) &&
    /^(?:i mean\s+)?(?:where|what|how)\b/i.test(phrase)
  ) {
    return true;
  }
  return /\bi mean (?:our|the) (?:destination|trip|route)\b/i.test(input);
}

/** Where the active trip is headed, and — mid-hop — how long it has left. Null with no trip. */
export function destinationReplyText(state: GameState): string | null {
  const destination = activeDestinationEntity(state);
  if (destination === null) return null;
  const hop = state.activeHop;
  if (hop !== null) {
    return `We're headed to ${destination.label}. In transit from ${systemNameOf(state, hop.fromNodeId)} — about ${countdownText(hop.remainingSeconds)} left (${Math.ceil(hop.remainingSeconds)}s).`;
  }
  const route = state.activeRoute.map((id) => systemNameOf(state, id)).join(' → ');
  return `Our destination is ${destination.label}.Plotted route: ${systemNameOf(state, state.currentLocationId)} → ${route}. Say "warp" to fly the first hop.`;
}

/** Every "our destination" / "where we're going" mention in a line, as replaceable spans. */
export function destinationHits(
  input: string
): readonly { start: number; end: number; text: string }[] {
  return [...input.matchAll(DESTINATION_PHRASE)].map((match) => ({
    start: match.index,
    end: match.index + match[0].length,
    text: match[0],
  }));
}
/** A "there" that opens an existence question ("is there a spaceport") is not a place. */
const EXISTENTIAL_FOLLOWERS: ReadonlySet<string> = new Set([
  'a',
  'an',
  'any',
  'some',
  'no',
  'is',
  'are',
  'was',
  'were',
  'be',
  'will',
  'must',
  'enough',
]);
const GREETING_LEADS: ReadonlySet<string> = new Set(['hi', 'hello', 'hey', 'greetings']);

function clarify(question: string): ReferenceOutcome {
  return { kind: 'clarify', question };
}

function rewritten(text: string, echo: string, keepsOptions = false): ReferenceOutcome {
  return { kind: 'rewritten', text, echo, keepsOptions };
}

function listOr(labels: readonly string[]): string {
  if (labels.length <= 1) return labels.join('');
  return `${labels.slice(0, -1).join(', ')} or ${labels[labels.length - 1]}`;
}

function phraseOf(input: string): string {
  return input
    .toLowerCase()
    .replace(/[.!?,]/g, ' ')
    .replace(/\bplease\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Resolve the references in one player line against the memory and the live state. */
export function resolveConversationReferences(
  input: string,
  context: ConversationContext,
  pendingSummary: string | null,
  state: GameState
): ReferenceOutcome {
  const phrase = phraseOf(input);
  if (THAT_PHRASE.test(phrase)) return thatReference(pendingSummary);
  if (AGAIN_PHRASE.test(phrase)) return againReference(context);
  const ordinal = ORDINAL_PHRASE.exec(phrase);
  if (ordinal) return ordinalReference(ordinal[1], context, state);
  if (OTHER_PHRASE.test(phrase)) return otherReference(context, state);
  const contractPick = contractPickReference(input, phrase, context, state);
  if (contractPick) return contractPick;
  return pronounReference(input, context, state);
}

/** "that" never confirms. It names the pending proposal, which still needs a yes. */
function thatReference(pendingSummary: string | null): ReferenceOutcome {
  if (pendingSummary === null) {
    return clarify('I have no pending proposal for “that”. Tell me the command you want.');
  }
  return clarify(`To run **${pendingSummary}**, say yes. To drop it, say no.`);
}

/** "again" repeats a read-only query. It never repeats a change on its own. */
function againReference(context: ConversationContext): ReferenceOutcome {
  const last = context.lastTurn;
  if (last === null) return clarify('There is nothing to repeat yet.');
  if (last.kind === 'change') {
    return clarify(
      "I won't repeat a change on my own. Type the command again and I'll propose it."
    );
  }
  return rewritten(last.text, `I took “again” to mean “${last.text}”.`);
}

function noListReply(): ReferenceOutcome {
  return clarify("I don't have a list to pick from. Name the one you want.");
}

function ordinalReference(
  word: string,
  context: ConversationContext,
  state: GameState
): ReferenceOutcome {
  const options = liveOptions(context, state);
  if (options.length === 0) return noListReply();
  const index = lookup(ORDINAL_INDEX, word) ?? -1;
  const option = index >= 0 && index < options.length ? options[index] : undefined;
  if (option === undefined) {
    return clarify(`My last list has only ${options.length}, so there is no ${word} one.`);
  }
  return rewritten(option.rewrite, `I took “the ${word} one” to mean ${option.label}.`, true);
}

/** "the other one" is clear only for a two-option list with one of its options already named. */
function otherReference(context: ConversationContext, state: GameState): ReferenceOutcome {
  const options = liveOptions(context, state);
  if (options.length === 0) return clarify("I don't have a list of options right now.");
  if (options.length === 1) return clarify('My last list has no other option.');
  const labels = options.map((option) => option.label);
  if (options.length > 2) return clarify(`Which one? I can choose from ${listOr(labels)}.`);
  const anchor = liveEntities(context, state).find((entity) =>
    options.some((option) => option.id === entity.id)
  );
  const other = anchor && options.find((option) => option.id !== anchor.id);
  if (!other) return clarify(`Which one? ${listOr(labels)}?`);
  return rewritten(other.rewrite, `I took “the other one” to mean ${other.label}.`, true);
}

const CONTRACT_VERB: Readonly<Record<ContractClarificationDraft['action'], string>> = {
  accept: 'accept contract',
  complete: 'complete contract',
  info: 'inspect contract',
};

function contractPool(action: ContractClarificationDraft['action'], state: GameState) {
  return action === 'complete' ? state.activeContracts : availableContracts(state);
}

/**
 * A bare reply to "which contract?": a number, or a destination / passenger /
 * element name matching exactly one candidate. Anything else keeps literal
 * handling, and a miss re-asks with the same numbered list.
 */
function contractPickReference(
  input: string,
  phrase: string,
  context: ConversationContext,
  state: GameState
): ReferenceOutcome | null {
  const clarification = liveContractClarification(context, state);
  const digit = /^#?(\d+)$/.exec(phrase);
  if (clarification === null) return null;
  const pool = contractPool(clarification.action, state);
  const candidates = clarification.ids.flatMap((id) => pool.find((c) => c.id === id) ?? []);
  if (candidates.length === 0) return clarify(contractClarificationText(clarification, state));
  let picked: (typeof candidates)[number] | undefined;
  if (digit) {
    picked = candidates.at(Number.parseInt(digit[1], 10) - 1);
  } else {
    const words = phrase.split(/\s+/).filter((w) => w.length > 0);
    const named = pickContractsByName(words, candidates, state);
    if (named.length > 1) return clarify(contractClarificationText(clarification, state));
    picked = named.at(0);
  }
  if (picked === undefined) return clarify(contractClarificationText(clarification, state));
  const label = `${contractOrderLabel(picked)} to ${systemNameOf(state, picked.destinationSystemId)}`;
  return rewritten(
    `${CONTRACT_VERB[clarification.action]} ${picked.id}`,
    `I took “${input.trim()}” to mean ${label}.`
  );
}

interface Word {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

function wordAt(words: readonly Word[], index: number): string | undefined {
  return index >= 0 && index < words.length ? words[index].text : undefined;
}

function pronounOf(words: readonly Word[], index: number): Pronoun | null {
  const word = words[index].text;
  if (word === 'it') return 'it';
  if (word !== 'there') return null;
  const previous = wordAt(words, index - 1);
  const next = wordAt(words, index + 1);
  if (previous !== undefined && GREETING_LEADS.has(previous)) return null;
  if (next !== undefined && EXISTENTIAL_FOLLOWERS.has(next)) return null;
  return 'there';
}

function wordsOf(input: string): Word[] {
  return [...input.matchAll(WORD)].map((match) => {
    const { index } = match;
    return { text: match[0].toLowerCase(), start: index, end: index + match[0].length };
  });
}

function pronounHits(input: string): PronounHit[] {
  const words = wordsOf(input);
  return words.flatMap((word, index) => {
    const pronoun = pronounOf(words, index);
    return pronoun === null ? [] : [{ pronoun, start: word.start, end: word.end }];
  });
}

/** A line that names a target outright needs no antecedent: the new target wins. */
function namesTarget(input: string, state: GameState): boolean {
  return extractCopilotEntities(input, state).entities.some((entity) =>
    isReferableType(entity.type)
  );
}

function distinctById(entities: readonly ConversationEntity[]): ConversationEntity[] {
  const byId = new Map<string, ConversationEntity>();
  for (const entity of entities) {
    if (!byId.has(entity.id)) byId.set(entity.id, entity);
  }
  return [...byId.values()];
}

function antecedentsFor(
  pronoun: Pronoun,
  context: ConversationContext,
  state: GameState
): ConversationEntity[] {
  const live = liveEntities(context, state);
  return distinctById(live.filter((entity) => pronoun === 'it' || entity.type !== 'element'));
}

function missingAntecedent(pronoun: Pronoun): string {
  if (pronoun === 'it') return 'What does “it” refer to? Name the system or body.';
  return 'Which place do you mean by “there”? Name the system or body.';
}

function replaceSpans(input: string, spans: readonly { hit: PronounHit; label: string }[]): string {
  let text = input;
  for (const { hit, label } of [...spans].reverse()) {
    text = text.slice(0, hit.start) + label + text.slice(hit.end);
  }
  return text;
}

function pronounReference(
  input: string,
  context: ConversationContext,
  state: GameState
): ReferenceOutcome {
  const destination = activeDestinationEntity(state);
  const destHits: PronounHit[] = destinationHits(input).map((hit) => ({
    pronoun: 'there',
    start: hit.start,
    end: hit.end,
  }));
  const hits = [...pronounHits(input), ...destHits].sort((a, b) => a.start - b.start);
  if (hits.length === 0 || namesTarget(input, state)) return { kind: 'literal' };
  const spans: { hit: PronounHit; label: string }[] = [];
  for (const hit of hits) {
    const isDestinationPhrase = destHits.some(
      (dest) => dest.start === hit.start && dest.end === hit.end
    );
    let antecedents = antecedentsFor(hit.pronoun, context, state);
    // In transit (or with a plotted route) "there" and destination phrases have one
    // live meaning: the system being flown to. It outranks remembered places.
    if (isDestinationPhrase || (hit.pronoun === 'there' && antecedents.length === 0)) {
      if (destination !== null) antecedents = [destination];
    } else if (hit.pronoun === 'there' && state.activeHop !== null && destination !== null) {
      antecedents = [destination];
    }
    if (antecedents.length === 0) {
      return clarify(
        isDestinationPhrase
          ? 'Which destination do you mean? Name the system, or plot a route first.'
          : missingAntecedent(hit.pronoun)
      );
    }
    if (antecedents.length > 1) {
      return clarify(`Do you mean ${listOr(antecedents.map((entity) => entity.label))}?`);
    }
    spans.push({ hit, label: antecedents[0].label });
  }
  const echo = spans
    .map(({ hit, label }) => `I took “${input.slice(hit.start, hit.end)}” to mean ${label}.`)
    .join(' ');
  return rewritten(replaceSpans(input, spans), echo);
}
