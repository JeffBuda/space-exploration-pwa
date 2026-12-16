/**
 * StarBot's AutoBot commands: what each phrase parses to, how it runs (confirm, at once or
 * answer), what the planner refuses, and that no other sentence changed. The state is the mini
 * sector of `buildCopilotState`: Sol, Kepler-186 and Tesla are revealed, Ghost is not.
 */
import { describe, expect, it } from 'vitest';
import { INITIAL_AUTOBOT_CHARTER } from '@/engine/autobotCharter';
import type { AutoBotCharter, GameState } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { buildCopilotState } from '@/test/copilotFixture';
import { getCopilotActionPolicy } from './copilotActionPolicy';
import { isAutobotLine } from './copilotAutobotParser';
import { planCopilotCommand } from './copilotPlanner';
import { EMPTY_COPILOT_SESSION, submitCopilotInput } from './copilotSession';
import { parseCopilotCommand } from './shipCopilotParser';

const NOW_MS = 0;
const draw = (): number => 0.5;

function charterOf(change: Partial<AutoBotCharter> = {}): AutoBotCharter {
  return { ...INITIAL_AUTOBOT_CHARTER, mode: 'ACTIVE', statusReason: 'Charter started', ...change };
}

const stateWith = (change: Partial<AutoBotCharter> | null, overrides: Partial<GameState> = {}) =>
  buildCopilotState({ ...(change === null ? {} : { autobot: charterOf(change) }), ...overrides });

const commandOf = (text: string, state: GameState = buildCopilotState()) =>
  parseCopilotCommand(text, state)?.command ?? null;

/** The plan for a line that must parse to a command: a missing command fails the test. */
const planOf = (text: string, state: GameState) => {
  const command = commandOf(text, state);
  if (command === null) throw new Error(`no AutoBot command in “${text}”`);
  return planCopilotCommand(command, state);
};

const say = (text: string, state: GameState = buildCopilotState()) =>
  submitCopilotInput(EMPTY_COPILOT_SESSION, text, state, NOW_MS, draw);

const replyOf = (step: ReturnType<typeof say>): string =>
  step.session.messages
    .filter((message) => message.role === 'copilot')
    .map((message) => message.text)
    .join('\n');

