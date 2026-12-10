/**
 * Co-Pilot session state machine: the two-step confirmation gate (Confirm / yes vs.
 * Cancel / no), replacement of a pending proposal, stale-proposal refusal and the
 * exported transcript.
 */
import { describe, it, expect } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import {
  EMPTY_COPILOT_SESSION,
  cancelPending,
  confirmPending,
  formatCopilotTranscript,
  submitCopilotInput,
  type CopilotSession,
} from './copilotSession';

const NOW = Date.UTC(2026, 0, 2, 3, 4, 5);

function send(session: CopilotSession, text: string, state: GameState = buildCopilotState()) {
  return submitCopilotInput(session, text, state, NOW, () => 0);
}

function proposed(text: string, state: GameState = buildCopilotState()) {
  const step = send(EMPTY_COPILOT_SESSION, text, state);
  if (!step.session.pending) throw new Error(`"${text}" did not propose anything`);
  return step.session;
}

const lastMessage = (session: CopilotSession) => session.messages[session.messages.length - 1];

describe('proposing', () => {
  it('turns a recognized command into a pending proposal and runs nothing yet', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'Hey! please select Kepler-186');
    expect(step.actions).toEqual([]);
    expect(step.effect).toBeNull();
    const [user, copilot] = step.session.messages;
    expect(user).toMatchObject({
      id: 0,
      role: 'user',
      text: 'Hey! please select Kepler-186',
      interpretation: 'Plot route to Kepler-186 — 1 hop, 3 EN',
      gamePhase: 'STAR_SYSTEM_HUB',
      locationId: 'sol',
    });
    expect(copilot).toMatchObject({
      id: 1,
      role: 'copilot',
      text: 'I understood: **Plot route to Kepler-186 — 1 hop, 3 EN**. Proceed?',
      confirmation: 'pending',
    });
    expect(step.session.pending).toMatchObject({ messageId: 1, command: { kind: 'select' } });
  });

  it('ignores blank input', () => {
    const step = send(EMPTY_COPILOT_SESSION, '   ');
    expect(step.session).toBe(EMPTY_COPILOT_SESSION);
  });

  it('replies with examples, and no pending proposal, when nothing is a command', () => {
    const { session } = send(EMPTY_COPILOT_SESSION, 'blorp zanzibar');
    expect(session.pending).toBeNull();
    expect(lastMessage(session).text).toContain("Sorry, I didn't catch a command.");
  });

  it('refuses a blocked command straight away, without asking to confirm', () => {
    const { session } = send(EMPTY_COPILOT_SESSION, 'warp');
    expect(session.pending).toBeNull();
    expect(lastMessage(session).text).toContain('No route is plotted');
    expect(session.messages[0].interpretation).toMatch(
      /^Engage warp \(blocked: No route is plotted/
    );
  });

  it('explains an unresolvable target in chat', () => {
    const { session } = send(EMPTY_COPILOT_SESSION, 'select ghost');
    expect(session.pending).toBeNull();
    expect(lastMessage(session).text).toContain("isn't on my known charts");
  });
});

