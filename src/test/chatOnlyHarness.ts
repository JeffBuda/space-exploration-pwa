/**
 * PR 13 chat-only harness: the strategy agent, the host that dispatches confirmed chat steps,
 * and the ten-seed basket. The gates that use it live in src/lib/copilotChatOnlyWin.*.test.ts.
 *
 * Anti-cheating contract, enforced by construction:
 * - The strategy agent (`decideUtterance`) receives only a `ChatViewMessage[]`: role,
 *   text and telemetry card. It never receives `GameState`, cannot dispatch `GameAction`,
 *   cannot call planners or the solver, and cannot see phase, location or hidden systems.
 *   Its whole strategy is: confirm a proposal StarBot offers, say the phrase StarBot
 *   suggested ("Try saying: …"), otherwise ask "What should I do next?".
 * - The host (this file's `runChatOnlyGame`) owns the state, applies the actions a
 *   confirmed chat step returns — exactly what `useCopilotSession` dispatches in the app —
 *   and is the only side allowed to inspect the terminal outcome assertion.
 * - The solver is reachable only through the public chat-facing advice path
 *   (`COPILOT_ADVISOR`), as PR 10 intended. Contracts are out of scope: StarBot has no
 *   contract commands and this player never asks for one.
 *
 * Status: PASSING (P-02). The advisor now has a finance leg: when credits are the binding
 * constraint it travels to the nearest known port and sells the hold (contract reservations
 * kept back), then resumes discovery — so all ten seeds end in `CODEX_VICTORY`.
 */

import { createInitialGameState, type GameState } from '@/engine/gameStateMachine';
import { gameReducer } from '@/game/gameReducer';
import { COPILOT_ADVISOR } from '@/starbot';
import {
  EMPTY_COPILOT_SESSION,
  formatCopilotTranscript,
  submitCopilotInput,
  type CopilotSession,
} from '@/lib/copilotSession';
import type { CopilotCard } from '@/lib/copilotTypes';

/** The ten documented endgame seeds (same basket as `endgameSimulation.test.ts`). */
export const SEEDS = [
  'sol-prime-001', // app default start
  '53', // high hazard, one Sol lane, pirate-heavy
  '136', // Sol is the only spaceport
  '259', // fewest minable bodies
  '272', // farthest element 14 jumps from Sol
  '2', // single Sol lane, deep
  '89', // spaceport-rich
  '361', // wide Sol hub, heavy hazards
  '301', // high hazard, 9 ports
  '187', // deep + hazardous
] as const;

/** Chat turns are ~2× engine actions (command + confirm) plus advice/info asks. */
export const MAX_CHAT_TURNS = 20_000;
/** The same StarBot reply three turns running means the player has no way forward. */
const LOOP_LIMIT = 3;

// ── Strategy agent: chat text in, one utterance out ─────────────────────────

/** Everything the strategy agent may see: what a player reading the chat pane sees. */
export interface ChatViewMessage {
  readonly role: 'user' | 'copilot';
  readonly text: string;
  readonly card?: CopilotCard;
}

function lastCopilotText(view: readonly ChatViewMessage[]): string | null {
  for (let i = view.length - 1; i >= 0; i -= 1) {
    const message = view[i];
    if (message?.role === 'copilot') return message.text;
  }
  return null;
}

// ── Text navigation: plan a course from the chat's own lists ────────────────

const SELECT_ADVICE = /Try saying: "select (.+)"/;
const LANE_LINE = /^(.+) — (.+) · ([\d.]+) LY/;

/** The replies StarBot gave while the player was planning a course to `target`. */
interface NavigationSession {
  readonly target: string;
  readonly replies: readonly string[];
}

/** True for the reply of a chart-planning command the navigator itself asked for. */
function isPlanningReply(text: string): boolean {
  return (
    text.startsWith('NAV ·') ||
    text.startsWith('Charted lanes') ||
    text.startsWith('Route plotted to') ||
    /^.+ has \d+ bod(?:y|ies)\./.test(text)
  );
}

/**
 * The course-planning conversation in progress: it opens when StarBot advises "select <place>"
 * and lasts while the replies are the planning lists. Any other reply ends it.
 */
function navigationSession(view: readonly ChatViewMessage[]): NavigationSession | null {
  const copilot = view.filter((message) => message.role === 'copilot').map((m) => m.text);
  const replies: string[] = [];
  for (let i = copilot.length - 1; i >= 0; i -= 1) {
    const text = copilot[i] ?? '';
    const target = SELECT_ADVICE.exec(text)?.[1];
    if (target !== undefined) return { target, replies: replies.reverse() };
    if (!isPlanningReply(text)) return null;
    replies.push(text);
  }
  return null;
}