describe('launching a charter', () => {
  it.each([
    ['autobot survey 3 systems', { objective: 'SURVEY_SYSTEMS', targetSystemCount: 3 }],
    ['autobot explore 5 systems', { objective: 'SURVEY_SYSTEMS', targetSystemCount: 5 }],
    ['autobot survey', { objective: 'SURVEY_SYSTEMS', targetSystemCount: 3 }],
    ['autobot survey three systems', { objective: 'SURVEY_SYSTEMS', targetSystemCount: 3 }],
    ['autobot survey 2', { objective: 'SURVEY_SYSTEMS', targetSystemCount: 2 }],
    ['AutoBot: Survey 4 systems, please', { objective: 'SURVEY_SYSTEMS', targetSystemCount: 4 }],
    ['auto bot survey 2 systems', { objective: 'SURVEY_SYSTEMS', targetSystemCount: 2 }],
    ['tell autobot to survey 4 systems', { objective: 'SURVEY_SYSTEMS', targetSystemCount: 4 }],
    ['start autobot survey 3 systems', { objective: 'SURVEY_SYSTEMS', targetSystemCount: 3 }],
    ['autobot scan system', { objective: 'SCAN_CURRENT_SYSTEM' }],
    ['autobot scan this system', { objective: 'SCAN_CURRENT_SYSTEM' }],
    ['autobot scan bodies', { objective: 'SCAN_LOCAL_BODIES', orders: { bodyFilter: 'ALL' } }],
    [
      'autobot scan planets',
      { objective: 'SCAN_LOCAL_BODIES', orders: { bodyFilter: 'PLANETS_ONLY' } },
    ],
    [
      'autobot scan planets only',
      { objective: 'SCAN_LOCAL_BODIES', orders: { bodyFilter: 'PLANETS_ONLY' } },
    ],
    [
      'autobot route to Kepler-186 and scan',
      { objective: 'ROUTE_AND_SCAN', targetSystemId: 'kepler-186' },
    ],
    [
      'autobot route to Tesla and then scan it',
      { objective: 'ROUTE_AND_SCAN', targetSystemId: 'tesla' },
    ],
    ['send autobot to Tesla and scan', { objective: 'ROUTE_AND_SCAN', targetSystemId: 'tesla' }],
    [
      'autobot go to the Sol system and scan',
      { objective: 'ROUTE_AND_SCAN', targetSystemId: 'sol' },
    ],
  ])('%s', (text, launch) => {
    expect(commandOf(text)).toEqual({ kind: 'autobot_launch', launch });
  });

  it('asks before it starts, then dispatches the reducer action', () => {
    const state = buildCopilotState();
    const asked = say('autobot survey 3 systems', state);
    expect(asked.actions).toEqual([]);
    expect(asked.session.pending?.summary).toBe(
      'AutoBot: survey 3 systems, keeping 20 EN in reserve'
    );
    const confirmed = submitCopilotInput(asked.session, 'yes', state, NOW_MS, draw);
    expect(confirmed.actions).toEqual([
      {
        type: 'START_AUTOBOT_CHARTER',
        payload: { objective: 'SURVEY_SYSTEMS', targetSystemCount: 3 },
      },
    ]);
    const next = confirmed.actions.reduce(gameReducer, state);
    expect(next.autobot).toMatchObject({ mode: 'ACTIVE', objective: 'SURVEY_SYSTEMS' });
  });

  it('does not split "route to X and scan" into two commands', () => {
    const asked = say('autobot route to Kepler-186 and scan');
    expect(asked.session.pending?.summary).toBe(
      'AutoBot: route to Kepler-186 and scan, keeping 20 EN in reserve'
    );
  });

  it('keeps the reserve the standing orders hold', () => {
    const state = buildCopilotState({
      autobot: charterOf({
        mode: 'IDLE',
        orders: { ...INITIAL_AUTOBOT_CHARTER.orders, minEnergyReserve: 35 },
      }),
    });
    expect(say('autobot scan system', state).session.pending?.summary).toContain('35 EN');
  });

  it('starts the first AutoBot of a run with a bare "start autobot"', () => {
    expect(commandOf('start autobot')).toEqual({
      kind: 'autobot_launch',
      launch: { objective: 'SURVEY_SYSTEMS', targetSystemCount: 3 },
    });
  });

  it('only routes to a system on the chart, and says what it knows', () => {
    const proposal = parseCopilotCommand('autobot route to Ghost and scan', buildCopilotState());
    expect(proposal?.command).toBeNull();
    expect(proposal?.rejection).toMatch(/I know: Sol, Kepler-186, Tesla\./);
    expect(proposal?.rejection).not.toContain('Ghost');
    expect(replyOf(say('autobot route to Ghost and scan'))).toContain('I know: Sol, Kepler-186');
  });

  it('asks for the system when none is named', () => {
    expect(
      parseCopilotCommand('autobot route to and scan', buildCopilotState())?.rejection
    ).toMatch(/Which system\?/);
  });

  it('refuses a route that does not scan, and says what to try', () => {
    const proposal = parseCopilotCommand('autobot route to Tesla', buildCopilotState());
    expect(proposal?.command).toBeNull();
    expect(proposal?.rejection).toContain('autobot route to <system> and scan');
  });

  it.each(['autobot survey 0 systems', 'autobot survey 51 systems'])(
    '%s is out of range',
    (text) => {
      expect(parseCopilotCommand(text, buildCopilotState())?.rejection).toBe(
        'AutoBot surveys 1 to 50 systems at a time.'
      );
    }
  );

  it('asks which "scan systems" is meant instead of guessing', () => {
    const proposal = parseCopilotCommand('autobot scan systems', buildCopilotState());
    expect(proposal?.command).toBeNull();
    expect(proposal?.rejection).toContain('autobot scan systems on');
  });

  it('reads a typo in the system name only after it is confirmed', () => {
    const proposal = parseCopilotCommand(
      'autobot route to Keplr-186 and scan',
      buildCopilotState()
    );
    expect(proposal?.command).toMatchObject({ launch: { targetSystemId: 'kepler-186' } });
    expect(proposal && getCopilotActionPolicy(proposal)).toBe('requires-confirmation');
    expect(proposal?.note).toContain('Kepler-186');
  });
});

