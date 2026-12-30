/**
 * Contextual Co-Pilot replies: each failure reason has its own reply, the offered next steps
 * fit the screen and would run, and no system the player has not revealed is ever named.
 */
import { describe, it, expect } from 'vitest';
import type { GamePhase, GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { UNCLEAR_REFERENCE_TEXT, unparsedReply } from './copilotFallbacks';
import { EMPTY_COPILOT_SESSION, submitCopilotInput } from './copilotSession';
import { parseCopilotCommand } from './shipCopilotParser';

const NOW = Date.UTC(2026, 0, 2, 3, 4, 5);

const GAME_PHASES: readonly GamePhase[] = [
  'INSTALL_GATE',
  'STAR_SYSTEM_HUB',
  'SPACEPORT_WELCOME',
  'SPACEPORT_MARKET',
  'SPACEPORT_JOB_BOARD',
  'IN_TRANSIT',
  'PIRATE_LOSS',
  'ORBITING_BODY',
  'MINIGAME',
  'LANDED_MINING',
  'END_GAME',
];

const YOU_CAN_SAY = 'You can say: ';

/** A hub whose current system is not scanned yet, so `scan` is a real next step. */
const unscannedHub = (): GameState => buildCopilotState({ scannedSystemIds: [] });

/** The reply to one typed line, from a fresh session. */
function replyTo(text: string, state: GameState = unscannedHub()): string {
  const step = submitCopilotInput(EMPTY_COPILOT_SESSION, text, state, NOW, () => 0);
  return step.session.messages.at(-1)?.text ?? '';
}

/** The offered next steps in a reply, or none when the reply has no "You can say" line. */
function nextStepsOf(reply: string): string[] {
  const line = reply.split('\n').find((candidate) => candidate.startsWith(YOU_CAN_SAY));
  return line ? line.slice(YOU_CAN_SAY.length, -1).split(', ') : [];
}

describe('each failure reason has its own reply', () => {
  it('no match: apologises, then offers the steps for this screen', () => {
    const reply = replyTo('hello there, nice weather');
    expect(reply.startsWith("Sorry, I didn't catch a command.\n")).toBe(true);
    expect(nextStepsOf(reply)).toContain('scan');
    expect(reply).not.toContain('export --file');
  });

  it('no match with a goal: names the goal and offers steps', () => {
    const reply = replyTo('I need to get my ship ready for another expedition.');
    expect(reply.startsWith('I can help prepare your ship.\n')).toBe(true);
    expect(nextStepsOf(reply).length).toBeGreaterThan(0);
  });

  it('no match with a destination goal: names the destination', () => {
    const reply = replyTo('Take me somewhere interesting.');
    expect(reply.startsWith('I can help find a destination.\n')).toBe(true);
  });

  it.each([
    ['refuel my ship', "I can't refuel the ship yet."],
    ['pause the game', "I can't pause the game yet."],
    ['Show nearby systems', "I can't list nearby systems yet."],
  ])('unsupported "%s": says the action is not available', (input, lead) => {
    const reply = replyTo(input);
    expect(reply.startsWith(`${lead}\n`)).toBe(true);
    expect(nextStepsOf(reply).join(' ')).not.toMatch(/refuel|repair|upgrade|pause|nearby/);
  });

  it('missing entity: keeps the parser question', () => {
    expect(replyTo('orbit')).toContain('Which body? Bodies here: Earth, Luna.');
  });

  it('unclear reference: asks which one, with no list behind it', () => {
    expect(replyTo('Go to the other one.')).toBe(UNCLEAR_REFERENCE_TEXT);
  });

  it('blocked by game state: explains, then offers steps that would run', () => {
    const reply = replyTo('warp');
    expect(reply.startsWith('No route is plotted.')).toBe(true);
    expect(nextStepsOf(reply)).toContain('select <system>');
    expect(nextStepsOf(reply)).not.toContain('warp');
  });

  it('a negated command gets an acknowledgement, not a command list', () => {
    const reply = replyTo("Don't scan.");
    expect(reply).toContain("I won't do that.");
    expect(reply).not.toContain('You can say');
  });
});

describe('next steps fit the current screen', () => {
  it('the system hub offers scanning and route selection, never mining', () => {
    const steps = nextStepsOf(unparsedReply('xyzzy', unscannedHub()));
    expect(steps).toEqual(expect.arrayContaining(['scan', 'select <system>']));
    expect(steps).not.toContain('mine <element>');
  });

  it('a landed ship offers mining and takeoff', () => {
    const state = buildCopilotState({ gamePhase: 'LANDED_MINING' });
    expect(nextStepsOf(unparsedReply('xyzzy', state))).toEqual(
      expect.arrayContaining(['mine <element>', 'takeoff'])
    );
  });

  it('a ship in transit offers reports, not trading', () => {
    const steps = nextStepsOf(
      unparsedReply('xyzzy', buildCopilotState({ gamePhase: 'IN_TRANSIT' }))
    );
    expect(steps).toEqual(expect.arrayContaining(['status', 'where']));
    expect(steps).not.toContain('market');
  });

  it('the spaceport market offers buying', () => {
    const state = buildCopilotState({ gamePhase: 'SPACEPORT_MARKET' });
    expect(nextStepsOf(unparsedReply('xyzzy', state))).toContain('buy 3 <element>');
  });
});

describe('no step is offered that would not run', () => {
  it.each(GAME_PHASES)('every concrete step on %s parses and is not blocked', (phase) => {
    const state = buildCopilotState({ gamePhase: phase });
    const concrete = nextStepsOf(unparsedReply('xyzzy', state)).filter(
      (step) => !step.includes('<')
    );
    for (const step of concrete) {
      const proposal = parseCopilotCommand(step, state);
      expect({ step, runs: proposal !== null && proposal.rejection === null }).toEqual({
        step,
        runs: true,
      });
    }
  });

  it('never names a system the player has not revealed', () => {
    const reply = replyTo('hello there, nice weather');
    expect(reply).not.toContain('Ghost');
  });
});

describe('replies are deterministic', () => {
  it('the same line and state give the same reply', () => {
    const state = buildCopilotState();
    expect(unparsedReply('refuel now', state)).toBe(unparsedReply('refuel now', state));
    expect(replyTo('take me somewhere', state)).toBe(replyTo('take me somewhere', state));
  });
});

describe('the phrase StarBot just suggested', () => {
  const hub = buildCopilotState();

  it('is offered first, once, among the next steps', () => {
    const reply = unparsedReply('banana hammock', hub, 'port');
    expect(nextStepsOf(reply)[0]).toBe('port');
    expect(nextStepsOf(reply).filter((step) => step === 'port')).toHaveLength(1);
  });

  it('puts docking among the steps of a hub that has a spaceport, and leaves it out of one without', () => {
    expect(nextStepsOf(replyTo('banana hammock', hub))).toContain('port');
    const away = buildCopilotState({ currentLocationId: 'kepler-186' });
    expect(nextStepsOf(replyTo('banana hammock', away))).not.toContain('port');
  });
});
