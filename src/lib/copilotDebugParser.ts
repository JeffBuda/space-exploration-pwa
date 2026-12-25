/**
 * `debug` lines for the Ship Co-Pilot: "debug freighters", "debug colonies", "debug find iron",
 * "debug move to Kepler-186", "debug move Luna in Sol". A line is claimed only when `debug` is its
 * first word, so no other sentence reads differently. These are tester tools: unlike every other
 * command they resolve names against the whole sector, not just what the ship has revealed. Pure.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { lookup } from '@/lib/records';
import { placeLabel } from './copilotDebugPlaces';
import { matchTarget, type MatchCandidate, type MatchResult } from './copilotMatch';
import type { Resolved } from './copilotResolution';
import { elementCandidates, listNames } from './copilotTargetScope';
import type { DebugCommand } from './copilotDebugTypes';

const DEBUG_LINE = /^\s*debug(?:\s|$)/i;

const MOVE_WORDS: ReadonlySet<string> = new Set(['move', 'teleport', 'tp', 'goto', 'go']);
const MOVE_NOISE: ReadonlySet<string> = new Set([
  'player',
  'ship',
  'me',
  'my',
  'to',
  'the',
  'location',
  'position',
  'into',
]);
const LOCATOR_WORDS: ReadonlySet<string> = new Set(['in', 'at']);
const HELP_WORDS: ReadonlySet<string> = new Set(['help', 'commands']);
const FREIGHTER_WORDS: ReadonlySet<string> = new Set([
  'freighters',
  'freighter',
  'bots',
  'bot',
  'npcs',
  'npc',
]);
const COLONY_WORDS: ReadonlySet<string> = new Set(['colonies', 'colony']);
const LIST_FILLER: ReadonlySet<string> = new Set([
  'list',
  'ls',
  'show',
  'all',
  'which',
  'what',
  'where',
  'systems',
  'system',
  'with',
  'have',
  'has',
  'having',
  'any',
  'find',
  'element',
  'elements',
  'is',
  'are',
  'containing',
  'contain',
  'of',
  'for',
  'that',
  'the',
  'a',
  'an',
]);

export function isDebugLine(text: string): boolean {
  return DEBUG_LINE.test(text);
}

function wordsOf(text: string): readonly string[] {
  return text
    .toLowerCase()
    .replace(/[?!,]+/g, ' ')
    .split(/\s+/)
    .filter((word) => word !== '')
    .slice(1);
}

function ok(command: DebugCommand): Resolved {
  return { command, note: null };
}

// ── Places ───────────────────────────────────────────────────────────────────

function systemCandidates(state: GameState): MatchCandidate<string>[] {
  return Object.values(state.universeNodes).map((node) => ({
    value: node.id,
    keys: [node.id, node.name],
  }));
}

function bodyCandidates(state: GameState, systemId?: string): MatchCandidate<string>[] {
  const bodies =
    systemId === undefined
      ? Object.values(state.universeBodies).flat()
      : (lookup(state.universeBodies, systemId) ?? []);
  return bodies.map((body) => ({ value: body.id, keys: [body.id, body.name] }));
}

/** A match worth acting on: exact or prefix. A typo is a suggestion, never a teleport. */
function certain(result: MatchResult<string>): string | null {
  return result.status === 'match' && result.via !== 'typo' ? result.value : null;
}

/** "<body> in <system>": the body is looked up in that system only, which tells same-named bodies apart. */
function locatedBody(words: readonly string[], state: GameState): string | null {
  for (let at = 1; at < words.length - 1; at++) {
    if (!LOCATOR_WORDS.has(words[at])) continue;
    const systemId = certain(matchTarget(words.slice(at + 1).join(' '), systemCandidates(state)));
    if (systemId === null) continue;
    const bodyId = certain(
      matchTarget(words.slice(0, at).join(' '), bodyCandidates(state, systemId))
    );
    if (bodyId !== null) return bodyId;
  }
  return null;
}

function ambiguousPlace(query: string, ids: readonly string[], state: GameState): string {
  const names = ids.map((id) => placeLabel(state, id));
  return `“${query}” matches several places: ${listNames(names)}. Say one of those ids, or "<body> in <system>".`;
}

function placeNotFound(query: string, suggestion: string | null, state: GameState): string {
  const hint = suggestion === null ? '' : ` Did you mean ${placeLabel(state, suggestion)}?`;
  return `No system or body matches “${query}”.${hint}`;
}

function resolvePlace(words: readonly string[], state: GameState): Resolved {
  const query = words.join(' ');
  const located = locatedBody(words, state);
  if (located !== null) return ok({ kind: 'debug_move', placeId: located });
  const systems = matchTarget(query, systemCandidates(state));
  const bodies = matchTarget(query, bodyCandidates(state));
  for (const result of [systems, bodies]) {
    const id = certain(result);
    if (id !== null) return ok({ kind: 'debug_move', placeId: id });
    if (result.status === 'ambiguous')
      return { error: ambiguousPlace(query, result.values, state) };
  }
  const guess = [systems, bodies].find((result) => result.status === 'match');
  return { error: placeNotFound(query, guess?.status === 'match' ? guess.value : null, state) };
}

function resolveMove(rest: readonly string[], state: GameState): Resolved {
  const start = rest.findIndex((word) => !MOVE_NOISE.has(word));
  const place = start < 0 ? rest : rest.slice(start);
  if (place.length === 0) {
    return { error: 'Where to? Say "debug move <system>" or "debug move <body> in <system>".' };
  }
  return resolvePlace(place, state);
}

// ── Elements ─────────────────────────────────────────────────────────────────

function resolveElement(words: readonly string[]): Resolved {
  const query = words.join(' ');
  const found = matchTarget(query, elementCandidates());
  if (found.status === 'match') {
    const note = found.via === 'typo' ? `I took “${query}” to mean ${found.value}.` : null;
    return { command: { kind: 'debug_find_element', symbol: found.value }, note };
  }
  if (found.status === 'ambiguous') {
    return {
      error: `“${query}” could be several elements: ${listNames(found.values)}. Which one?`,
    };
  }
  return { error: `I couldn't find an element matching “${query}”.` };
}

function resolveList(rest: readonly string[]): Resolved {
  const subject = rest.filter((word) => !LIST_FILLER.has(word));
  const first = subject.at(0);
  if (first === undefined) return { error: 'Which element? Try "debug find iron".' };
  if (subject.length === 1 && FREIGHTER_WORDS.has(first)) return ok({ kind: 'debug_freighters' });
  if (subject.length === 1 && COLONY_WORDS.has(first)) return ok({ kind: 'debug_colonies' });
  return resolveElement(subject);
}

/** The command a `debug …` line names, a reply saying why not, or `null` when the line is not a debug line. */
export function resolveDebugLine(clause: string, state: GameState): Resolved | null {
  if (!isDebugLine(clause)) return null;
  const words = wordsOf(clause);
  const first = words.at(0);
  if (first === undefined || HELP_WORDS.has(first)) return ok({ kind: 'debug_help' });
  if (MOVE_WORDS.has(first)) return resolveMove(words.slice(1), state);
  return resolveList(words);
}
