/**
 * The whole-line commands (`clear`, `time`, `date`, `chart`, `systems`, `route`, `credits`,
 * `list …`): what each does, that they are commands only as a whole line, and that the lines
 * around them read exactly as before.
 */
import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { MINIGAME_DEFS } from '@/minigames';
import {
  EXACT_COMMANDS,
  EXACT_REWRITES,
  exactKey,
  LIST_TOPICS,
  matchExactCommand,
} from './copilotExactCommands';
import { planCopilotCommand } from './copilotPlanner';
import { EMPTY_COPILOT_SESSION, submitCopilotInput, type CopilotStep } from './copilotSession';
import type { CopilotSession } from './copilotTypes';
import { getLocalTimeContext } from './localTime';
import { parseCopilotCommand } from './shipCopilotParser';

const FIXED_DRAW = (): number => 0.5;
const BASE = buildCopilotState();

function send(
  session: CopilotSession,
  input: string,
  state: GameState = BASE,
  nowMs = 0
): CopilotStep {
  return submitCopilotInput(session, input, state, nowMs, FIXED_DRAW);
}

function lastReply(step: CopilotStep): string {
  return step.session.messages.at(-1)?.text ?? '';
}

function kindOf(input: string, state: GameState = BASE): string | null {
  return parseCopilotCommand(input, state)?.command?.kind ?? null;
}

describe('the whole-line table', () => {
  it('keys every phrase once, so no two entries claim one line', () => {
    const keys = [...EXACT_COMMANDS, ...EXACT_REWRITES].flatMap((entry) =>
      entry.inputs.map(exactKey)
    );
    expect(keys.filter((key, index) => keys.indexOf(key) !== index)).toEqual([]);
  });

  it('ignores case, punctuation, apostrophes and the words please, the and my', () => {
    for (const line of ['TIME', 'Time?', 'please, time!', "What's the time?", 'WHATS   TIME']) {
      expect(matchExactCommand(line), line).toEqual({ kind: 'command', command: { kind: 'time' } });
    }
  });

  it('can list every topic it names', () => {
    for (const topic of LIST_TOPICS) {
      const line = `list ${topic}`;
      expect(matchExactCommand(line) ?? kindOf(line), line).not.toBeNull();
    }
  });

  it('answers to nothing but the whole line', () => {
    for (const line of [
      'time travel',
      'what time is it in Tokyo',
      'route to nowhere',
      'list foo',
    ]) {
      expect(matchExactCommand(line), line).toBeNull();
    }
  });

  it('leaves the lines that held these words as they were', () => {
    expect(kindOf('route Kepler-186')).toBe('select');
    expect(kindOf('advance time')).toBe('wait');
    expect(kindOf('clear route')).toBe('clear_route');
    expect(kindOf('fast forward')).toBe('wait');
    expect(kindOf('list contracts')).toBe('contracts_available');
  });
});

describe('clear', () => {
  const talked = send(send(EMPTY_COPILOT_SESSION, 'status').session, 'cargo').session;

  it('empties the chat and leaves one line', () => {
    const step = send(talked, 'clear');
    expect(step.session.messages.map((message) => message.text)).toEqual(['Chat cleared.']);
    expect(step.actions).toEqual([]);
    expect(step.effect).toBeNull();
  });

  it('drops a proposal that was waiting and forgets the references, but keeps the confirmation setting', () => {
    const routed = buildCopilotState({ activeRoute: ['kepler-186'] });
    const asked = send({ ...talked, confirmations: true }, 'warp', routed).session;
    expect(asked.pending).not.toBeNull();
    const step = send({ ...asked, confirmations: false }, 'clear', routed);
    expect(step.session.pending).toBeNull();
    expect(step.session.context.lastEntities).toEqual([]);
    expect(step.session.confirmations).toBe(false);
  });

  it('never clears for a question, a suggestion, a negation or a condition', () => {
    for (const line of [
      'can you clear the chat?',
      "don't clear",
      'maybe I should clear',
      'if you can, clear',
    ]) {
      const step = send(talked, line);
      expect(step.session.messages.length, line).toBeGreaterThan(talked.messages.length);
      expect(lastReply(step), line).not.toBe('Chat cleared.');
    }
  });

  it('is never a part of a compound line', () => {
    const step = send(talked, 'status and clear');
    expect(step.session.messages.length).toBeGreaterThan(talked.messages.length);
    expect(lastReply(step)).toContain('give it on its own');
  });
});

