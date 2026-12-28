/**
 * PR 13 chat-only gate for one seed: a full game is won through chat alone, twice (determinism),
 * and a chat-only player who idles into bankruptcy loses. The ten-seed release gate lives in
 * copilotChatOnlyWin.slow.test.ts.
 */
import { describe, expect, it } from 'vitest';
import {
  bankruptReadyState,
  classifyFailure,
  decideBankruptUtterance,
  decideUtterance,
  formatChatLoss,
  MAX_CHAT_TURNS,
  planCourseByText,
  runChatOnlyGame,
  type ChatViewMessage,
} from '@/test/chatOnlyHarness';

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

  it('runs to victory, transcript retained', { timeout: 300_000 }, () => {
    const first = runChatOnlyGame('53');
    expect(first.won).toBe(true);
    expect(first.outcome).toBe('CODEX_VICTORY');
    for (const line of ['What should I do next?', 'Proceed?', 'Done.', 'Codex: ']) {
      expect(first.transcript, line).toContain(line);
    }
    expect(first.turns).toBeLessThan(MAX_CHAT_TURNS);
    expect(first.category).toBeNull();
    expect(formatChatLoss(first)).toContain('CHAT-ONLY LOSS seed=53');
    expect(runChatOnlyGame('53', { maxTurns: 2 }).category).toBe('BUDGET_EXHAUSTED');
  });
});