describe('confirming', () => {
  it.each(['yes', 'y', 'confirm', 'ok'])('typing "%s" releases the actions', (word) => {
    const step = send(proposed('select kepler'), word);
    expect(step.actions).toEqual([{ type: 'PLOT_ROUTE_NODE', payload: { nodeId: 'kepler-186' } }]);
    expect(step.session.pending).toBeNull();
    expect(step.session.messages[1].confirmation).toBe('confirmed');
    const reply = lastMessage(step.session);
    expect(reply.text).toContain('Route plotted to Kepler-186.');
    expect(reply.viewOnMap).toBe(true);
    expect(step.session.messages[2]).toMatchObject({ role: 'user', interpretation: 'confirm' });
  });

  it('the [Confirm] button does the same', () => {
    const step = confirmPending(
      proposed('clear route', buildCopilotState({ activeRoute: ['kepler-186'] })),
      buildCopilotState({ activeRoute: ['kepler-186'] }),
      NOW
    );
    expect(step.actions).toEqual([{ type: 'CLEAR_ROUTE' }]);
    expect(step.session.messages[1].confirmation).toBe('confirmed');
  });

  it('confirming with nothing pending does nothing', () => {
    expect(confirmPending(EMPTY_COPILOT_SESSION, buildCopilotState(), NOW).session).toBe(
      EMPTY_COPILOT_SESSION
    );
  });

  it('re-plans on confirm and refuses a proposal that went stale', () => {
    const session = proposed('select kepler');
    const stale = buildCopilotState({ gamePhase: 'IN_TRANSIT' });
    const step = send(session, 'yes', stale);
    expect(step.actions).toEqual([]);
    expect(step.session.messages[1].confirmation).toBe('blocked');
    expect(lastMessage(step.session).text).toContain(
      "I can't do that now. Route planning is locked"
    );
    expect(step.session.pending).toBeNull();
  });

  it('carries the telemetry card through at once, and asks before a clipboard or file effect', () => {
    const info = send(EMPTY_COPILOT_SESSION, 'tell me about tesla');
    expect(lastMessage(info.session).card?.title).toBe('Tesla');
    expect(send(proposed('export'), 'yes').effect).toBe('copy_transcript');
    expect(send(proposed('export --file'), 'ok').effect).toBe('download_transcript');
  });
});

describe('cancelling', () => {
  it.each(['no', 'n', 'cancel', 'abort'])('typing "%s" drops the proposal', (word) => {
    const step = send(proposed('select kepler'), word);
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
    expect(step.session.messages[1].confirmation).toBe('cancelled');
    expect(lastMessage(step.session).text).toBe('Cancelled.');
  });

  it('the [Cancel] button does the same', () => {
    const step = cancelPending(proposed('select kepler'), buildCopilotState(), NOW);
    expect(step.actions).toEqual([]);
    expect(step.session.messages[1].confirmation).toBe('cancelled');
    expect(lastMessage(step.session).text).toBe('Cancelled.');
  });

  it('cancelling with nothing pending does nothing', () => {
    expect(cancelPending(EMPTY_COPILOT_SESSION, buildCopilotState(), NOW).session).toBe(
      EMPTY_COPILOT_SESSION
    );
  });

  it('"abort" is a command when nothing is pending', () => {
    const { session } = send(EMPTY_COPILOT_SESSION, 'abort');
    expect(lastMessage(session).text).toContain('Nothing to abort');
  });
});

describe('a new command while one is pending', () => {
  it('replaces the pending proposal and asks again', () => {
    const first = proposed('select kepler');
    const step = send(first, 'actually, select tesla');
    expect(step.session.messages[1].confirmation).toBe('replaced');
    expect(step.session.pending?.command).toEqual({ kind: 'select', systemId: 'tesla' });
    expect(step.session.pending?.messageId).toBe(3);
    expect(lastMessage(step.session).text).toMatch(/Proceed\?$/);
  });

  it('keeps the old proposal when the new input is not a command', () => {
    const step = send(proposed('select kepler'), 'hmm, let me think');
    expect(step.session.pending?.messageId).toBe(1);
    expect(lastMessage(step.session).text).toContain(
      'Still waiting on: **Plot route to Kepler-186 — 1 hop, 3 EN**. Confirm or Cancel?'
    );
  });

  it('keeps the old proposal when the new command is refused', () => {
    const step = send(proposed('select kepler'), 'warp');
    expect(step.session.pending?.messageId).toBe(1);
    expect(step.session.messages[1].confirmation).toBe('pending');
    expect(lastMessage(step.session).text).toContain('No route is plotted');
    expect(lastMessage(step.session).text).toContain('Still waiting on');
  });
});