describe('standing orders', () => {
  it.each([
    ['autobot keep 25 energy', { minEnergyReserve: 25 }],
    ['autobot reserve 25 en', { minEnergyReserve: 25 }],
    ['autobot keep twenty five energy', { minEnergyReserve: 25 }],
    ['autobot keep 30 energy in reserve', { minEnergyReserve: 30 }],
    ['autobot energy reserve 10', { minEnergyReserve: 10 }],
    ['autobot keep 0 energy', { minEnergyReserve: 0 }],
    ['autobot stop on safe', { stopOnSafeBody: true }],
    ['autobot stop on safe bodies', { stopOnSafeBody: true }],
    ['autobot stop on unsafe', { stopOnUnsafeBody: true }],
    ['autobot stop on safe off', { stopOnSafeBody: false }],
    ['autobot stop on unsafe off', { stopOnUnsafeBody: false }],
    ['autobot bodies planets only', { bodyFilter: 'PLANETS_ONLY' }],
    ['autobot planets only', { bodyFilter: 'PLANETS_ONLY' }],
    ['autobot bodies all', { bodyFilter: 'ALL' }],
    ['autobot skip system scan', { scanSystems: false }],
    ['autobot scan systems on', { scanSystems: true }],
    ['autobot scan systems off', { scanSystems: false }],
    ['autobot scan bodies off', { scanBodies: false }],
    ['autobot skip body scans', { scanBodies: false }],
    ['autobot max hops 5', { maxHops: 5 }],
    ['autobot limit 4 hops', { maxHops: 4 }],
    ['autobot hop limit 6', { maxHops: 6 }],
  ])('%s', (text, orders) => {
    expect(commandOf(text)).toEqual({ kind: 'autobot_orders', orders });
  });

  it.each(['autobot keep 101 energy', 'autobot max hops 100', 'autobot max hops 0'])(
    '%s is out of range',
    (text) => {
      const proposal = parseCopilotCommand(text, buildCopilotState());
      expect(proposal?.command).toBeNull();
      expect(proposal?.rejection).toMatch(/can be/);
    }
  );

  it('runs at once and dispatches the reducer action', () => {
    const state = buildCopilotState();
    const step = say('autobot keep 25 energy', state);
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([
      { type: 'UPDATE_AUTOBOT_ORDERS', payload: { minEnergyReserve: 25 } },
    ]);
    expect(replyOf(step)).toContain('Standing orders updated: keep 25 EN in reserve.');
    expect(step.actions.reduce(gameReducer, state).autobot.orders.minEnergyReserve).toBe(25);
  });

  it('says so when the order is already in force, and sends nothing', () => {
    const step = say('autobot keep 20 energy');
    expect(step.actions).toEqual([]);
    expect(replyOf(step)).toContain('Already set: keep 20 EN in reserve.');
  });

  it('words the order the ship will hold, not the one typed', () => {
    const step = say('autobot keep 80 energy', buildCopilotState({ maxEnergy: 50 }));
    expect(replyOf(step)).toContain('keep 50 EN in reserve');
  });
});