describe('time and date', () => {
  const at = (hour: number, minute: number) => new Date(2026, 11, 11, hour, minute).getTime();
  const zone = (ms: number) => getLocalTimeContext(new Date(ms)).timeZone;
  const suffix = (ms: number) => (zone(ms) === null ? '' : ` (${zone(ms)})`);

  it.each([
    [0, 5, '12:05 AM'],
    [9, 7, '9:07 AM'],
    [12, 0, '12:00 PM'],
    [23, 59, '11:59 PM'],
  ])('reads %i:%i as %s on the local clock', (hour, minute, text) => {
    const ms = at(hour, minute);
    expect(lastReply(send(EMPTY_COPILOT_SESSION, 'time', BASE, ms))).toBe(
      `It's ${text}${suffix(ms)}.`
    );
  });

  it('names the weekday, month, day and year', () => {
    const ms = at(15, 5);
    expect(lastReply(send(EMPTY_COPILOT_SESSION, 'date', BASE, ms))).toBe(
      `Today is Friday, December 11, 2026${suffix(ms)}.`
    );
  });

  it('answers the question form at once and proposes nothing', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'What time is it?', BASE, at(8, 30));
    expect(lastReply(step)).toContain("It's 8:30 AM");
    expect(step.session.pending).toBeNull();
  });

  it('answers a time inside a compound line from the same clock', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'status and time', BASE, at(8, 30));
    expect(lastReply(step)).toContain("It's 8:30 AM");
  });

  it('says so, and stays valid, when the planner has no clock', () => {
    const plan = planCopilotCommand({ kind: 'time' }, BASE);
    expect(plan.blocked).toBeNull();
    expect(plan.reply.text).toBe("I can't read the clock from here.");
  });
});

describe('chart, systems and route', () => {
  it('charts the systems one lane away, nearest first, and never an unrevealed one', () => {
    const atKepler = buildCopilotState({ currentLocationId: 'kepler-186' });
    const reply = lastReply(send(EMPTY_COPILOT_SESSION, 'chart', atKepler));
    expect(reply).toContain('Nearby systems from Kepler-186:');
    expect(reply.indexOf('Sol')).toBeLessThan(reply.indexOf('Tesla'));
    expect(reply).toMatch(/Sol · 3 LY · \d+ EN/);
    expect(reply).not.toContain('Ghost');
  });

  it('says when no lane is charted, and does not guess the lanes of a system never scanned', () => {
    const unscanned = buildCopilotState({ currentLocationId: 'tesla', scannedSystemIds: [] });
    const reply = lastReply(send(EMPTY_COPILOT_SESSION, 'chart', unscanned));
    expect(reply).toContain('No hyperlanes are charted from Tesla yet');
    expect(reply).not.toContain('Ghost');
  });

  it('lists every charted system by name, marking where you are and what is scanned', () => {
    const reply = lastReply(send(EMPTY_COPILOT_SESSION, 'systems'));
    expect(reply).toContain('Charted systems (3 systems):');
    expect(reply).toContain('Sol (you are here, scanned)');
    expect(reply).toContain('Tesla (unscanned)');
    expect(reply).not.toContain('Ghost');
  });

  it('shows the plotted route, or says there is none', () => {
    expect(lastReply(send(EMPTY_COPILOT_SESSION, 'route'))).toContain('No stops are plotted');
    const routed = buildCopilotState({ activeRoute: ['kepler-186'] });
    expect(lastReply(send(EMPTY_COPILOT_SESSION, 'list route', routed))).toContain(
      'Sol → Kepler-186'
    );
  });
});

