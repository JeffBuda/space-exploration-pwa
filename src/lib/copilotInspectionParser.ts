/**
 * Inspection questions for the Ship Co-Pilot: "What's at Sol?", "What planets are here?", "Is there
 * a space base at Tesla?", "What contracts are available here?", "What elements are for sale?".
 * Each question names a system or body that the player has charted (or means "here"), and resolves
 * it through the shared scopes and `resolveTarget`. A question that names nothing it knows returns
 * null, so the ordinary parser decides: "What's in my cargo hold?" stays the cargo report. Pure.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { matchTarget } from './copilotMatch';
import {
  CHARTED_BODY_LABELS,
  resolveTarget,
  SYSTEM_LABELS,
  type Failure,
  type Target,
} from './copilotTargetReply';
import { bodyCandidates, reachableSystemIds, systemCandidates } from './copilotTargetScope';
import type { CopilotCommand, InspectAspect } from './copilotTypes';

/** A resolved command, plus the auto-correction note when a typo was matched. */
export interface InspectionResolution {
  readonly command: CopilotCommand;
  readonly note: string | null;
}

export type InspectionOutcome = InspectionResolution | Failure;

type QuestionAspect = InspectAspect | 'overview';

interface InspectionQuestion {
  readonly aspect: QuestionAspect;
  /** The name the question asks about; null when it asks about the ship's own system. */
  readonly subject: string | null;
}

const LEAD_IN = /^(?:(?:hi|hey|hello|ok|okay|so|um|uh|please)[\s,]+)*/;

/** The place words a question may use for the ship's own system. */
const HERE_WORDS: ReadonlySet<string> = new Set(['here', 'there', 'this system', 'this place']);

/** One pattern per question shape. Group 1 is the named subject, when the question names one. */
const QUESTION_PATTERNS: readonly { readonly aspect: QuestionAspect; readonly pattern: RegExp }[] =
  [
    { aspect: 'overview', pattern: /^what(?:'s| is) (?:(?:at|in|on) (.+)|here)$/ },
    { aspect: 'overview', pattern: /^what do we know about (.+)$/ },
    {
      aspect: 'base',
      pattern:
        /^(?:is|are) there (?:an? |any )?(?:space ?base|spaceport|base)(?: (?:here|there|(?:at|in|on) (.+)))?$/,
    },
    {
      aspect: 'planets',
      pattern: /^what (?:planets|moons|bodies) (?:are|is) (?:here|there|(?:in|at|on) (.+))$/,
    },
    {
      aspect: 'contracts',
      pattern:
        /^what (?:contracts|jobs|job offers) (?:are|is)(?: (?:available|posted|open|on offer))?(?: (?:here|there|(?:in|at|on) (.+)))?$/,
    },
    {
      aspect: 'market',
      pattern:
        /^what (?:elements|minerals|resources) (?:are|is) (?:for sale|sold|on sale)(?: (?:here|there|(?:in|at|on) (.+)))?$/,
    },
  ];

/** Lower-case, curly apostrophes straightened, trailing punctuation dropped, spaces collapsed. */
function normalizeQuestion(clause: string): string {
  return clause
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[?!.]+\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The first capture group: the named subject, or null when the pattern named none. */
function groupOrNull(match: RegExpExecArray): string | null {
  const groups: readonly (string | undefined)[] = match;
  return groups[1] ?? null;
}

/** The inspection question a clause asks, or null when the clause is not one. */
function readQuestion(clause: string): InspectionQuestion | null {
  const text = normalizeQuestion(clause).replace(LEAD_IN, '');
  for (const { aspect, pattern } of QUESTION_PATTERNS) {
    const match = pattern.exec(text);
    if (match) return { aspect, subject: groupOrNull(match) };
  }
  return null;
}

function outcomeOf(target: Target, command: (value: string) => CopilotCommand): InspectionOutcome {
  return 'error' in target ? target : { command: command(target.value), note: target.note };
}

function ownSystemOverview(state: GameState): InspectionResolution {
  return { command: { kind: 'info', systemId: state.currentLocationId }, note: null };
}

/**
 * The overview of a named system or body. A name the player does not know is not refused here:
 * null lets the ordinary parser decide, so a question about cargo is never read as a system.
 */
function overviewFor(subject: string | null, state: GameState): InspectionOutcome | null {
  if (subject === null || HERE_WORDS.has(subject)) return ownSystemOverview(state);
  const knownSystem = matchTarget(subject, systemCandidates(state)).status !== 'none';
  const knownBody =
    matchTarget(subject, bodyCandidates(reachableSystemIds(state), state)).status !== 'none';
  return knownSystem || knownBody ? resolveInfo(subject, state) : null;
}

/**
 * The read-only overview of a name the player may know: a charted system is the telemetry card,
 * a charted body is its own card. A name with no match is a "not on my charts" reply that lists
 * only what the player knows.
 */
export function resolveInfo(query: string, state: GameState): InspectionOutcome {
  const systems = systemCandidates(state);
  if (matchTarget(query, systems).status !== 'none') {
    return outcomeOf(resolveTarget(query, systems, SYSTEM_LABELS), (systemId) => ({
      kind: 'info',
      systemId,
    }));
  }
  const bodies = bodyCandidates(reachableSystemIds(state), state);
  if (matchTarget(query, bodies).status !== 'none') {
    return outcomeOf(resolveTarget(query, bodies, CHARTED_BODY_LABELS), (bodyId) => ({
      kind: 'inspect_body',
      bodyId,
    }));
  }
  return outcomeOf(resolveTarget(query, systems, SYSTEM_LABELS), (systemId) => ({
    kind: 'info',
    systemId,
  }));
}

/** A system the question names, or the ship's own system for a place word. */
function systemFor(subject: string | null, state: GameState): Target {
  if (subject === null || HERE_WORDS.has(subject))
    return { value: state.currentLocationId, note: null };
  return resolveTarget(subject, systemCandidates(state), SYSTEM_LABELS);
}

/**
 * Resolve an inspection question against `state`, or return null when the clause is not one (or
 * names nothing the player knows, for an overview). Every result is a read-only command.
 */
export function resolveInspectionQuestion(
  clause: string,
  state: GameState
): InspectionOutcome | null {
  const question = readQuestion(clause);
  if (question === null) return null;
  const { subject } = question;
  const aspect = question.aspect;
  if (aspect === 'overview') return overviewFor(subject, state);
  return outcomeOf(systemFor(subject, state), (systemId) => ({
    kind: 'inspect',
    systemId,
    aspect,
  }));
}