describe('controls', () => {
  it.each([
    ['autobot pause', 'pause'],
    ['autobot hold', 'hold'],
    ['autobot resume', 'resume'],
    ['autobot continue', 'resume'],
    ['autobot stop', 'stop'],
    ['autobot abort', 'stop'],
    ['autobot off', 'stop'],
    ['pause autobot', 'pause'],
    ['hold autobot', 'hold'],
    ['resume autobot', 'resume'],
    ['stop autobot', 'stop'],
    ['halt autobot', 'stop'],
    ['turn off autobot', 'stop'],
    ['autobot pause now', 'pause'],
    ['please pause the autobot', 'pause'],
    ['tell autobot to pause', 'pause'],
  ])('%s', (text, control) => {
    expect(commandOf(text)).toEqual({ kind: 'autobot_control', control });
  });

  it.each([
    ['autobot pause', 'ACTIVE', 'PAUSED', 'Paused by player'],
    ['autobot hold', 'ACTIVE', 'HOLDING', 'Held by player'],
    ['autobot resume', 'HOLDING', 'ACTIVE', 'Resumed by player'],
    ['autobot resume', 'PAUSED', 'ACTIVE', 'Resumed by player'],
    ['autobot stop', 'ACTIVE', 'IDLE', 'Stopped by player'],
    ['autobot stop', 'PAUSED', 'IDLE', 'Stopped by player'],
    ['autobot stop', 'COMPLETED', 'IDLE', 'Stopped by player'],
    ['autobot pause', 'HOLDING', 'PAUSED', 'Paused by player'],
  ] as const)('%s from %s sets the mode %s', (text, from, mode, reason) => {
    const state = stateWith({ mode: from });
    const step = say(text, state);
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([{ type: 'SET_AUTOBOT_MODE', payload: { mode, reason } }]);
    expect(step.actions.reduce(gameReducer, state).autobot.mode).toBe(mode);
  });

  it.each([
    ['autobot pause', 'IDLE', "AutoBot isn't running."],
    ['autobot pause', 'PAUSED', 'already paused'],
    ['autobot hold', 'HOLDING', 'already holding'],
    ['autobot hold', 'PAUSED', 'Say “autobot resume” first'],
    ['autobot resume', 'ACTIVE', 'already running'],
    ['autobot resume', 'IDLE', "AutoBot isn't running."],
    ['autobot resume', 'COMPLETED', 'That charter is complete.'],
    ['autobot stop', 'IDLE', 'already idle'],
  ] as const)('%s while %s says why it did nothing', (text, mode, reason) => {
    const step = say(text, stateWith({ mode }));
    expect(step.actions).toEqual([]);
    expect(replyOf(step)).toContain(reason);
  });

  it('starts again by resuming an open charter, or by a new survey otherwise', () => {
    expect(commandOf('autobot start', stateWith({ mode: 'PAUSED' }))).toEqual({
      kind: 'autobot_control',
      control: 'resume',
    });
    expect(commandOf('autobot start', stateWith({ mode: 'COMPLETED' }))).toMatchObject({
      kind: 'autobot_launch',
    });
  });
});

