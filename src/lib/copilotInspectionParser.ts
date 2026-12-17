/**
 * Inspection questions for the Ship Co-Pilot: "What's at Sol?", "What planets are here?", "Is there
 * a space base at Tesla?", "What contracts are available here?", "What elements are for sale?".
 * Each question names a revealed system or body (or means "here"), and resolves
 * it through the shared scopes and `resolveTarget`. A question that names nothing it knows returns
 * null, so the ordinary parser decides: "What's in my cargo hold?" stays the cargo report. Pure.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { matchTarget } from './copilotMatch';
import { resolveTarget, SYSTEM_LABELS, type Failure, type Target } from './copilotTargetReply';
import { resolveBodyInfo } from './copilotBodyResolution';
import { groupOrNull, questionText } from './copilotQuestionText';
import { systemCandidates } from './copilotTargetScope';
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

/** The place words a question may use for the ship's own system. */
const HERE_WORDS: ReadonlySet<string> = new Set(['here', 'there', 'this system', 'this place']);
type HereWord = 'here' | 'there' | 'this system' | 'this place';

/** True when a question names no system: it means the ship's own. */
function isHere(subject: string | null): subject is null | HereWord {
  return subject === null || HERE_WORDS.has(subject);
}

/** One pattern per question shape. Group 1 is the named subject, when the question names one. */
const QUESTION_PATTERNS: readonly { readonly aspect: QuestionAspect; readonly pattern: RegExp }[] =
  [
    { aspect: 'overview', pattern: /^what(?:'s| is) (?:(?:at|in|on) (.+)|here)$/ },
    { aspect: 'overview', pattern: /^what do we know about (.+)$/ },
    {
      aspect: 'base',
      pattern:
        /^(?:is|are) there (?:an? |any )?(?:space ?base|spaceport|base)(?: (?:here|there|(?:at|in|on) (\S+)))?$/,
    },
    {
      aspect: 'planets',
      pattern: /^what (?:planets|moons|bodies) (?:are|is) (?:here|there|(?:in|at|on) (.+))$/,
    },
    {
      aspect: 'planets',
      pattern: /^(?:(?:list|ls|show) )?(?:planets|moons|bodies) (?:in|of|at|on) (.+)$/,
    },
    {
      aspect: 'lanes',
      pattern: /^(?:(?:list|ls|show) )?(?:lanes|hyperlanes) (?:of|from|at|in|for) (.+)$/,
    },
    {
      aspect: 'contracts',
      pattern:
        /^what (?:contracts|jobs|job offers) (?:are|is)(?: (?:available|posted|open|on offer))?(?: (?:here|there|(?:in|at|on) (\S+)))?$/,
    },
    {
      aspect: 'market',
      pattern:
        /^what (?:elements|minerals|resources) (?:are|is) (?:for sale|sold|on sale)(?: (?:here|there|(?:in|at|on) (\S+)))?$/,
    },
  ];

/** The inspection question a clause asks, or null when the clause is not one. */
function readQuestion(clause: string): InspectionQuestion | null {
  const text = questionText(clause);
  for (const { aspect, pattern } of QUESTION_PATTERNS) {
    const match = pattern.exec(text);
    if (match) return { aspect, subject: groupOrNull(match) };
  }
  return null;
}

function outcomeOf(target: Target, command: (value: string) => CopilotCommand): InspectionOutcome {
  return 'error' in target ? target : { command: command(target.value), note: target.note };
}

/**
 * The overview of a named system (the telemetry card) or body (the body's own answer). The place
 * words ("here") and a name the player does not know are not answered here: null lets the
 * ordinary parser decide, so "what's here" is the list of bodies and a question about cargo is
 * never read as a system.
 */
function overviewFor(subject: string | null, state: GameState): InspectionOutcome | null {
  if (subject === null || isHere(subject)) return null;
  const systems = systemCandidates(state);
  if (matchTarget(subject, systems).status === 'none') return resolveBodyInfo(subject, state);
  return outcomeOf(resolveTarget(subject, systems, SYSTEM_LABELS), (systemId) => ({
    kind: 'info',
    systemId,
  }));
}

/** A system the question names, or the ship's own system for a place word. */
function systemFor(subject: string | null, state: GameState): Target {
  if (isHere(subject)) return { value: state.currentLocationId, note: null, via: 'exact' };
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
  if (aspect === 'contracts' && isHere(subject)) return null;
  return outcomeOf(systemFor(subject, state), (systemId) => ({
    kind: 'inspect',
    systemId,
    aspect,
  }));
}
