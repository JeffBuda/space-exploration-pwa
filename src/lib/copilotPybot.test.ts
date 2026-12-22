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
import { EMPTY_COPILOT_SESSION, submitCopilotInput } from './copilotSession';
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
  it('claims autopylot and pybot variants case-insensitively', () => {
    expect(isPybotLine('autopylot status')).toBe(true);
    expect(isPybotLine('Auto-Pylot pause')).toBe(true);
    expect(isPybotLine('auto pylot dump')).toBe(true);
    expect(isPybotLine('pybot status')).toBe(true);
    expect(isPybotLine('Py-Bot deactivate')).toBe(true);
    expect(isPybotLine('py bot list scripts')).toBe(true);
    expect(isPybotLine('status')).toBe(false);
    expect(isPybotLine('autobot status')).toBe(false);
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
    expect(asked.session.pending?.summary).toBe('Activate AutoPylot script “Starter Miner”');
    const confirmed = submitCopilotInput(asked.session, 'yes', state, NOW_MS, draw);
    expect(confirmed.actions).toHaveLength(1);
    expect(confirmed.actions[0].type).toBe('PYBOT_ACTIVATE');
    if (confirmed.actions[0].type === 'PYBOT_ACTIVATE') {
      expect(confirmed.actions[0].payload.scriptId).toBe('starter-miner');
      expect(confirmed.actions[0].payload.rng?.words.length).toBe(624);
    }
    const next = confirmed.actions.reduce(gameReducer, state);
    expect(next.pybot.mode).toBe('ACTIVE');
    expect(next.pybot.scriptName).toBe('Starter Miner');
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
    expect(proposal?.rejection).toContain('Starter Miner');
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

  it.each(['autopylot abort', 'pybot deactivate', 'stop autopylot', 'stop pybot'])(
    'executes "%s" immediately without confirmation when ACTIVE',
    (text) => {
      const state = activePybotState();
      const proposal = parseCopilotCommand(text, state);
      expect(proposal?.command).toEqual({ kind: 'pybot_deactivate' });
      if (proposal) {
        expect(getCopilotActionPolicy(proposal)).toBe('execute-without-confirmation');
      }
      const step = say(text, state);
      expect(step.actions).toEqual([{ type: 'PYBOT_DEACTIVATE' }]);
      const next = step.actions.reduce(gameReducer, state);
      expect(next.pybot.mode).toBe('IDLE');
    }
  );
});

describe('autopylot / pybot test', () => {
  it('runs a read-only trial on the starter miner when no script is active', () => {
    const state = buildCopilotState();
    const step = say('autopylot test', state);
    expect(step.actions).toEqual([]);
    expect(step.session.pending).toBeNull();
    const card = step.session.messages.find((m) => m.card !== undefined)?.card;
    expect(card?.title).toBe('AutoPylot Trial');
    expect(card?.rows[0]).toEqual({ label: 'Script', value: 'Starter Miner' });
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
    expect(replyOf(step)).toContain('Starter Miner');
    expect(replyOf(step)).toContain('System Scout');
    expect(replyOf(step)).toContain('Custom Scout');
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
