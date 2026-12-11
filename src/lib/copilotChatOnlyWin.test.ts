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
 *   and is the only side allowed to inspect the terminal `CODEX_VICTORY` assertion.
 * - The solver is reachable only through the public chat-facing advice path
 *   (`COPILOT_ADVISOR`), as PR 10 intended. Contracts are out of scope: StarBot has no
 *   contract commands and this player never asks for one.
 *
 * Status: PASSING. All ten seeds reach `CODEX_VICTORY` through chat alone; the former
 * `test.fails` marker was removed when the CBS-1…CBS-4 gaps (phase plumbing, bounded
 * waits, minigame assist, local inspection) were closed. The gap inventory that got
 * the game here is kept in `docs/starbot/chat-only-win-gaps-handoff.md`.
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

/**
 * The whole chat-only strategy, decided from StarBot's user-facing words alone:
 * confirm what StarBot proposed, do what StarBot suggested saying, else ask for advice.
 */
export function decideUtterance(view: readonly ChatViewMessage[]): string {
  const last = lastCopilotText(view);
  if (last === null) return 'What should I do next?';
  if (last.includes('Proceed?')) return 'yes';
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
  | 'BUDGET_EXHAUSTED';

export interface ChatOnlyOutcome {
  readonly seed: string;
  readonly won: boolean;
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

/** One fresh run, played only through `submitCopilotInput` + confirmed-step dispatch. */
export function runChatOnlyGame(
  seed: string,
  options?: { readonly maxTurns?: number }
): ChatOnlyOutcome {
  const maxTurns = options?.maxTurns ?? MAX_CHAT_TURNS;
  let state = createInitialGameState(seed);
  let session = EMPTY_COPILOT_SESSION;
  let turns = 0;
  let repeats = 0;
  let previousReply: string | null = null;
  const view: ChatViewMessage[] = [];

  const finish = (stop: 'loop' | 'budget'): ChatOnlyOutcome => {
    const last = lastCopilotText(extendView(view, session)) ?? '';
    return {
      seed,
      won: state.gamePhase === 'CODEX_VICTORY',
      turns,
      category: state.gamePhase === 'CODEX_VICTORY' ? null : classifyFailure(last, stop),
      lastCopilotText: last,
      finalPhase: state.gamePhase,
      transcript: formatCopilotTranscript(session, { seed, exportedAtMs: 0 }),
    };
  };

  while (state.gamePhase !== 'CODEX_VICTORY') {
    if (turns >= maxTurns) return finish('budget');
    const utterance = decideUtterance(extendView(view, session));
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
      `phase=${outcome.finalPhase} turns=${outcome.turns}`,
    `last StarBot response: ${outcome.lastCopilotText.split('\n')[0] ?? ''}`,
    '--- transcript ---',
    outcome.transcript,
  ].join('\n');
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

  it('runs deterministically to victory, transcript retained', { timeout: 300_000 }, () => {
    const first = runChatOnlyGame('53');
    const second = runChatOnlyGame('53');
    expect(second.transcript).toBe(first.transcript);
    expect(first.won).toBe(true);
    expect(first.turns).toBeLessThan(MAX_CHAT_TURNS);
    expect(first.category).toBeNull();
    expect(formatChatLoss(first)).toContain('CHAT-ONLY LOSS seed=53');
    expect(runChatOnlyGame('53', { maxTurns: 2 }).category).toBe('BUDGET_EXHAUSTED');
  });
});

// The release gate: ten fresh seeds, every action a confirmed chat step, ending in
// CODEX_VICTORY. The wall-clock allowance is generous because ten full games of
// chat turns are slow; the 20,000-turn budget above is the real constraint.
describe('PR 13 — a complete game won through chat alone', { timeout: 900_000 }, () => {
  it('wins all ten seeds using only StarBot chat', () => {
    const outcomes = SEEDS.map((seed) => runChatOnlyGame(seed));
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
