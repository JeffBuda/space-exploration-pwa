/**
 * StarBot's AutoPylot (`autopylot` & `pybot`) commands: parsing, action policies, planner outcomes,
 * memory dump, pause/resume/abort/run/script controls, safety refusals (negations, suggestions,
 * conditionals), and non-interference with unrelated sentences.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { INITIAL_PYBOT_SLICE } from '@/engine/gameStateMachine.pybot';
import type { GameState, PyBotSlice } from '@/engine/gameStateMachine.types';
import { gameReducer } from '@/game/gameReducer';
import { buildCopilotState } from '@/test/copilotFixture';
import { getCopilotActionPolicy } from './copilotActionPolicy';
import { isPybotLine } from './copilotPybotParser';
import { planCopilotCommand } from './copilotPlanner';
import { confirmPending, EMPTY_COPILOT_SESSION, submitCopilotInput } from './copilotSession';
import { AUTOPYLOT_HELP_SECTIONS } from './autopylotHelp';
import { appendPyBotConsole, clearPyBotConsole } from './pybotConsole';
import { STARTER_SCRIPTS, resetPyBotLibraryForTests, savePyBotScript } from './pybotLibrary';
import { parseCopilotCommand } from './shipCopilotParser';

const NOW_MS = 0;
const draw = (): number => 0.5;

function pybotSlice(overrides: Partial<PyBotSlice> = {}): PyBotSlice {
  return { ...INITIAL_PYBOT_SLICE, ...overrides };
}

function activePybotState(overrides: Partial<GameState> = {}): GameState {
  return buildCopilotState({
    pybot: pybotSlice({
      mode: 'ACTIVE',
      scriptId: STARTER_SCRIPTS[0].id,
      scriptName: STARTER_SCRIPTS[0].name,
      source: STARTER_SCRIPTS[0].source,
      languageVersion: STARTER_SCRIPTS[0].languageVersion,
      memory: { target: 'Fe', count: 3 },
      counters: { runs: 4, commandsSent: 2 },
    }),
    ...overrides,
  });
}

const commandOf = (text: string, state: GameState = buildCopilotState()) =>
  parseCopilotCommand(text, state)?.command ?? null;

const say = (text: string, state: GameState = buildCopilotState()) =>
  submitCopilotInput(EMPTY_COPILOT_SESSION, text, state, NOW_MS, draw);

const replyOf = (step: ReturnType<typeof say>): string =>
  step.session.messages
    .filter((message) => message.role === 'copilot')
    .map((message) => message.text)
    .join('\n');

beforeEach(() => {
  resetPyBotLibraryForTests();
  clearPyBotConsole();
});

describe('isPybotLine', () => {
  it('claims autopylot, autobot, and pybot variants case-insensitively', () => {
    expect(isPybotLine('autopylot status')).toBe(true);
    expect(isPybotLine('Auto-Pylot pause')).toBe(true);
    expect(isPybotLine('auto pylot dump')).toBe(true);
    expect(isPybotLine('autobot status')).toBe(true);
    expect(isPybotLine('Auto-Bot survey 3 systems')).toBe(true);
    expect(isPybotLine('pybot status')).toBe(true);
    expect(isPybotLine('Py-Bot deactivate')).toBe(true);
    expect(isPybotLine('py bot list scripts')).toBe(true);
    expect(isPybotLine('status')).toBe(false);
  });
});

describe('autopylot / pybot status', () => {
  it.each([
    'autopylot',
    'autopylot status',
    'AutoPylot Status',
    'auto-pylot status',
    'is autopylot running?',
    'pybot',
    'pybot status',
    'PyBot Status',
    'py-bot status',
    'py bot state',
    'check pybot status',
    'is pybot running?',
    'what is pybot doing?',
  ])('parses "%s" as pybot_status', (text) => {
    expect(commandOf(text)).toEqual({ kind: 'pybot_status' });
  });

  it('answers immediately with telemetry card including fault when present', () => {
    const state = buildCopilotState({
      pybot: pybotSlice({
        mode: 'FAULT',
        scriptId: 'starter-miner',
        scriptName: 'Starter Miner',
        memory: { a: 1 },
        counters: { runs: 7, commandsSent: 3 },
        fault: {
          kind: 'ZeroDivisionError',
          message: 'division by zero',
          line: 4,
          col: 1,
          stack: [],
          memoryKeys: [{ key: 'a', bytes: 1 }],
        },
      }),
    });
    const step = say('autopylot status', state);
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
    const card = step.session.messages.find((m) => m.card !== undefined)?.card;
    expect(card?.title).toBe('AutoPylot');
    expect(card?.rows).toEqual([
      { label: 'Status', value: 'Fault' },
      { label: 'Script', value: 'Starter Miner' },
      { label: 'Orders', value: 'Reserve 20 EN · Max 10 hops · Auto d100' },
      { label: 'Runs', value: '7' },
      { label: 'Commands', value: '3' },
      { label: 'Memory keys', value: '1' },
      { label: 'Fault', value: 'ZeroDivisionError (line 4): division by zero' },
    ]);
    expect(replyOf(step)).toContain('ZeroDivisionError');
  });
});

describe('autopylot dump', () => {
  it.each(['autopylot dump', 'pybot dump', 'autopylot memory', 'pybot dump memory'])(
    'parses "%s" as pybot_dump',
    (text) => {
      expect(commandOf(text)).toEqual({ kind: 'pybot_dump' });
    }
  );

  it('returns an immediate formatted summary of memory keys and byte size', () => {
    const state = activePybotState();
    const step = say('autopylot dump', state);
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
    const text = replyOf(step);
    expect(text).toContain('2 keys');
    expect(text).toContain('count, target');
    const card = step.session.messages.find((m) => m.card !== undefined)?.card;
    expect(card?.title).toBe('AutoPylot Memory');
    expect(card?.rows.some((r) => r.label === 'Keys' && r.value === '2')).toBe(true);
    expect(card?.rows.some((r) => r.label === 'Size' && r.value.includes('65,536 B'))).toBe(true);
    expect(card?.rows.some((r) => r.label === 'target' && r.value === '"Fe"')).toBe(true);
    expect(card?.rows.some((r) => r.label === 'count' && r.value === '3')).toBe(true);
  });

  it('reports empty memory cleanly', () => {
    const step = say('autopylot dump', buildCopilotState());
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
    expect(replyOf(step)).toContain('memory is empty (0 keys, 2 B)');
  });
});

describe('autopylot run / script / pybot activate', () => {
  it.each([
    ['autopylot script Starter Miner', 'Starter Miner'],
    ['pybot script "System Scout"', 'System Scout'],
    ['pybot activate Starter Miner', 'Starter Miner'],
    ['pybot activate "System Scout"', 'System Scout'],
    ['pybot activate starter-miner', 'starter-miner'],
    ['activate pybot Starter Miner', 'Starter Miner'],
    ['autopylot run System Scout', 'System Scout'],
    ['pybot run System Scout', 'System Scout'],
  ])('parses "%s" -> scriptName "%s"', (text, scriptName) => {
    expect(commandOf(text)).toEqual({ kind: 'pybot_activate', scriptName });
  });

  it.each(['autopylot run', 'pybot run', 'autopylot activate', 'pybot activate'])(
    'parses bare "%s" to activate the current/selected script',
    (text) => {
      expect(commandOf(text)).toEqual({ kind: 'pybot_activate' });
    }
  );

  it('asks for a script name when "autopylot script" omits the name', () => {
    const proposal = parseCopilotCommand('autopylot script', buildCopilotState());
    expect(proposal?.command).toBeNull();
    expect(proposal?.rejection).toContain('Which AutoPylot script');
  });

  it('asks confirmation and dispatches PYBOT_ACTIVATE with seeded RNG', () => {
    const state = buildCopilotState();
    const asked = say('autopylot script Starter Miner', state);
    expect(asked.actions).toEqual([]);
    expect(asked.session.pending?.summary).toBe(
      'Activate AutoPylot script “Auto-Miner & Port Seller”'
    );
    const confirmed = submitCopilotInput(asked.session, 'yes', state, NOW_MS, draw);
    expect(confirmed.actions).toHaveLength(1);
    expect(confirmed.actions[0].type).toBe('PYBOT_ACTIVATE');
    if (confirmed.actions[0].type === 'PYBOT_ACTIVATE') {
      expect(confirmed.actions[0].payload.scriptId).toBe('starter-miner');
      expect(confirmed.actions[0].payload.rng?.words.length).toBe(624);
    }
    const next = confirmed.actions.reduce(gameReducer, state);
    expect(next.pybot.mode).toBe('ACTIVE');
    expect(next.pybot.scriptName).toBe('Auto-Miner & Port Seller');
  });

  it('activates the currently loaded script on bare "autopylot run"', () => {
    const state = buildCopilotState({
      pybot: pybotSlice({
        mode: 'IDLE',
        scriptId: STARTER_SCRIPTS[1].id,
        scriptName: STARTER_SCRIPTS[1].name,
        source: STARTER_SCRIPTS[1].source,
        languageVersion: STARTER_SCRIPTS[1].languageVersion,
      }),
    });
    const asked = say('autopylot run', state);
    expect(asked.session.pending?.summary).toBe(
      `Activate AutoPylot script “${STARTER_SCRIPTS[1].name}”`
    );
    const confirmed = submitCopilotInput(asked.session, 'yes', state, NOW_MS, draw);
    expect(confirmed.actions[0]?.type).toBe('PYBOT_ACTIVATE');
    const next = confirmed.actions.reduce(gameReducer, state);
    expect(next.pybot.mode).toBe('ACTIVE');
    expect(next.pybot.scriptId).toBe(STARTER_SCRIPTS[1].id);
  });

  it('blocks when the script is not found', () => {
    const proposal = parseCopilotCommand('autopylot script Ghost Script', buildCopilotState());
    expect(proposal?.rejection).toContain('No AutoPylot script named “Ghost Script”');
    expect(proposal?.rejection).toContain('AutoBot Survey Charter');
  });

  it('blocks when the script fails Check', () => {
    savePyBotScript({ name: 'Broken Script', source: 'def main(:\n    pass\n' });
    const proposal = parseCopilotCommand('autopylot script Broken Script', buildCopilotState());
    expect(proposal?.rejection).toContain('failed Check');
  });
});

describe('autopylot pause / resume / abort', () => {
  it('pauses an ACTIVE AutoPylot immediately via PYBOT_PAUSE', () => {
    const state = activePybotState();
    const proposal = parseCopilotCommand('autopylot pause', state);
    expect(proposal?.command).toEqual({ kind: 'pybot_pause' });
    if (proposal) {
      expect(getCopilotActionPolicy(proposal)).toBe('execute-without-confirmation');
    }
    const step = say('autopylot pause', state);
    expect(step.actions).toEqual([
      { type: 'PYBOT_PAUSE', payload: { reason: 'Paused via StarBot' } },
    ]);
    const next = step.actions.reduce(gameReducer, state);
    expect(next.pybot.mode).toBe('PAUSED');
  });

  it('blocks pause when not ACTIVE', () => {
    const proposal = parseCopilotCommand('autopylot pause', buildCopilotState());
    expect(proposal?.rejection).toContain('not running');
  });

  it('resumes a PAUSED AutoPylot immediately via PYBOT_RESUME', () => {
    const state = activePybotState({
      pybot: { ...activePybotState().pybot, mode: 'PAUSED' },
    });
    const proposal = parseCopilotCommand('autopylot resume', state);
    expect(proposal?.command).toEqual({ kind: 'pybot_resume' });
    if (proposal) {
      expect(getCopilotActionPolicy(proposal)).toBe('execute-without-confirmation');
    }
    const step = say('autopylot resume', state);
    expect(step.actions).toEqual([{ type: 'PYBOT_RESUME' }]);
    const next = step.actions.reduce(gameReducer, state);
    expect(next.pybot.mode).toBe('ACTIVE');
  });

  it('blocks resume when IDLE', () => {
    const proposal = parseCopilotCommand('autopylot resume', buildCopilotState());
    expect(proposal?.rejection).toContain('not paused or faulted');
  });

  it('blocks abort/deactivate when already IDLE', () => {
    const proposal = parseCopilotCommand('autopylot abort', buildCopilotState());
    expect(proposal?.rejection).toBe('AutoPylot is already idle.');
  });

  it.each([
    'autopylot quit',
    'quit autopylot',
    'autopylot abort',
    'pybot deactivate',
    'stop autopylot',
    'stop pybot',
  ])('asks before "%s" quits AutoPylot, even with confirmations switched off', (text) => {
    const state = activePybotState();
    const proposal = parseCopilotCommand(text, state);
    expect(proposal?.command).toEqual({ kind: 'pybot_deactivate' });
    if (proposal) {
      expect(getCopilotActionPolicy(proposal)).toBe('requires-confirmation');
      expect(getCopilotActionPolicy(proposal, false)).toBe('requires-confirmation');
    }
    const step = say(text, state);
    expect(step.actions).toEqual([]);
    expect(step.session.pending).not.toBeNull();
  });

  it('quits on confirmation and keeps the saved script and the player assets', () => {
    const state = activePybotState();
    const asked = say('autopylot quit', state);
    const step = confirmPending(asked.session, state, NOW_MS);
    expect(step.actions).toEqual([{ type: 'PYBOT_DEACTIVATE' }]);
    const next = step.actions.reduce(gameReducer, state);
    expect(next.pybot.mode).toBe('IDLE');
    expect(next.pybot.scriptId).toBe(state.pybot.scriptId);
    expect(next.credits).toBe(state.credits);
    expect(replyOf(step)).toContain('AutoPylot stopped');
  });
});

describe('autopylot / pybot test', () => {
  it('runs a read-only trial on the default AutoBot Survey Charter when no script is active', () => {
    const state = buildCopilotState();
    const step = say('autopylot test', state);
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
    const card = step.session.messages.find((m) => m.card !== undefined)?.card;
    expect(card?.title).toBe('AutoPylot Trial');
    expect(card?.rows[0]).toEqual({ label: 'Script', value: 'AutoBot Survey Charter' });
    expect(replyOf(step)).toContain('No state changed');
  });

  it('runs a read-only trial on the active script and reports faults without mutating state', () => {
    const state = activePybotState({
      pybot: pybotSlice({
        mode: 'ACTIVE',
        scriptId: 'faulty',
        scriptName: 'Faulty',
        source: 'def main():\n    print("hi")\n    return 1 / 0\n',
      }),
    });
    const plan = planCopilotCommand({ kind: 'pybot_test' }, state);
    expect(plan.actions).toEqual([]);
    expect(plan.reply.text).toContain('ZeroDivisionError');
    expect(plan.reply.card?.rows.some((r) => r.label === 'Console' && r.value === 'hi')).toBe(true);
  });

  it('reports static check diagnostics when the active script does not parse', () => {
    const state = activePybotState({
      pybot: pybotSlice({
        mode: 'ACTIVE',
        scriptId: 'bad',
        scriptName: 'Bad',
        source: 'def main(:\n    pass\n',
      }),
    });
    const plan = planCopilotCommand({ kind: 'pybot_test' }, state);
    expect(plan.actions).toEqual([]);
    expect(plan.reply.text).toContain('failed Check');
  });
});

describe('autopylot / pybot reset memory', () => {
  it('requires confirmation and dispatches PYBOT_RESET_MEMORY', () => {
    const state = activePybotState();
    const asked = say('autopylot reset memory', state);
    expect(asked.actions).toEqual([]);
    expect(asked.session.pending?.summary).toBe('Reset AutoPylot memory');
    const confirmed = submitCopilotInput(asked.session, 'yes', state, NOW_MS, draw);
    expect(confirmed.actions).toEqual([{ type: 'PYBOT_RESET_MEMORY' }]);
    const next = confirmed.actions.reduce(gameReducer, state);
    expect(next.pybot.memory).toEqual({});
  });
});

describe('autopylot / pybot scripts', () => {
  it('lists built-in and saved scripts without mutating state', () => {
    savePyBotScript({ name: 'Custom Scout', source: 'def main():\n    return None\n' });
    const step = say('autopylot scripts');
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
    expect(replyOf(step)).toContain('AutoBot Survey Charter');
    expect(replyOf(step)).toContain('Auto-Miner & Port Seller');
    expect(replyOf(step)).toContain('Contract Runner / Trader');
    expect(replyOf(step)).toContain('Full Codex Explorer');
    expect(replyOf(step)).toContain('Custom Scout');
  });
});

describe('autobot / autopylot charters and standing orders', () => {
  it('launches survey, scan system, scan planets, and route-and-scan charters via autobot/autopylot', () => {
    const state = buildCopilotState();
    const survey = say('autobot survey 4 systems', state);
    expect(survey.session.pending?.summary).toContain('Survey 4 systems');
    const confirmed = submitCopilotInput(survey.session, 'yes', state, NOW_MS, draw);
    expect(confirmed.actions[0]?.type).toBe('PYBOT_ACTIVATE');
    const afterSurvey = confirmed.actions.reduce(gameReducer, state);
    expect(afterSurvey.pybot.mode).toBe('ACTIVE');
    expect(afterSurvey.pybot.scriptId).toBe('autobot-survey-charter');
    expect(afterSurvey.pybot.memory.charter).toMatchObject({
      objective: 'SURVEY_SYSTEMS',
      target_systems: 4,
    });

    const scanSys = parseCopilotCommand('autobot scan system', state);
    expect(scanSys?.command).toEqual({
      kind: 'pybot_launch_charter',
      launch: { objective: 'SCAN_CURRENT_SYSTEM' },
    });

    const planets = parseCopilotCommand('autopylot scan planets', state);
    expect(planets?.command).toEqual({
      kind: 'pybot_launch_charter',
      launch: { objective: 'SCAN_LOCAL_BODIES', orders: { bodyFilter: 'PLANETS_ONLY' } },
    });

    const route = parseCopilotCommand('autobot route to Kepler-186 and scan', state);
    expect(route?.command).toEqual({
      kind: 'pybot_launch_charter',
      launch: { objective: 'ROUTE_AND_SCAN', targetSystemId: 'kepler-186' },
    });
  });

  it('updates all standing orders immediately via PYBOT_PATCH_MEMORY (including spoken numbers)', () => {
    const state = buildCopilotState();
    const reserveStep = say('tell autobot to keep twenty five energy', state);
    expect(reserveStep.actions).toHaveLength(1);
    expect(reserveStep.actions[0]?.type).toBe('PYBOT_PATCH_MEMORY');
    const afterReserve = reserveStep.actions.reduce(gameReducer, state);
    expect(afterReserve.pybot.memory.orders).toMatchObject({ min_energy_reserve: 25 });

    const hopsStep = say('autopylot max hops 15', afterReserve);
    const afterHops = hopsStep.actions.reduce(gameReducer, afterReserve);
    expect(afterHops.pybot.memory.orders).toMatchObject({ min_energy_reserve: 25, max_hops: 15 });

    const safeStep = say('autobot stop on safe', afterHops);
    const afterSafe = safeStep.actions.reduce(gameReducer, afterHops);
    expect(afterSafe.pybot.memory.orders).toMatchObject({ stop_on_safe_body: true });

    const d100Step = say('autobot d100 on', afterSafe);
    const afterD100 = d100Step.actions.reduce(gameReducer, afterSafe);
    expect(afterD100.pybot.memory.orders).toMatchObject({ allow_minigame_d100: true });

    const filterStep = say('autobot planets only', afterD100);
    const afterFilter = filterStep.actions.reduce(gameReducer, afterD100);
    expect(afterFilter.pybot.memory.orders).toMatchObject({ body_filter: 'PLANETS_ONLY' });

    const sysOff = say('autobot scan systems off', afterFilter);
    const afterSysOff = sysOff.actions.reduce(gameReducer, afterFilter);
    expect(afterSysOff.pybot.memory.orders).toMatchObject({ scan_systems: false });

    const stopAutobot = say('stop autobot', activePybotState());
    expect(stopAutobot.actions).toEqual([]);
    expect(stopAutobot.session.pending).not.toBeNull();
  });

  it('refuses ambiguous, out-of-range, or unrevealed charter phrases cleanly', () => {
    const state = buildCopilotState();
    expect(parseCopilotCommand('autobot scan systems', state)?.rejection).toContain(
      'autopylot scan system'
    );
    expect(parseCopilotCommand('autobot route to Kepler-186', state)?.rejection).toContain(
      'routes only to scan'
    );
    expect(parseCopilotCommand('autobot survey 99 systems', state)?.rejection).toContain('1 to 50');
    expect(parseCopilotCommand('autobot keep 200 energy', state)?.rejection).toContain('0 to 100');
    expect(parseCopilotCommand('autobot max hops 200', state)?.rejection).toContain('1 to 99');
  });
});

describe('autopylot / pybot log', () => {
  it('reports when the console is empty', () => {
    const step = say('autopylot log');
    expect(step.actions).toEqual([]);
    expect(replyOf(step)).toBe('The AutoPylot console is empty.');
  });

  it('shows only the last 10 lines of the console', () => {
    appendPyBotConsole(
      Array.from({ length: 14 }, (_, i) => ({
        kind: 'print' as const,
        message: `line-${i + 1}`,
        elapsedSeconds: i,
      })),
      1000
    );
    const step = say('pybot log');
    expect(step.actions).toEqual([]);
    const text = replyOf(step);
    expect(text).not.toContain('line-4');
    expect(text).toContain('line-5');
    expect(text).toContain('line-14');
  });
});

describe('safety refusals', () => {
  it.each([
    "don't activate autopylot Starter Miner",
    'do not pybot deactivate',
    'if energy is low, autopylot pause',
    'maybe autopylot reset memory',
  ])('refuses unsafe speech act "%s"', (text) => {
    const proposal = parseCopilotCommand(text, activePybotState());
    expect(proposal?.command).toBeNull();
    expect(proposal?.rejection).toContain('plain order');
  });

  it('gives helpful guidance for unrecognized autopylot phrases', () => {
    const proposal = parseCopilotCommand('autopylot dance', buildCopilotState());
    expect(proposal?.command).toBeNull();
    expect(proposal?.rejection).toContain('autopylot status');
  });
});

describe('autopylot help and edit', () => {
  it('answers help with the HUD help sections, changing nothing and needing no running script', () => {
    const proposal = parseCopilotCommand('autopylot help', buildCopilotState());
    expect(proposal?.command).toEqual({ kind: 'pybot_help' });
    if (proposal) expect(getCopilotActionPolicy(proposal)).toBe('read-only');
    const plan = planCopilotCommand({ kind: 'pybot_help' }, buildCopilotState(), NOW_MS);
    expect(plan.actions).toEqual([]);
    expect(plan.reply.card?.rows).toEqual(
      AUTOPYLOT_HELP_SECTIONS.map((section) => ({ label: section.heading, value: section.body }))
    );
  });

  it('opens the PyBot tab for "autopylot edit" through the open-tab effect, with no engine action', () => {
    const state = activePybotState();
    const proposal = parseCopilotCommand('edit autopylot', state);
    expect(proposal?.command).toEqual({ kind: 'pybot_open' });
    if (proposal) expect(getCopilotActionPolicy(proposal)).toBe('read-only');
    const step = say('autopylot edit', state);
    expect(step.effect).toBe('open_pybot_tab');
    expect(step.actions).toEqual([]);
  });
});
