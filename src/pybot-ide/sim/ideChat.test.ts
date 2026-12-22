import { describe, expect, it } from 'vitest';
import { createIdlePyBot } from '@/pybot/runner';
import { startDebugRun } from './debugSession';
import { cancelIdeChat, confirmIdeChat, createIdeChatSession, sendIdeChat } from './ideChat';
import {
  appendIdeLogs,
  filterIdeLogs,
  logsFromChat,
  logsFromDebugRun,
  logsFromStep,
  logsFromTrial,
  MAX_IDE_LOGS,
  type IdeLogEntry,
} from './ideLogs';
import { createSeedGameState, DEFAULT_SEED, runTrial, stepSession } from './session';

describe('PyBotIDE StarBot chat integration', () => {
  it('answers read-only queries immediately without mutating GameState', () => {
    const state = createSeedGameState(DEFAULT_SEED);
    const res = sendIdeChat(createIdeChatSession(), 'status', state);
    expect(res.appliedActions).toEqual([]);
    expect(res.gameState).toBe(state);
    expect(res.chat.pending).toBeNull();
    expect(res.replyText).not.toBeNull();
  });

  it('executes direct navigation commands and runs 2-step Confirm/Cancel for probe purchases', () => {
    const state = createSeedGameState(DEFAULT_SEED);
    expect(state.gamePhase).toBe('SPACEPORT_WELCOME');

    const marketStep = sendIdeChat(createIdeChatSession(), 'market', state);
    expect(marketStep.gameState.gamePhase).toBe('SPACEPORT_MARKET');
    expect(marketStep.appliedActions.length).toBeGreaterThan(0);

    const proposed = sendIdeChat(marketStep.chat, 'buy 1 recon probe', marketStep.gameState);
    expect(proposed.chat.pending).not.toBeNull();
    expect(proposed.gameState.probes.recon_mk1).toBe(0);

    const cancelled = cancelIdeChat(proposed.chat, proposed.gameState);
    expect(cancelled.chat.pending).toBeNull();
    expect(cancelled.gameState.probes.recon_mk1).toBe(0);

    const confirmed = confirmIdeChat(proposed.chat, proposed.gameState);
    expect(confirmed.chat.pending).toBeNull();
    expect(confirmed.appliedActions.length).toBeGreaterThan(0);
    expect(confirmed.gameState.probes.recon_mk1).toBe(1);
  });
});

describe('PyBotIDE structured log aggregation and filtering', () => {
  it('categorizes Probe, PythonVM, AutoPylot, and Fault logs across debug, trial, step, and chat', () => {
    const state = createSeedGameState(DEFAULT_SEED);
    const pybot = createIdlePyBot(0);
    const script = [
      'from pybot.debug import breakpoint, watch, dump_memory',
      'from pybot.log import emit',
      'def main():',
      '    emit("sensor ok")',
      '    watch(42)',
      '    dump_memory()',
      '    breakpoint()',
      '    return None',
      '',
    ].join('\n');

    const debugLogs = logsFromDebugRun(startDebugRun(script, state, pybot), 5, 1);
    expect(filterIdeLogs(debugLogs, 'probe')).toHaveLength(1);
    expect(filterIdeLogs(debugLogs, 'pythonvm').length).toBeGreaterThanOrEqual(4);

    const faultLogs = logsFromDebugRun(
      startDebugRun('def main():\n    x = 1 // 0\n    return None\n', state, pybot),
      6,
      20
    );
    expect(filterIdeLogs(faultLogs, 'fault')).toHaveLength(1);

    const trialLogs = logsFromTrial(
      runTrial(
        'from pybot.commands import enter_market\ndef main():\n    return enter_market()\n',
        state,
        pybot
      ),
      7,
      30
    );
    expect(filterIdeLogs(trialLogs, 'autopylot')).toHaveLength(1);
    expect(filterIdeLogs(trialLogs, 'pythonvm')).toHaveLength(1);

    const stepLogs = logsFromStep(
      stepSession(
        'from pybot.commands import enter_market\ndef main():\n    return enter_market()\n',
        state,
        pybot,
        []
      ),
      8,
      40
    );
    expect(filterIdeLogs(stepLogs, 'autopylot')).toHaveLength(1);

    const marketStep = sendIdeChat(createIdeChatSession(), 'market', state);
    const chatLogs = logsFromChat('market', marketStep, 50);
    expect(chatLogs).toHaveLength(1);
    expect(chatLogs[0]?.category).toBe('autopylot');

    const probeBuy = sendIdeChat(marketStep.chat, 'buy 1 recon probe', marketStep.gameState);
    const probeBought = confirmIdeChat(probeBuy.chat, probeBuy.gameState);
    const probeLogs = logsFromChat('confirm', probeBought, 60);
    expect(probeLogs).toHaveLength(1);
    expect(probeLogs[0]?.category).toBe('probe');
  });

  it('bounds retained logs to MAX_IDE_LOGS', () => {
    const many: readonly IdeLogEntry[] = Array.from({ length: MAX_IDE_LOGS + 25 }, (_, i) => ({
      id: `log-${i}`,
      category: 'pythonvm',
      timestamp: 'T+0s',
      message: `msg ${i}`,
    }));
    const trimmed = appendIdeLogs([], many);
    expect(trimmed).toHaveLength(MAX_IDE_LOGS);
    expect(trimmed[0]?.id).toBe('log-25');
  });
});