type Graph = ReadonlyMap<string, ReadonlyMap<string, number>>;

/** The charted lanes as StarBot printed them: `A — B · 3.1 LY`, never read from game state. */
function parseLanes(lanesReply: string): Graph {
  const graph = new Map<string, Map<string, number>>();
  const link = (from: string, to: string, ly: number) =>
    graph.set(from, new Map([...(graph.get(from) ?? []), [to, ly]]));
  for (const line of lanesReply.split('\n')) {
    const match = LANE_LINE.exec(line);
    if (match?.[1] === undefined || match[2] === undefined) continue;
    const ly = Number(match[3]);
    link(match[1], match[2], ly);
    link(match[2], match[1], ly);
  }
  return graph;
}

/** The shortest path in light-years between two printed names, or null when none is charted. */
function shortestPath(graph: Graph, from: string, to: string): readonly string[] | null {
  const dist = new Map<string, number>([[from, 0]]);
  const prev = new Map<string, string>();
  const open = new Set<string>([from]);
  while (open.size > 0) {
    const here = [...open].sort((a, b) => (dist.get(a) ?? 0) - (dist.get(b) ?? 0))[0] ?? from;
    open.delete(here);
    for (const [next, ly] of graph.get(here) ?? []) {
      const total = (dist.get(here) ?? 0) + ly;
      if (total >= (dist.get(next) ?? Infinity)) continue;
      dist.set(next, total);
      prev.set(next, here);
      open.add(next);
    }
  }
  if (!dist.has(to)) return null;
  const path = [to];
  for (let at = prev.get(to); at !== undefined; at = prev.get(at)) path.unshift(at);
  return path;
}

function lastMatch(replies: readonly string[], pattern: RegExp): string | null {
  for (let i = replies.length - 1; i >= 0; i -= 1) {
    const found = pattern.exec(replies[i] ?? '')?.[1];
    if (found !== undefined) return found;
  }
  return null;
}

/**
 * The next line of a course-planning conversation, from the chat's text alone: open NAV, read the
 * lanes, look at the destination's bodies, then add one hop at a time and warp. The only things
 * the player knows are the numbers and names StarBot printed.
 */
export function planCourseByText(session: NavigationSession): string {
  const { target, replies } = session;
  const lanes = replies.find((reply) => reply.startsWith('Charted lanes'));
  const location = lastMatch(replies, /^NAV · you are in (.+)\.$/m);
  if (location === null) return 'nav';
  if (lanes === undefined) return 'lanes';
  if (!replies.some((reply) => /^.+ has \d+ bod(?:y|ies)\./.test(reply)))
    return `planets in ${target}`;
  const path = shortestPath(parseLanes(lanes), location, target);
  if (path === null) return `select ${target}`;
  const end = lastMatch(replies, /^Route plotted to (.+)\.$/m) ?? location;
  const next = path[path.indexOf(end) + 1];
  return end === target || next === undefined ? 'warp' : `add ${next}`;
}

/**
 * The whole chat-only strategy, decided from StarBot's user-facing words alone:
 * confirm what StarBot proposed, plan a suggested trip hop by hop from the chat's lists,
 * do what StarBot suggested saying, else ask for advice.
 */
export function decideUtterance(view: readonly ChatViewMessage[]): string {
  const last = lastCopilotText(view);
  if (last === null) return 'What should I do next?';
  if (last.includes('Proceed?')) return 'yes';
  const session = navigationSession(view);
  if (session !== null) return planCourseByText(session);
  const suggested = /Try saying: "(.+)"/.exec(last)?.[1];
  if (suggested !== undefined) return suggested;
  return 'What should I do next?';
}

// ── Host: owns the state, dispatches confirmed chat steps, judges the ending ─

export type ChatFailureCategory =
  | 'MISSING_COMMAND'
  | 'MISSING_INFO'
  | 'INVALID_ACTION'
  | 'ADVISOR_LIMITATION'
  | 'LOOP'
  | 'BUDGET_EXHAUSTED'
  | 'BANKRUPT';

export interface ChatOnlyOutcome {
  readonly seed: string;
  readonly won: boolean;
  readonly outcome: 'CODEX_VICTORY' | 'BANKRUPTCY' | null;
  readonly turns: number;
  readonly category: ChatFailureCategory | null;
  readonly lastCopilotText: string;
  readonly finalPhase: GameState['gamePhase'];
  readonly transcript: string;
}