describe('credits and list', () => {
  it('reports the credit balance', () => {
    expect(lastReply(send(EMPTY_COPILOT_SESSION, 'credits'))).toBe('Credits: 1,000 CR.');
  });

  it('names what `list` can show', () => {
    const reply = lastReply(send(EMPTY_COPILOT_SESSION, 'ls'));
    for (const topic of LIST_TOPICS) expect(reply).toContain(topic);
  });

  it('lists only the moons, with the right plural', () => {
    expect(lastReply(send(EMPTY_COPILOT_SESSION, 'list moons'))).toContain('In Sol (1 moon).');
    const noMoons = buildCopilotState({
      universeBodies: {
        sol: (BASE.universeBodies.sol ?? []).filter((body) => body.kind !== 'moon'),
      },
    });
    expect(lastReply(send(EMPTY_COPILOT_SESSION, 'list moons', noMoons))).toContain(
      'No moons charted here.'
    );
    expect(lastReply(send(EMPTY_COPILOT_SESSION, 'list planets'))).toContain('In Sol (2 bodies)');
  });

  it('reads ls as list', () => {
    expect(lastReply(send(EMPTY_COPILOT_SESSION, 'ls cargo'))).toBe(
      lastReply(send(EMPTY_COPILOT_SESSION, 'cargo'))
    );
  });

  it('lists recent expenses and income from the financial ledger', () => {
    const state = buildCopilotState({
      financialLedger: [
        {
          id: 'a',
          timestampElapsedSeconds: 3600,
          kind: 'MAINTENANCE_BILL',
          deltaCredits: -5,
          balanceAfter: 995,
          systemId: 'sol',
          description: 'Hourly maintenance at Sol (-5 CR)',
        },
        {
          id: 'b',
          timestampElapsedSeconds: 3700,
          kind: 'MARKET_SELL',
          deltaCredits: 42,
          balanceAfter: 1037,
          systemId: 'sol',
          description: 'Sold 2 × Fe (+42 CR)',
        },
      ],
    });
    const expenses = lastReply(send(EMPTY_COPILOT_SESSION, 'ls expenses', state));
    expect(expenses).toContain('MAINTENANCE_BILL');
    expect(expenses).toContain('Pending unbilled');
    expect(lastReply(send(EMPTY_COPILOT_SESSION, 'expenses', state))).toBe(expenses);
    const income = lastReply(send(EMPTY_COPILOT_SESSION, 'list income', state));
    expect(income).toContain('MARKET_SELL');
    expect(income).not.toContain('MAINTENANCE_BILL');
  });

  it('reports finances: limit, hourly rate, pending bill and runway', () => {
    const reply = lastReply(send(EMPTY_COPILOT_SESSION, 'finances'));
    expect(reply).toContain('bankruptcy below -100 CR');
    expect(reply).toContain('CR/hr');
    expect(reply).toContain('Runway:');
    expect(lastReply(send(EMPTY_COPILOT_SESSION, 'maintenance'))).toBe(reply);
    expect(lastReply(send(EMPTY_COPILOT_SESSION, 'runway'))).toBe(reply);
  });

  it('a question about expenses is answered, never runs a command', () => {
    const reply = lastReply(send(EMPTY_COPILOT_SESSION, 'what are my expenses?'));
    expect(reply).not.toContain('Recent expenses:');
  });
});

describe('list credits: the five most recent movements', () => {
  const ledger = Array.from({ length: 7 }, (_, index) => ({
    id: `m${index}`,
    timestampElapsedSeconds: 3600 + index * 60,
    kind: 'OTHER' as const,
    deltaCredits: -(index + 1),
    balanceAfter: 1000 - (index + 1),
    systemId: 'sol',
    description: `Movement ${index}`,
  }));

  it('lists the newest five under the balance', () => {
    const reply = lastReply(
      send(EMPTY_COPILOT_SESSION, 'list credits', buildCopilotState({ financialLedger: ledger }))
    );
    expect(reply).toContain('Credits: 1,000 CR. Recent movements:');
    expect(reply).toContain('Movement 6');
    expect(reply).toContain('Movement 2');
    expect(reply).not.toContain('Movement 1');
    expect(reply).not.toContain('Movement 0');
  });

  it('leaves bare "credits" as the balance alone, and says so when the ledger is empty', () => {
    const state = buildCopilotState({ financialLedger: ledger });
    expect(lastReply(send(EMPTY_COPILOT_SESSION, 'credits', state))).toBe('Credits: 1,000 CR.');
    expect(lastReply(send(EMPTY_COPILOT_SESSION, 'ls credits'))).toContain(
      'No credit movements recorded yet.'
    );
  });
});

describe('list energy: recent travel that spent Energy', () => {
  it('lists flown hops newest first, at the lane cost', () => {
    const state = buildCopilotState({ visitedSystemIds: ['sol', 'kepler-186', 'tesla'] });
    const reply = lastReply(send(EMPTY_COPILOT_SESSION, 'ls energy', state));
    expect(reply).toContain('Energy: 100 / 100 EN.');
    expect(reply).toContain('• Warp Kepler-186 → Tesla: -1 EN');
    expect(reply).toContain('• Warp Sol → Kepler-186: -1 EN');
    expect(reply.indexOf('Kepler-186 → Tesla')).toBeLessThan(reply.indexOf('Sol → Kepler-186'));
    expect(lastReply(send(EMPTY_COPILOT_SESSION, 'energy', state))).not.toContain('Warp');
  });

  it('leads with the hop in flight and caps the list at five', () => {
    const flying = buildCopilotState({
      gamePhase: 'IN_TRANSIT',
      activeHop: { fromNodeId: 'sol', toNodeId: 'kepler-186', remainingSeconds: 60, energyCost: 9 },
      visitedSystemIds: ['sol', 'kepler-186', 'tesla', 'sol', 'kepler-186', 'tesla'],
    });
    const reply = lastReply(send(EMPTY_COPILOT_SESSION, 'list energy', flying));
    expect(reply).toContain('• Warp Sol → Kepler-186: -9 EN (in transit)');
    expect(reply.split('\n').filter((line) => line.startsWith('•')).length).toBe(5);
  });

  it('says so when no travel is recorded yet', () => {
    expect(lastReply(send(EMPTY_COPILOT_SESSION, 'list energy'))).toContain(
      'No warp travel recorded yet.'
    );
  });
});

