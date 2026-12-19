/**
 * PR 13 — Prove the game can be won through chat alone across 10 seeds.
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
 *
 * Slow: runs only with RUN_SLOW_TESTS=1 (see vite.config.ts). A pull request plays `PR_SEED`;
 * a push to main plays every seed. Each seed is played at most once per file.
 */
import { describe, expect, it } from 'vitest';
import { createInitialGameState, type GameState } from '@/engine/gameStateMachine';
import { gameReducer } from '@/game/gameReducer';
import { COPILOT_ADVISOR } from '@/starbot';
import {
  EMPTY_COPILOT_SESSION,
  formatCopilotTranscript,
  submitCopilotInput,
  type CopilotSession,
} from './copilotSession';
import type { CopilotCard } from './copilotTypes';

/** The ten documented endgame seeds (same basket as `endgameSimulation.test.ts`). */
const SEEDS = [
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

/** The seed a pull request plays: one full game through chat. */
const PR_SEED = '53';
/** GitHub sets GITHUB_REF to refs/heads/main on a push to main; there every seed is played. */
const PLAYS_ALL_SEEDS =
  process.env.GITHUB_REF === 'refs/heads/main' || process.env.CHAT_WIN_ALL_SEEDS === '1';
const GATE_SEEDS: readonly string[] = PLAYS_ALL_SEEDS ? SEEDS : [PR_SEED];

/** Chat turns are ~2× engine actions (command + confirm) plus advice/info asks. */
const MAX_CHAT_TURNS = 20_000;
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

const playedSeeds = new Map<string, ChatOnlyOutcome>();

/** The file's one run per seed: the victory check and the gate share it. */
function playOnce(seed: string): ChatOnlyOutcome {
  const known = playedSeeds.get(seed);
  if (known !== undefined) return known;
  const outcome = runChatOnlyGame(seed);
  playedSeeds.set(seed, outcome);
  return outcome;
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
function bankruptReadyState(): GameState {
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

describe('chat-only strategy agent (text in, utterance out)', () => {
  it('asks for advice first, confirms proposals, and follows suggestions', () => {
    expect(decideUtterance([])).toBe('What should I do next?');
    const proposed: ChatViewMessage[] = [
      { role: 'copilot', text: 'I understood: **Mine Iron (Fe)**. Proceed?' },
    ];
    expect(decideUtterance(proposed)).toBe('yes');
    const advised: ChatViewMessage[] = [
      { role: 'copilot', text: 'Scan this system.\nTry saying: "scan"\nWhy: lanes.' },
    ];
    expect(decideUtterance(advised)).toBe('scan');
    const plain: ChatViewMessage[] = [{ role: 'copilot', text: 'Ship status:' }];
    expect(decideUtterance(plain)).toBe('What should I do next?');
  });

  it('classifies the failure by StarBot’s last words', () => {
    expect(classifyFailure("Sorry, I didn't catch a command.", 'loop')).toBe('MISSING_COMMAND');
    expect(classifyFailure("That's a question, not a command.", 'loop')).toBe('MISSING_INFO');
    expect(classifyFailure("I can't do that now. No route.", 'loop')).toBe('INVALID_ACTION');
    expect(classifyFailure('Finish the install to start your run.', 'loop')).toBe(
      'MISSING_COMMAND'
    );
    expect(classifyFailure('Nothing else can be done.', 'loop')).toBe('ADVISOR_LIMITATION');
    expect(classifyFailure('anything', 'budget')).toBe('BUDGET_EXHAUSTED');
  });

  it('plans a suggested trip from the printed lists: nav, lanes, bodies, hops, warp', () => {
    const lanes = [
      'Charted lanes (3):',
      'Hawking — Sol · 3.1 LY · clear',
      'Hawking — Tesla · 2.2 LY',
      'Sol — Tesla · 9.9 LY · clear',
    ].join('\n');
    const nav = 'NAV · you are in Sol.\nCourse: empty. It starts at Sol.';
    const bodies = 'Tesla has 3 bodies. Ask about one by name for details.';
    const advice = 'Tesla is your best next stop.\nTry saying: "select Tesla"';
    const say = (...replies: string[]) => planCourseByText({ target: 'Tesla', replies });
    expect(say()).toBe('nav');
    expect(say(nav)).toBe('lanes');
    expect(say(nav, lanes)).toBe('planets in Tesla');
    expect(say(nav, lanes, bodies)).toBe('add Hawking');
    expect(say(nav, lanes, bodies, 'Route plotted to Hawking.')).toBe('add Tesla');
    expect(say(nav, lanes, bodies, 'Route plotted to Hawking.', 'Route plotted to Tesla.')).toBe(
      'warp'
    );
    const view = (text: string): ChatViewMessage[] => [{ role: 'copilot', text }];
    expect(decideUtterance(view(advice))).toBe('nav');
    expect(decideUtterance(view(nav))).toBe('What should I do next?');
  });

  it('the bankrupt strategy reads finances first, then alternates waits and finance reads', () => {
    const user = (count: number): ChatViewMessage[] =>
      Array.from({ length: count }, () => ({ role: 'user' as const, text: 'x' }));
    expect(decideBankruptUtterance([])).toBe('finances');
    expect(decideBankruptUtterance(user(1))).toBe('expenses');
    expect(decideBankruptUtterance(user(2))).toBe('income');
    expect(decideBankruptUtterance(user(3))).toBe('wait 60 minutes');
    expect(decideBankruptUtterance(user(4))).toBe('finances');
    expect(decideBankruptUtterance(user(5))).toBe('wait 60 minutes');
  });

  it('a chat-only player idling into bankruptcy is a loss, not a win', { timeout: 60_000 }, () => {
    const outcome = runChatOnlyGame('53', {
      initialState: bankruptReadyState(),
      strategy: decideBankruptUtterance,
    });
    expect(outcome.finalPhase).toBe('END_GAME');
    expect(outcome.outcome).toBe('BANKRUPTCY');
    expect(outcome.won).toBe(false);
    expect(outcome.category).toBe('BANKRUPT');
    // The finance commands really ran through chat along the way.
    expect(outcome.transcript).toContain('Runway:');
    expect(outcome.transcript).toContain('Recent expenses:');
    expect(outcome.transcript).toContain('Recent income:');
    expect(outcome.transcript).toContain('wait 60 minutes');
    expect(formatChatLoss(outcome)).toContain('category=BANKRUPT');
    expect(formatChatLoss(outcome)).toContain('outcome=BANKRUPTCY');
  });

  it('wins seed 53 through chat, transcript retained', { timeout: 300_000 }, () => {
    const first = playOnce(PR_SEED);
    expect(first.won).toBe(true);
    expect(first.outcome).toBe('CODEX_VICTORY');
    for (const line of ['nav', 'lanes', 'planets in ', 'add ']) {
      expect(first.transcript, line).toContain(line);
    }
    expect(first.turns).toBeLessThan(MAX_CHAT_TURNS);
    expect(first.category).toBeNull();
    expect(formatChatLoss(first)).toContain('CHAT-ONLY LOSS seed=53');
    expect(runChatOnlyGame('53', { maxTurns: 2 }).category).toBe('BUDGET_EXHAUSTED');
  });
});

// The gate: every action a confirmed chat step, ending in a CODEX_VICTORY outcome. A pull request
// checks PR_SEED; a push to main checks all ten. The 20,000-turn budget is the real constraint.
describe('PR 13 — a complete game won through chat alone', { timeout: 900_000 }, () => {
  it('wins every gate seed using only StarBot chat', () => {
    const outcomes = GATE_SEEDS.map(playOnce);
    for (const outcome of outcomes) {
      if (outcome.won) {
        console.info(
          `CHAT-ONLY WIN seed=${outcome.seed} turns=${outcome.turns} phase=${outcome.finalPhase}`
        );
      } else {
        console.info(formatChatLoss(outcome));
      }
    }
    const lost = outcomes.filter((o) => !o.won);
    expect(lost.map((o) => o.seed)).toEqual([]);
  });
});