/** Post-hoc failure taxonomy from StarBot's last user-facing words (reporting only). */
export function classifyFailure(lastText: string, stop: 'loop' | 'budget'): ChatFailureCategory {
  if (stop === 'budget') return 'BUDGET_EXHAUSTED';
  if (lastText.includes("didn't catch a command")) return 'MISSING_COMMAND';
  if (lastText.includes('not a command')) return 'MISSING_INFO';
  if (lastText.includes("can't do that") || lastText.includes('rejected')) return 'INVALID_ACTION';
  if (
    lastText.includes('on-screen buttons') ||
    lastText.includes('minigame is on screen') ||
    lastText.includes('Finish the install')
  ) {
    return 'MISSING_COMMAND';
  }
  return 'ADVISOR_LIMITATION';
}

// The session only ever appends messages (confirmation marking changes no text),
// so the strategy view can be extended incrementally instead of re-mapped per turn.
function extendView(view: ChatViewMessage[], session: CopilotSession): readonly ChatViewMessage[] {
  view.push(
    ...session.messages
      .slice(view.length)
      .map((m) => ({ role: m.role, text: m.text, card: m.card }))
  );
  return view;
}

/**
 * The bankrupt-the-ship strategy, also chat-text only: read the finance commands,
 * then alternate long waits with a finance read (so identical wait replies never
 * trip the loop detector) until the maintenance bills end the run.
 */
export function decideBankruptUtterance(view: readonly ChatViewMessage[]): string {
  const asked = view.filter((m) => m.role === 'user').length;
  if (asked === 0) return 'finances';
  if (asked === 1) return 'expenses';
  if (asked === 2) return 'income';
  return asked % 2 === 1 ? 'wait 60 minutes' : 'finances';
}

/** One fresh run, played only through `submitCopilotInput` + confirmed-step dispatch. */
export function runChatOnlyGame(
  seed: string,
  options?: {
    readonly maxTurns?: number;
    readonly initialState?: GameState;
    readonly strategy?: (view: readonly ChatViewMessage[]) => string;
  }
): ChatOnlyOutcome {
  const maxTurns = options?.maxTurns ?? MAX_CHAT_TURNS;
  const strategy = options?.strategy ?? decideUtterance;
  let state = options?.initialState ?? createInitialGameState(seed);
  let session = EMPTY_COPILOT_SESSION;
  let turns = 0;
  let repeats = 0;
  let previousReply: string | null = null;
  const view: ChatViewMessage[] = [];

  const finish = (stop: 'loop' | 'budget'): ChatOnlyOutcome => {
    const last = lastCopilotText(extendView(view, session)) ?? '';
    const outcome = state.endGameOutcome?.outcome ?? null;
    const won = outcome === 'CODEX_VICTORY';
    return {
      seed,
      won,
      outcome,
      turns,
      category: outcome === 'BANKRUPTCY' ? 'BANKRUPT' : won ? null : classifyFailure(last, stop),
      lastCopilotText: last,
      finalPhase: state.gamePhase,
      transcript: formatCopilotTranscript(session, { seed, exportedAtMs: 0 }),
    };
  };

  while (state.gamePhase !== 'END_GAME') {
    if (turns >= maxTurns) return finish('budget');
    const utterance = strategy(extendView(view, session));
    const step = submitCopilotInput(
      session,
      utterance,
      state,
      turns * 1000,
      () => 0,
      COPILOT_ADVISOR
    );
    session = step.session;
    for (const action of step.actions) state = gameReducer(state, action);
    turns += 1;
    const reply = lastCopilotText(extendView(view, session));
    repeats = reply !== null && reply === previousReply ? repeats + 1 : 0;
    previousReply = reply;
    if (repeats >= LOOP_LIMIT) return finish('loop');
  }
  return finish('loop');
}

/** The PR 13 failure report for one seed: category, last StarBot words, full transcript. */
export function formatChatLoss(outcome: ChatOnlyOutcome): string {
  return [
    `CHAT-ONLY LOSS seed=${outcome.seed} category=${outcome.category ?? 'NONE'} ` +
      `outcome=${outcome.outcome ?? 'NONE'} phase=${outcome.finalPhase} turns=${outcome.turns}`,
    `last StarBot response: ${outcome.lastCopilotText.split('\n')[0] ?? ''}`,
    '--- transcript ---',
    outcome.transcript,
  ].join('\n');
}

/** A mining run one hourly bill from bankruptcy — the host seeds it, chat plays it. */
export function bankruptReadyState(): GameState {
  const fresh = createInitialGameState('53');
  const body = fresh.universeBodies.sol?.[0];
  return {
    ...fresh,
    gamePhase: 'LANDED_MINING',
    credits: -99,
    selectedBodyId: body?.id ?? null,
    miningElement: 'Fe',
  };
}
