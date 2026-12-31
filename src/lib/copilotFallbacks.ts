/**
 * Deterministic replies for the Ship Co-Pilot when a line cannot run. A reply says what went
 * wrong and, where it helps, lists up to four next steps the current screen supports. Every
 * step passes through the planners, so a step is offered only when it would run. Pure: the
 * same state and text always give the same reply, and no system name the player has not
 * revealed ever appears.
 */
import type { GamePhase, GameState } from '@/engine/gameStateMachine.types';
import { planCopilotCommand } from './copilotPlanner';
import type { CopilotCommand } from './copilotTypes';

/** The failures this module words. The parser words the other refusals. */
type TemplatedFailure = 'no_match' | 'unsupported_intent' | 'blocked_by_game_state';

const NO_MATCH_LEAD = "Sorry, I didn't catch a command.";
const MAX_NEXT_STEPS = 5;

/** Words that make a name a reference to an earlier list, such as "the other one". */
const REFERENCE_WORDS: ReadonlySet<string> = new Set([
  'other',
  'one',
  'that',
  'this',
  'second',
  'first',
  'last',
  'previous',
  'same',
  'it',
  'there',
]);

export const UNCLEAR_REFERENCE_TEXT =
  "Which one do you mean? I don't have a clear choice from our recent conversation. Name the system or body.";

export function isReferencePhrase(query: string): boolean {
  return query.split(' ').some((word) => REFERENCE_WORDS.has(word));
}

interface NextStep {
  readonly phrase: string;
  /** The screens that offer the phrase. Null offers it on every screen. */
  readonly screens: readonly GamePhase[] | null;
  /** The command the phrase runs. Null when the phrase holds a placeholder such as `<system>`. */
  readonly command: CopilotCommand | null;
}

/** Ordered by usefulness on each screen. The planners drop any step that is blocked now. */
const NEXT_STEPS: readonly NextStep[] = [
  { phrase: 'scan', screens: ['STAR_SYSTEM_HUB', 'ORBITING_BODY'], command: { kind: 'scan' } },
  {
    phrase: 'select <system>',
    screens: ['STAR_SYSTEM_HUB', 'SPACEPORT_WELCOME', 'SPACEPORT_JOB_BOARD'],
    command: null,
  },
  { phrase: 'port', screens: ['STAR_SYSTEM_HUB'], command: { kind: 'port' } },
  { phrase: 'warp', screens: ['STAR_SYSTEM_HUB', 'SPACEPORT_WELCOME'], command: { kind: 'warp' } },
  { phrase: 'save route', screens: ['STAR_SYSTEM_HUB'], command: { kind: 'save_route' } },
  {
    phrase: 'market',
    screens: ['SPACEPORT_WELCOME', 'SPACEPORT_JOB_BOARD'],
    command: { kind: 'market' },
  },
  { phrase: 'buy 3 <element>', screens: ['SPACEPORT_MARKET'], command: null },
  { phrase: 'land', screens: ['ORBITING_BODY'], command: { kind: 'land' } },
  { phrase: 'mine <element>', screens: ['LANDED_MINING'], command: null },
  { phrase: 'takeoff', screens: ['LANDED_MINING'], command: { kind: 'takeoff' } },
  { phrase: 'abort', screens: ['IN_TRANSIT'], command: { kind: 'abort' } },
  { phrase: 'status', screens: null, command: { kind: 'status' } },
  { phrase: 'where', screens: null, command: { kind: 'where' } },
  { phrase: 'help', screens: null, command: { kind: 'help' } },
];

function availableSteps(state: GameState): readonly NextStep[] {
  return NEXT_STEPS.filter(
    (step) => step.screens === null || step.screens.includes(state.gamePhase)
  ).filter(
    (step) => step.command === null || planCopilotCommand(step.command, state).blocked === null
  );
}

/** The phrases that would run on this screen right now, with no name or number left to fill in. */
export function runnablePhrases(state: GameState): readonly string[] {
  return availableSteps(state)
    .filter((step) => step.command !== null)
    .map((step) => step.phrase);
}

/** The steps to offer, with the phrase StarBot just suggested first so it is not forgotten. */
function nextStepPhrases(state: GameState, offered: string | null): readonly string[] {
  const phrases = availableSteps(state).map((step) => step.phrase);
  return [...new Set(offered === null ? phrases : [offered, ...phrases])].slice(0, MAX_NEXT_STEPS);
}

function withNextSteps(lead: string, state: GameState, offered: string | null): string {
  return `${lead}\nYou can say: ${nextStepPhrases(state, offered).join(', ')}.`;
}

/**
 * The reply for one failure. `detail` is the lead for `no_match`, the unsupported action for
 * `unsupported_intent`, or the planner's message for `blocked_by_game_state`.
 */
export function failureText(
  reason: TemplatedFailure,
  detail: string,
  state: GameState,
  offered: string | null = null
): string {
  switch (reason) {
    case 'no_match':
    case 'blocked_by_game_state':
      return withNextSteps(detail, state, offered);
    case 'unsupported_intent':
      return withNextSteps(`I can't ${detail} yet.`, state, offered);
  }
}

/** Actions a player may ask for that StarBot has no command for. Keys are single words. */
const UNSUPPORTED_ACTIONS: ReadonlyMap<string, string> = new Map([
  ['refuel', 'refuel the ship'],
  ['repair', 'repair the ship'],
  ['upgrade', 'upgrade the ship'],
  ['pause', 'pause the game'],
  ['nearby', 'list nearby systems'],
]);

/** Wording for a goal that holds no command yet, matched by any one of its words. */
const GOAL_HINTS: readonly { readonly words: readonly string[]; readonly lead: string }[] = [
  { words: ['somewhere', 'anywhere', 'destination'], lead: 'I can help find a destination.' },
  { words: ['ready', 'prepare', 'expedition'], lead: 'I can help prepare your ship.' },
];

/** The reply for a line that no command verb matched. `offered` is the phrase StarBot last suggested. */
export function unparsedReply(
  text: string,
  state: GameState,
  offered: string | null = null
): string {
  const words: readonly string[] = text.toLowerCase().match(/[a-z]+/g) ?? [];
  const unsupported = words
    .map((word) => UNSUPPORTED_ACTIONS.get(word))
    .find((action): action is string => action !== undefined);
  if (unsupported !== undefined) {
    return failureText('unsupported_intent', unsupported, state, offered);
  }
  const hint = GOAL_HINTS.find((candidate) => candidate.words.some((word) => words.includes(word)));
  return failureText('no_match', hint?.lead ?? NO_MATCH_LEAD, state, offered);
}