describe('status', () => {
  it.each([
    'autobot status',
    'autobot',
    'AutoBot status?',
    'is autobot running?',
    'is autobot paused',
    "what's autobot doing?",
    'what is the autobot status',
    'status of autobot',
    'show autobot progress',
    'has autobot finished?',
    'auto-bot status',
  ])('%s', (text) => {
    expect(commandOf(text)).toEqual({ kind: 'autobot_status' });
    const step = say(text);
    expect(step.session.pending).toBeNull();
    expect(step.actions).toEqual([]);
    expect(replyOf(step)).toContain('AutoBot is idle');
  });

  it('reports mode, objective, progress, reserve, last command and the reason', () => {
    const state = stateWith({
      objective: 'SURVEY_SYSTEMS',
      targetSystemCount: 3,
      systemsSurveyedCount: 1,
      visitedCharterSystemIds: ['kepler-186'],
      hopsTakenCount: 2,
      lastEmittedActionType: 'ENGAGE_WARP',
      statusReason: 'Charging solar energy to maintain reserve',
    });
    const reply = say('is autobot running?', state).session.messages.at(-1);
    expect(reply?.text).toBe(
      'AutoBot is active: 1/3 systems — Charging solar energy to maintain reserve.'
    );
    expect(reply?.card?.rows).toEqual([
      { label: 'Mode', value: 'Active' },
      { label: 'Objective', value: 'Survey systems' },
      { label: 'Progress', value: '1/3 systems' },
      { label: 'Hops', value: '2/10' },
      { label: 'Reserve', value: '20 EN' },
      { label: 'Minigame d100', value: 'Off: AutoBot waits for you to play its minigames' },
      { label: 'Last command', value: 'ENGAGE_WARP' },
      { label: 'Status', value: 'Charging solar energy to maintain reserve' },
    ]);
  });

  it('names the target of a route charter, and nothing the chart does not show', () => {
    const state = stateWith({ objective: 'ROUTE_AND_SCAN', targetSystemId: 'tesla' });
    const rows = say('autobot status', state).session.messages.at(-1)?.card?.rows ?? [];
    expect(rows).toContainEqual({ label: 'Objective', value: 'Route and scan: Tesla' });
    expect(rows).toContainEqual({ label: 'Progress', value: '0/1 target' });
  });

  it('answers while a charter holds, pauses or is complete', () => {
    expect(replyOf(say('autobot status', stateWith({ mode: 'HOLDING' })))).toContain('is holding');
    expect(replyOf(say('autobot status', stateWith({ mode: 'PAUSED' })))).toContain('is paused');
    expect(replyOf(say('autobot status', stateWith({ mode: 'COMPLETED' })))).toContain(
      'is complete'
    );
  });
});

describe('what AutoBot may not do from chat', () => {
  it.each([
    "don't start autobot",
    'do not autobot survey 3 systems',
    'never pause autobot',
    "don't stop autobot",
    'if my energy is above 50 autobot survey 3 systems',
    'autobot survey 3 systems when i land',
    'maybe autobot should survey 3 systems',
    'we should let autobot scan planets',
    'avoid autobot',
  ])('%s does nothing', (text) => {
    const step = say(text, stateWith({ mode: 'IDLE' }));
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
  });

  it('refuses a negated or conditional line on the parser too, never reading it as an order', () => {
    for (const text of ["don't start autobot", 'if autobot is idle, autobot survey 3 systems']) {
      const proposal = parseCopilotCommand(text, buildCopilotState());
      expect(proposal?.command).toBeNull();
      expect(proposal?.rejection).toContain('plain order');
    }
  });

  it('answers a question about an order without running it', () => {
    const step = say('can autobot survey 3 systems?');
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
    expect(replyOf(step)).toContain("That's possible now");
  });

  it('refuses a line it cannot read and says what works', () => {
    const reply = replyOf(say('autobot dance'));
    expect(reply).toContain("I didn't catch that AutoBot order.");
    expect(reply).toContain('autobot survey 3 systems');
  });

  it('refuses two orders in one line instead of reading half of them', () => {
    const step = say('autobot pause and autobot status', stateWith({ mode: 'ACTIVE' }));
    expect(step.actions).toEqual([]);
    expect(replyOf(step)).toContain("I didn't catch that AutoBot order.");
  });
});

describe('what the planner refuses', () => {
  it.each(['LANDED_MINING', 'INSTALL_GATE', 'PIRATE_LOSS', 'END_GAME'] as const)(
    'will not start a charter on %s',
    (gamePhase) => {
      const plan = planCopilotCommand(
        { kind: 'autobot_launch', launch: { objective: 'SCAN_CURRENT_SYSTEM' } },
        buildCopilotState({ gamePhase })
      );
      expect(plan.blocked).toContain("AutoBot can't take the helm");
      expect(plan.actions).toEqual([]);
    }
  );

  it('will not route to a system no charted lane leads to', () => {
    const plan = planCopilotCommand(
      { kind: 'autobot_launch', launch: { objective: 'ROUTE_AND_SCAN', targetSystemId: 'tesla' } },
      buildCopilotState({ universeEdges: [] })
    );
    expect(plan.blocked).toContain('No charted hyperlane path to Tesla');
  });

  it('replaces an open charter when a new one is ordered and confirmed', () => {
    const state = stateWith({ id: 'autobot-3', systemsSurveyedCount: 2 });
    const asked = say('autobot scan system', state);
    const confirmed = submitCopilotInput(asked.session, 'yes', state, NOW_MS, draw);
    const next = confirmed.actions.reduce(gameReducer, state);
    expect(next.autobot).toMatchObject({
      id: 'autobot-4',
      objective: 'SCAN_CURRENT_SYSTEM',
      systemsSurveyedCount: 0,
    });
  });
});

