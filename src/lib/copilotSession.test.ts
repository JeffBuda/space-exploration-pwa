/**
 * Co-Pilot session state machine: the two-step confirmation gate (Confirm / yes vs.
 * Cancel / no), replacement of a pending proposal, stale-proposal refusal and the
 * exported transcript.
 */
import { describe, it, expect } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { pendingPlanSteps } from '@/test/copilotPlanHelpers';
import { COPILOT_ADVISOR } from '@/starbot';
import { applyActions } from './copilotPlanSupport';
import { MINIGAME_DEFS } from '@/minigames';
import {
  EMPTY_COPILOT_SESSION,
  cancelPending,
  confirmPending,
  formatCopilotTranscript,
  submitCopilotInput,
  type CopilotSession,
} from './copilotSession';

const NOW = Date.UTC(2026, 0, 2, 3, 4, 5);

/** A plotted route: "clear route" is a change that still asks "Proceed?" (select no longer does). */
const ROUTED = buildCopilotState({ activeRoute: ['kepler-186'] });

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
    const step = send(EMPTY_COPILOT_SESSION, 'Hey! please clear my route', ROUTED);
    expect(step.actions).toEqual([]);
    expect(step.effect).toBeNull();
    const [user, copilot] = step.session.messages;
    expect(user).toMatchObject({
      id: 0,
      role: 'user',
      text: 'Hey! please clear my route',
      interpretation: 'Clear the route',
      gamePhase: 'STAR_SYSTEM_HUB',
      locationId: 'sol',
    });
    expect(copilot).toMatchObject({
      id: 1,
      role: 'copilot',
      text: 'I understood: **Clear the route**. Proceed?',
      confirmation: 'pending',
    });
    expect(step.session.pending).toMatchObject({ messageId: 1, command: { kind: 'clear_route' } });
  });

  it('holds a typo-read mining order for confirmation, showing the corrected verb (US-CP-04)', () => {
    const landed = buildCopilotState({ gamePhase: 'LANDED_MINING', selectedBodyId: 'sol-earth' });
    const step = send(EMPTY_COPILOT_SESSION, 'mien iron', landed);
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toMatchObject({ command: { kind: 'mine', symbol: 'Fe' } });
    expect(step.session.messages[1].text).toContain('Did you mean “mine”?');
    expect(step.session.messages[1].text).toContain('Proceed?');
  });

  it("answers a typo'd advice ask at once, with no proposal (US-CP-04)", () => {
    const step = send(EMPTY_COPILOT_SESSION, 'what should i di next');
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([]);
    expect(step.session.messages[1].text.length).toBeGreaterThan(0);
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

  it('answers a bare greeting plainly (no clock injected), with no pending proposal', () => {
    const { session } = send(EMPTY_COPILOT_SESSION, 'hello there');
    expect(session.pending).toBeNull();
    expect(lastMessage(session).text).toMatch(/^Hello\. I'm StarBot/);
  });

  it('replies with examples when nothing is a command', () => {
    const { session } = send(EMPTY_COPILOT_SESSION, 'hello there, nice weather');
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
    const step = send(proposed('clear route', ROUTED), word, ROUTED);
    expect(step.actions).toEqual([{ type: 'CLEAR_ROUTE' }]);
    expect(step.session.pending).toBeNull();
    expect(step.session.messages[1].confirmation).toBe('confirmed');
    expect(lastMessage(step.session).text).toContain('Route cleared');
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
    const session = proposed('clear route', ROUTED);
    const stale = buildCopilotState({ gamePhase: 'PIRATE_LOSS', activeRoute: ['kepler-186'] });
    const step = send(session, 'yes', stale);
    expect(step.actions).toEqual([]);
    expect(step.session.messages[1].confirmation).toBe('blocked');
    expect(lastMessage(step.session).text).toContain(
      "I can't do that now. Route planning is locked"
    );
    expect(step.session.pending).toBeNull();
  });

  it('carries the telemetry card through at once, and downloads the transcript without asking', () => {
    const info = send(EMPTY_COPILOT_SESSION, 'tell me about tesla');
    expect(lastMessage(info.session).card?.title).toBe('Tesla');
    const download = send(EMPTY_COPILOT_SESSION, 'export --file');
    expect(download.effect).toBe('download_transcript');
    expect(download.session.pending).toBeNull();
  });
});

describe('cancelling', () => {
  it.each(['no', 'n', 'cancel', 'abort'])('typing "%s" drops the proposal', (word) => {
    const step = send(proposed('clear route', ROUTED), word, ROUTED);
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
    expect(step.session.messages[1].confirmation).toBe('cancelled');
    expect(lastMessage(step.session).text).toBe('Cancelled.');
  });

  it('the [Cancel] button does the same', () => {
    const step = cancelPending(proposed('clear route', ROUTED), ROUTED, NOW);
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
    const first = proposed('clear route', ROUTED);
    const step = send(first, 'actually, save route', ROUTED);
    expect(step.session.messages[1].confirmation).toBe('replaced');
    expect(step.session.pending?.command).toEqual({ kind: 'save_route' });
    expect(step.session.pending?.messageId).toBe(3);
    expect(lastMessage(step.session).text).toMatch(/Proceed\?$/);
  });

  it('keeps the old proposal when the new input is not a command', () => {
    const step = send(proposed('clear route', ROUTED), 'hmm, let me think', ROUTED);
    expect(step.session.pending?.messageId).toBe(1);
    expect(lastMessage(step.session).text).toContain(
      'Still waiting on: **Clear the route**. Confirm or Cancel?'
    );
  });

  it('keeps the old proposal when the new command is refused', () => {
    const step = send(proposed('clear route', ROUTED), 'land', ROUTED);
    expect(step.session.pending?.messageId).toBe(1);
    expect(step.session.messages[1].confirmation).toBe('pending');
    expect(lastMessage(step.session).text).toContain('Landing needs you to be orbiting');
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

  it('"stop mining iron" never dispatches a mining action, even landed (US-CP-02)', () => {
    const landed = buildCopilotState({
      gamePhase: 'LANDED_MINING',
      selectedBodyId: 'sol-earth',
    });
    const step = send(EMPTY_COPILOT_SESSION, 'stop mining iron', landed);
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
    expect(lastMessage(step.session).text).toContain("won't do that");
    expect(step.session.messages[0].interpretation).toMatch(/^negated_command:/);
  });

  it.each(['Can I scan?', 'Should I scan?', 'scan?'])(
    '%s is a question: it is answered, and never proposed',
    (text) => {
      const { session } = send(EMPTY_COPILOT_SESSION, text);
      expect(session.pending).toBeNull();
      expect(lastMessage(session).text).not.toContain('not a command');
      expect(lastMessage(session).text).toMatch(/^(That's possible now|Not right now)/);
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
    const session = proposed('clear route', ROUTED);
    const step = send(session, "don't scan", ROUTED);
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

  it('existing commands still work, and a harmless one runs without asking', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'select kepler');
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([{ type: 'PLOT_ROUTE_NODE', payload: { nodeId: 'kepler-186' } }]);
  });
});

describe('copying the chat log', () => {
  /** A session with one finished exchange, so there is something to copy. */
  function talked() {
    return send(send(EMPTY_COPILOT_SESSION, 'status').session, 'yes').session;
  }

  it.each([
    'Copy this chat.',
    'Copy the chat log.',
    'Copy our conversation.',
    'Export this transcript.',
    'Can you copy the chat log?',
  ])('"%s" copies at once, with no confirmation and no success claim yet', (text) => {
    const step = send(talked(), text);
    expect(step.effect).toBe('copy_transcript');
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
    expect(lastMessage(step.session).text).toBe('Copying this conversation to the clipboard…');
  });

  it('copies nothing when the conversation is empty', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'Copy this chat.');
    expect(step.effect).toBeNull();
    expect(step.session.pending).toBeNull();
    expect(lastMessage(step.session).text).toContain('nothing to copy yet');
  });

  it('a negated copy request never copies', () => {
    const step = send(talked(), "Don't copy the chat log.");
    expect(step.effect).toBeNull();
    expect(step.session.pending).toBeNull();
    expect(lastMessage(step.session).text).toContain("won't do that");
  });
});

describe('transcript', () => {
  it('lists timestamped USER / CO-PILOT blocks in order, with no internal metadata', () => {
    const asked = send(EMPTY_COPILOT_SESSION, 'clear route', ROUTED).session;
    const done = send(asked, 'yes', ROUTED).session;
    const text = formatCopilotTranscript(done, { seed: 'copilot-test', exportedAtMs: NOW });
    expect(text).toContain('Ship Co-Pilot session transcript');
    expect(text).toContain('Seed: copilot-test');
    expect(text).toContain('Exported: 2026-01-02T03:04:05.000Z');
    expect(text).toContain('Messages: 4');
    expect(text).toContain('[2026-01-02T03:04:05.000Z] USER\n  clear route');
    expect(text).toContain('[2026-01-02T03:04:05.000Z] CO-PILOT\n  Route cleared');
    expect(text.indexOf('USER')).toBeLessThan(text.indexOf('CO-PILOT'));
    expect(text).not.toContain('parsed:');
    expect(text).not.toContain('confirmation:');
    expect(text).not.toContain('STAR_SYSTEM_HUB @');
  });

  it('handles an empty transcript', () => {
    const text = formatCopilotTranscript(EMPTY_COPILOT_SESSION, {
      seed: 's',
      exportedAtMs: NOW,
    });
    expect(text).toContain('Messages: 0');
    expect(text).not.toContain('USER');
  });

  it('lists card rows under the reply', () => {
    const done = send(EMPTY_COPILOT_SESSION, 'tell me about tesla').session;
    const text = formatCopilotTranscript(done, { seed: 's', exportedAtMs: NOW });
    expect(text).toContain('  - Spaceport: No');
    expect(text).toContain('  - From here: 2 hops, 2 EN · 7.0 LY');
  });
});

describe('phase plumbing through the confirmation gate (CBS-1)', () => {
  it('"start" then "yes" leaves the install gate', () => {
    const state = buildCopilotState({ gamePhase: 'INSTALL_GATE' });
    const session = proposed('start', state);
    const step = send(session, 'yes', state);
    expect(step.actions).toEqual([
      { type: 'COMPLETE_INSTALL', payload: { isStandalone: true, existingRun: false } },
    ]);
  });

  it('"undock" reaches the system hub at once, with nothing to confirm', () => {
    const state = buildCopilotState({ gamePhase: 'SPACEPORT_WELCOME' });
    const step = send(EMPTY_COPILOT_SESSION, 'undock', state);
    expect(step.actions).toEqual([{ type: 'UNDOCK_TO_ORBIT' }]);
    expect(step.session.pending).toBeNull();
  });

  it('"leave orbit" then "yes" returns to the hub without naming a body', () => {
    const state = buildCopilotState({ gamePhase: 'ORBITING_BODY', selectedBodyId: 'sol-earth' });
    const step = send(proposed('leave orbit', state), 'yes', state);
    expect(step.actions).toEqual([{ type: 'BACK_TO_SYSTEM' }]);
  });

  it('"continue" then "yes" accepts the pirate toll', () => {
    const state = buildCopilotState({ gamePhase: 'PIRATE_LOSS', cargo: {} });
    const step = send(proposed('continue', state), 'yes', state);
    expect(step.actions).toEqual([
      { type: 'ACKNOWLEDGE_PIRATE_LOSS', payload: { destinationHasSpaceport: true } },
    ]);
  });
});

describe('bounded waits (CBS-2)', () => {
  it('"wait" releases one TICK that arrives, with nothing to confirm', () => {
    const state = buildCopilotState({
      gamePhase: 'IN_TRANSIT',
      activeHop: {
        fromNodeId: 'sol',
        toNodeId: 'kepler-186',
        remainingSeconds: 90,
        totalSeconds: 90,
        energyCost: 3,
      },
    });
    const step = send(EMPTY_COPILOT_SESSION, 'wait', state);
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([{ type: 'TICK', payload: { deltaMs: 90000, deltaSeconds: 90 } }]);
    expect(lastMessage(step.session).text).toContain('Arrived at Kepler-186.');
  });

  it('a negated wait is refused outright, with nothing to confirm', () => {
    const state = buildCopilotState({ currentEnergy: 0 });
    const { session } = send(EMPTY_COPILOT_SESSION, "don't wait", state);
    expect(session.pending).toBeNull();
    expect(lastMessage(session).text).toContain("I won't do that");
  });
});

describe('rolling the d100 (CBS-3)', () => {
  /** A landing run over Earth whose seeded d100 roll succeeds. */
  function landingState(): GameState {
    for (let attempt = 1; attempt <= 50; attempt += 1) {
      const key = `copilot-test::MINING_PROBE_LANDER::sol-earth|planet::${String(attempt)}`;
      if (!MINIGAME_DEFS.MINING_PROBE_LANDER.assistRoll(key).succeeded) continue;
      return buildCopilotState({
        gamePhase: 'MINIGAME',
        selectedBodyId: 'sol-earth',
        minigames: {
          attempts: {},
          lastAssist: null,
          active: {
            kind: 'MINING_PROBE_LANDER',
            key,
            attempt,
            context: 'sol-earth|planet',
            subject: 'sol-earth',
            traits: MINIGAME_DEFS.MINING_PROBE_LANDER.traits,
          },
        },
      });
    }
    throw new Error('no landing attempt with a winning roll');
  }

  it('"roll" releases the MINIGAME_ASSIST and its claim at once, with nothing to confirm', () => {
    const state = landingState();
    const step = send(EMPTY_COPILOT_SESSION, 'roll', state);
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([
      { type: 'MINIGAME_ASSIST' },
      { type: 'MINIGAME_ACKNOWLEDGE_RESULT' },
    ]);
    expect(lastMessage(step.session).text).toContain('landed');
  });

  it('a result the screen already finished is what "what should I do next?" asks you to claim', () => {
    const held = applyActions(landingState(), [{ type: 'MINIGAME_ASSIST' }]);
    expect(held.minigames.pendingResult).not.toBeNull();
    const step = submitCopilotInput(
      EMPTY_COPILOT_SESSION,
      'what should I do next?',
      held,
      NOW,
      () => 0,
      COPILOT_ADVISOR
    );
    expect(pendingPlanSteps(step.session)[0]).toBe('acknowledge result');
    expect(lastMessage(step.session).text).not.toContain('Roll the d100');
  });
});

describe('local inspection questions (CBS-4)', () => {
  it.each(["what's here", 'what is here?', 'list bodies'])(
    '"%s" answers at once with no proposal and no actions',
    (text) => {
      const step = send(EMPTY_COPILOT_SESSION, text);
      expect(step.actions).toEqual([]);
      expect(step.session.pending).toBeNull();
      expect(lastMessage(step.session).text).toContain('Earth');
      expect(lastMessage(step.session).text).toContain('unscanned');
    }
  );

  it('"what planets are here?" answers at once with the planets and moons card', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'what planets are here?');
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
    expect(lastMessage(step.session).text).toContain('has 2 bodies');
  });

  it('"tell me about Earth?" answers body info at once, leaking nothing unscanned', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'tell me about Earth?');
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
    expect(lastMessage(step.session).text).toContain("hasn't been scanned yet");
    expect(lastMessage(step.session).text).not.toContain('Iron');
  });

  it('"what can I mine here" on a scanned surface answers at once', () => {
    const state = buildCopilotState({
      gamePhase: 'LANDED_MINING',
      selectedBodyId: 'sol-earth',
      scannedBodyIds: ['sol-earth'],
      discoveredElementIds: [26],
    });
    const step = send(EMPTY_COPILOT_SESSION, 'what can I mine here?', state);
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
    expect(lastMessage(step.session).text).toContain('Iron (Fe)');
    expect(lastMessage(step.session).text).toContain('Carbon (C, undiscovered)');
  });

  it('an unrecognized question gets the helpful fallback, not the old refusal', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'what is the meaning of this?');
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
    const text = lastMessage(step.session).text;
    expect(text).not.toContain("That's a question, not a command");
    expect(text).not.toContain('not a command');
    expect(text).toContain('where am I');
    expect(text).toContain("what's here");
    expect(text).toContain('what can I mine here');
    expect(text).toContain('status');
    expect(text).toContain('what should I do next?');
  });
});