describe('unsafe speech acts never become commands', () => {
  it.each(["don't scan", "Don't scan.", "I don't want to scan.", 'Do not scan.', 'never scan'])(
    '%s is refused with no proposal',
    (text) => {
      const { session } = send(EMPTY_COPILOT_SESSION, text);
      expect(session.pending).toBeNull();
      expect(lastMessage(session).text).toContain("won't do that");
      expect(session.messages[0].interpretation).toMatch(/^negated_command:/);
    }
  );

  it.each(['Can I scan?', 'Should I scan?', 'scan?'])(
    '%s is a question: it is answered, and never proposed',
    (text) => {
      const { session } = send(EMPTY_COPILOT_SESSION, text);
      expect(session.pending).toBeNull();
      expect(lastMessage(session).text).not.toContain('Proceed?');
      expect(session.messages[0].interpretation).toMatch(/^question:/);
    }
  );

  it("'If we scan, what happens?' is conditional with no proposal", () => {
    const { session } = send(EMPTY_COPILOT_SESSION, 'If we scan, what happens?');
    expect(session.pending).toBeNull();
    expect(lastMessage(session).text).toContain("'if'");
    expect(session.messages[0].interpretation).toMatch(/^conditional:/);
  });

  it('Maybe we should scan is a suggestion with no proposal', () => {
    const { session } = send(EMPTY_COPILOT_SESSION, 'Maybe we should scan');
    expect(session.pending).toBeNull();
    expect(lastMessage(session).text).toContain('clear order');
    expect(session.messages[0].interpretation).toMatch(/^suggestion:/);
  });

  it('keeps a pending proposal alive when the input is not a command', () => {
    const session = proposed('select kepler');
    const step = send(session, "don't scan");
    expect(step.session.pending?.messageId).toBe(1);
    expect(lastMessage(step.session).text).toContain("won't do that");
    expect(lastMessage(step.session).text).toContain('Still waiting on');
  });

  it('still parses polite commands after normalization, and mines them without a proposal', () => {
    const state = buildCopilotState({ gamePhase: 'LANDED_MINING', selectedBodyId: 'sol-earth' });
    const step = send(EMPTY_COPILOT_SESSION, "I'd like to mine iron", state);
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([
      { type: 'SELECT_MINING_ELEMENT', payload: { elementSymbol: 'Fe' } },
    ]);
  });

  it('existing commands still work', () => {
    const { session } = send(EMPTY_COPILOT_SESSION, 'select kepler');
    expect(session.pending?.command).toEqual({ kind: 'select', systemId: 'kepler-186' });
  });
});

describe('transcript', () => {
  it('records time, phase, location, raw input, parse, confirmation and replies', () => {
    const asked = send(EMPTY_COPILOT_SESSION, 'select kepler').session;
    const done = send(asked, 'yes').session;
    const text = formatCopilotTranscript(done, { seed: 'copilot-test', exportedAtMs: NOW });
    expect(text).toContain('Ship Co-Pilot session transcript');
    expect(text).toContain('Seed: copilot-test');
    expect(text).toContain('Exported: 2026-01-02T03:04:05.000Z');
    expect(text).toContain('Messages: 4');
    expect(text).toContain('[2026-01-02T03:04:05.000Z] USER | STAR_SYSTEM_HUB @ sol');
    expect(text).toContain('  select kepler');
    expect(text).toContain('  parsed: Plot route to Kepler-186 — 1 hop, 3 EN');
    expect(text).toContain('CO-PILOT | STAR_SYSTEM_HUB @ sol | confirmation: confirmed');
    expect(text).toContain('  parsed: confirm');
  });

  it('lists card rows under the reply', () => {
    const done = send(EMPTY_COPILOT_SESSION, 'tell me about tesla').session;
    const text = formatCopilotTranscript(done, { seed: 's', exportedAtMs: NOW });
    expect(text).toContain('  - Safety: Unsafe');
    expect(text).toContain('  - From here: 2 hops, 7 EN · 7.0 LY');
  });
});