describe('everything else reads as before', () => {
  it('finds an AutoBot line only by its word', () => {
    expect(isAutobotLine('Autobot, status')).toBe(true);
    expect(isAutobotLine('auto-bot pause')).toBe(true);
    expect(isAutobotLine('auto bot pause')).toBe(true);
    expect(isAutobotLine('autobots are great')).toBe(false);
    expect(isAutobotLine('status')).toBe(false);
    expect(isAutobotLine('the bot says hello')).toBe(false);
  });

  it.each([
    ['route to Kepler-186', { kind: 'select', systemId: 'kepler-186' }],
    ['scan', { kind: 'scan' }],
    ['status', { kind: 'status' }],
    ['pause', null],
  ])('%s', (text, expected) => {
    const command = commandOf(text);
    if (expected === null) expect(command?.kind.startsWith('autobot')).not.toBe(true);
    else expect(command).toEqual(expected);
  });

  it('still splits an ordinary compound line', () => {
    const step = say('where am i and what is my energy');
    expect(replyOf(step)).toContain('Sol');
  });
});

describe('the d100 minigame rule', () => {
  it.each([
    ['autobot d100 on', true],
    ['autobot d100 off', false],
    ['autobot assist d100 on', true],
    ['autobot rule d100 off', false],
  ])('%s sets the standing order to %s', (text, allowMinigameD100) => {
    expect(commandOf(text)).toEqual({
      kind: 'autobot_orders',
      orders: { allowMinigameD100 },
    });
  });

  it('reads a bare d100 question as a status read, which shows the setting', () => {
    expect(commandOf('autobot d100')).toEqual({ kind: 'autobot_status' });
    expect(commandOf('autobot assist d100')).toEqual({ kind: 'autobot_status' });
  });

  it('is off by default, and turning it on is one reducer action', () => {
    const state = buildCopilotState();
    expect(state.autobot.orders.allowMinigameD100).toBe(false);
    const plan = planOf('autobot d100 on', state);
    expect(plan.actions).toEqual([
      { type: 'UPDATE_AUTOBOT_ORDERS', payload: { allowMinigameD100: true } },
    ]);
    expect(plan.reply.text).toContain('d100 assist on minigames on');
  });

  it('says so, and changes nothing, when the setting is already as asked', () => {
    const plan = planOf('autobot d100 off', buildCopilotState());
    expect(plan.actions).toEqual([]);
    expect(plan.reply.text).toContain('Already set');
  });

  it('shows the setting on the status card, idle or running', () => {
    const idle = say('autobot status', buildCopilotState()).session.messages.at(-1);
    expect(idle?.card?.rows).toContainEqual({
      label: 'Minigame d100',
      value: 'Off: AutoBot waits for you to play its minigames',
    });
    const on = stateWith(null, {
      autobot: {
        ...INITIAL_AUTOBOT_CHARTER,
        orders: { ...INITIAL_AUTOBOT_CHARTER.orders, allowMinigameD100: true },
      },
    });
    const running = say('autobot status', on).session.messages.at(-1);
    expect(running?.card?.rows).toContainEqual({
      label: 'Minigame d100',
      value: 'On: AutoBot rolls the d100 for its minigames',
    });
  });
});