describe('leave: one step back, whatever that is here', () => {
  const landed = buildCopilotState({
    gamePhase: 'LANDED_MINING',
    selectedBodyId: 'sol-earth',
    scannedBodyIds: ['sol-earth'],
  });
  const orbiting = buildCopilotState({
    gamePhase: 'ORBITING_BODY',
    selectedBodyId: 'sol-earth',
    scannedBodyIds: ['sol-earth'],
  });

  it('takes off when landed, asks first, and runs nothing yet', () => {
    const plan = planCopilotCommand({ kind: 'leave' }, landed);
    expect(plan.actions.map((action) => action.type)).toEqual(['TAKE_OFF']);
    const step = send(EMPTY_COPILOT_SESSION, 'leave', landed);
    expect(step.actions).toEqual([]);
    expect(step.session.pending?.command.kind).toBe('leave');
  });

  it('returns to the system hub from orbit', () => {
    const plan = planCopilotCommand({ kind: 'leave' }, orbiting);
    expect(plan.actions.map((action) => action.type)).toEqual(['BACK_TO_SYSTEM']);
  });

  it('undocks from a spaceport', () => {
    const docked = buildCopilotState({ gamePhase: 'SPACEPORT_WELCOME' });
    const plan = planCopilotCommand({ kind: 'leave' }, docked);
    expect(plan.actions.map((action) => action.type)).toEqual(['UNDOCK_TO_ORBIT']);
  });

  it('says there is nowhere to step back to at the hub, and offers what fits', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'leave', BASE);
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
    const reply = lastReply(step);
    expect(reply).toContain('no step back');
    expect(reply).toContain('"warp"');
    expect(reply).toContain('"chart"');
    expect(reply).toContain('"port"');
  });

  it('says a finished minigame result must be claimed before leaving', () => {
    const held = buildCopilotState({
      gamePhase: 'MINIGAME',
      minigames: {
        attempts: {},
        lastAssist: null,
        lastResult: null,
        active: {
          kind: 'ORBITAL_PLANET_SCANR',
          key: 'k',
          attempt: 1,
          context: 'sol-earth',
          subject: 'sol-earth',
          traits: MINIGAME_DEFS.ORBITAL_PLANET_SCANR.traits,
        },
        pendingResult: {
          result: {
            kind: 'ORBITAL_PLANET_SCANR',
            context: 'sol-earth',
            subject: 'sol-earth',
            won: true,
            finalMode: 'WON',
          },
          outcome: { key: 'k', assisted: true },
        },
      },
    });
    const step = send(EMPTY_COPILOT_SESSION, 'leave', held);
    expect(step.actions).toEqual([]);
    expect(lastReply(step)).toContain('acknowledge result');
  });

  it('refuses mid-hop, and a negation or question never runs it', () => {
    const flying = buildCopilotState({
      gamePhase: 'IN_TRANSIT',
      activeHop: { fromNodeId: 'sol', toNodeId: 'kepler-186', remainingSeconds: 60, energyCost: 3 },
    });
    expect(lastReply(send(EMPTY_COPILOT_SESSION, 'leave', flying))).toContain('mid-hop');
    for (const line of ["don't leave", 'can i leave?']) {
      const step = send(EMPTY_COPILOT_SESSION, line, landed);
      expect(step.actions, line).toEqual([]);
      expect(step.session.pending, line).toBeNull();
    }
  });

  it('names the way out on screens with no step back', () => {
    const cases: readonly (readonly [string, GameState])[] = [
      ['MINIGAME', buildCopilotState({ gamePhase: 'MINIGAME' })],
      ['PIRATE_LOSS', buildCopilotState({ gamePhase: 'PIRATE_LOSS' })],
      ['INSTALL_GATE', buildCopilotState({ gamePhase: 'INSTALL_GATE' })],
      ['END_GAME', buildCopilotState({ gamePhase: 'END_GAME' })],
    ];
    for (const [phase, state] of cases) {
      const plan = planCopilotCommand({ kind: 'leave' }, state);
      expect(plan.actions, phase).toEqual([]);
      expect(plan.blocked, phase).toContain('Try:');
    }
  });

  it('keeps the specific phrases meaning what they meant', () => {
    expect(kindOf('leave orbit', orbiting)).toBe('back');
    expect(kindOf('leave spaceport', buildCopilotState({ gamePhase: 'SPACEPORT_WELCOME' }))).toBe(
      'undock'
    );
  });
});

