/**
 * The `say` command: StarBot speaks the player's words. It is chat only, so it never
 * proposes an engine action and never confirms a pending proposal.
 */
import { describe, expect, it } from 'vitest';
import { buildCopilotState } from '@/test/copilotFixture';
import { detectSayCommand, planSayCommand } from './copilotSayCommand';
import { EMPTY_COPILOT_SESSION, submitCopilotInput, type CopilotSession } from './copilotSession';

const NOW = Date.UTC(2026, 0, 2, 3, 4, 5);

function send(session: CopilotSession, text: string) {
  return submitCopilotInput(session, text, buildCopilotState(), NOW);
}

const lastMessage = (session: CopilotSession) => session.messages[session.messages.length - 1];

describe('detectSayCommand', () => {
  it.each([
    ['say hi how are you', 'hi how are you'],
    ['say hi to Penelope', 'hi Penelope'],
    ['SAY hi to Penelope', 'hi Penelope'],
    ['Say Hi to Penelope', 'Hi Penelope'],
    ['can you say hello to Sam', 'hello Sam'],
    ['please say ready', 'ready'],
    ['hi, say hey to Sam', 'hey Sam'],
    ['say: ready for launch', 'ready for launch'],
    ['say "all systems go"', 'all systems go'],
    ['say that we are ready', 'we are ready'],
    ['say warp now', 'warp now'],
    ['say', ''],
    ['say  ', ''],
  ])('reads "%s" as the words "%s"', (clause, text) => {
    expect(detectSayCommand(clause)).toEqual({ kind: 'say', text });
  });

  it.each(['saying hi', 'the crew will say hi', 'what do you say', 'warp', 'hello to Sam'])(
    'does not read "%s" as a say command',
    (clause) => {
      expect(detectSayCommand(clause)).toBeNull();
    }
  );
});

describe('planSayCommand', () => {
  it('replies with the words and dispatches nothing', () => {
    expect(planSayCommand({ kind: 'say', text: 'hi Penelope' })).toEqual({
      summary: 'Say “hi Penelope”',
      blocked: null,
      actions: [],
      effect: null,
      reply: { text: 'hi Penelope' },
    });
  });

  it('asks what to say when no words were given', () => {
    const plan = planSayCommand({ kind: 'say', text: '' });
    expect(plan.reply.text).toBe('What should I say? For example: say hi to Penelope.');
    expect(plan.actions).toEqual([]);
  });
});

describe('say in the chat session', () => {
  it('replies with the words at once, with no proposal and no engine action', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'say hi how are you');
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([]);
    expect(step.effect).toBeNull();
    expect(lastMessage(step.session)).toMatchObject({
      role: 'copilot',
      text: 'hi how are you',
      confirmation: 'none',
    });
  });

  it('speaks a game verb as words and never proposes it', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'say warp to Sol');
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([]);
    expect(lastMessage(step.session).text).toBe('warp to Sol');
  });

  it('does not confirm a pending proposal, and keeps it waiting', () => {
    const pending = send(EMPTY_COPILOT_SESSION, 'select kepler').session;
    const step = send(pending, 'say yes');
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toEqual(pending.pending);
    expect(lastMessage(step.session).text).toBe('yes');
  });

  it('asks what to say when the verb has no words after it', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'please say');
    expect(step.actions).toEqual([]);
    expect(lastMessage(step.session).text).toContain('What should I say?');
  });
});