describe('colonies: list, status, establish, finish', () => {
  it.each([['ls colonies'], ['list colonies']])('matches %s to the colony list', (line) => {
    expect(kindOf(line)).toBe('colonies');
  });

  it('matches colony-status wordings', () => {
    expect(kindOf('colony status')).toBe('colony_status');
    expect(kindOf('can i build a colony here?')).toBe('colony_status');
  });

  it.each([['establish colony'], ['build colony'], ['start colony']])(
    'matches %s as the establishment order',
    (line) => {
      expect(matchExactCommand(line)).toEqual({
        kind: 'command',
        command: { kind: 'colony_establish' },
      });
      expect(kindOf(line)).toBe('colony_establish');
    }
  );

  it.each([['finish colony'], ['complete colony']])('matches %s as the finish order', (line) => {
    expect(matchExactCommand(line)).toEqual({
      kind: 'command',
      command: { kind: 'colony_finish' },
    });
    expect(kindOf(line)).toBe('colony_finish');
  });

  it.each([['remove colony'], ['abandon colony'], ['cancel colony']])(
    'matches %s as the remove order',
    (line) => {
      expect(matchExactCommand(line)).toEqual({
        kind: 'command',
        command: { kind: 'colony_remove' },
      });
      expect(kindOf(line)).toBe('colony_remove');
    }
  );

  it('does not let colony words hijack other commands', () => {
    expect(matchExactCommand('colony Kepler-186')).toBeNull();
    expect(matchExactCommand('establish a route')).toBeNull();
    expect(kindOf('list contracts')).toBe('contracts_available');
  });
});

describe('scan frontier: a system is only scanned from inside it', () => {
  it('never scans: it names the frontier on the chart and how to fly there', () => {
    for (const line of ['scan frontier', 'scan frontier Tesla']) {
      const plan = planCopilotCommand(
        parseCopilotCommand(line, BASE)?.command ?? { kind: 'scan_frontier' },
        BASE
      );
      expect(plan.actions).toEqual([]);
      expect(plan.blocked).toContain('can only be scanned from inside it');
      expect(plan.blocked).toContain('select Tesla');
    }
    const step = send(EMPTY_COPILOT_SESSION, 'scan frontier Tesla', BASE);
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
  });

  it('is distinct from scanning the current system', () => {
    expect(kindOf('scan', BASE)).toBe('scan');
    expect(kindOf('scan frontier')).toBe('scan_frontier');
    expect(kindOf('scan frontier Tesla')).toBe('scan_frontier');
  });

  it('lists several frontiers for the player to name, and suggests scanning here when there are none', () => {
    const two = buildCopilotState({ scannedSystemIds: ['sol'] });
    const listed = planCopilotCommand({ kind: 'scan_frontier' }, two);
    expect(listed.actions).toEqual([]);
    expect(listed.blocked).toContain('Kepler-186');
    expect(listed.blocked).toContain('Tesla');
    expect(listed.blocked).toContain('select <system>');
    const none = buildCopilotState({ revealedNodeIds: ['sol'], scannedSystemIds: [] });
    const empty = planCopilotCommand({ kind: 'scan_frontier' }, none);
    expect(empty.blocked).toContain('Say "scan"');
  });

  it('answers the system the ship is in with "scan", and never runs it from here', () => {
    const unscannedHere = buildCopilotState({ scannedSystemIds: [] });
    const here = planCopilotCommand({ kind: 'scan_frontier', systemId: 'sol' }, unscannedHere);
    expect(here.actions).toEqual([]);
    expect(here.blocked).toContain('You are in Sol. Say "scan"');
    const done = planCopilotCommand({ kind: 'scan_frontier', systemId: 'sol' }, BASE);
    expect(done.blocked).toContain('already scanned');
  });

  it('refuses a scanned or unrevealed target', () => {
    const scanned = planCopilotCommand({ kind: 'scan_frontier', systemId: 'kepler-186' }, BASE);
    expect(scanned.blocked).toContain('not an unscanned frontier');
    expect(scanned.actions).toEqual([]);
    expect(parseCopilotCommand('scan frontier Ghost', BASE)?.command).toBeNull();
  });

  it('a question about it runs nothing', () => {
    const step = send(EMPTY_COPILOT_SESSION, 'can you scan frontier?', BASE);
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
  });
});
