import { beforeEach, describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { buyProbe, launchProbe, PROBE_DIRECTIONS } from '@/engine/probeEngine';
import { clearPyBotVmLog, getPyBotVmLogSnapshot } from '@/lib/pybotVmLog';
import { DEFAULT_RECON_PROBE_SOURCE } from '@/pybot/reference/defaultProbeScript';
import { buildProbeHostContext, createPyBotProbeTurnEvaluator } from './pybotProbeRunner';

function stateWithLaunchedProbe(source = DEFAULT_RECON_PROBE_SOURCE) {
  const base = createInitialGameState('probe-runner-seed');
  const docked = { ...base, gamePhase: 'SPACEPORT_WELCOME' as const, credits: 500 };
  const bought = buyProbe(docked, 'recon_mk1');
  const direction = PROBE_DIRECTIONS.find(
    (dir) => launchProbe(bought, 'recon_mk1', dir, { source }) !== bought
  );
  if (!direction) throw new Error('Expected at least one launchable bearing from Sol');
  return launchProbe(bought, 'recon_mk1', direction, { source });
}

describe('pybotProbeRunner', () => {
  beforeEach(() => {
    clearPyBotVmLog();
  });

  it('evaluates DEFAULT_RECON_PROBE_SOURCE and logs PythonVM telemetry', () => {
    const state = stateWithLaunchedProbe();
    const probe = state.activeProbes[0];
    const evaluator = createPyBotProbeTurnEvaluator(state, () => 100);
    const decision = evaluator(probe, 42);
    expect(decision).not.toBeNull();
    expect(decision?.fault).toBeNull();
    const vmLogs = getPyBotVmLogSnapshot();
    expect(
      vmLogs.some((entry) => entry.entityKind === 'probe' && entry.entityId === probe.id)
    ).toBe(true);
  });

  it('records the instruction trace of a probe turn', () => {
    const state = stateWithLaunchedProbe();
    const probe = state.activeProbes[0];
    createPyBotProbeTurnEvaluator(state, () => 100)(probe, 42);
    const entry = getPyBotVmLogSnapshot().find((item) => item.entityKind === 'probe');
    expect(entry?.trace?.length).toBeGreaterThan(0);
    expect(entry?.trace?.at(-1)?.total).toBe(entry?.instructions);
  });

  it('executes pybot.v1.debug hooks as safe no-ops in-game and logs them to PythonVM', () => {
    const script = [
      'from pybot.v1.debug import breakpoint, watch, dump_memory',
      'from pybot.v1.probe.recon import advance',
      'from pybot.v1.probe.log import info',
      'def main():',
      '    breakpoint()',
      '    watch(1 + 2)',
      '    dump_memory()',
      '    info("debug checked")',
      '    return advance("N")',
      '',
    ].join('\n');
    const state = stateWithLaunchedProbe(script);
    const probe = state.activeProbes[0];
    const evaluator = createPyBotProbeTurnEvaluator(state, () => 250);
    const decision = evaluator(probe, 99);
    expect(decision?.fault).toBeNull();
    expect(decision?.nextDirection).toBe('N');
    expect(decision?.logs).toEqual([{ atSeconds: 99, level: 'info', message: 'debug checked' }]);

    const vmLogs = getPyBotVmLogSnapshot();
    const debugKinds = vmLogs.map((entry) => entry.debugEvent).filter(Boolean);
    expect(debugKinds).toEqual(['breakpoint', 'watch', 'dump_memory']);
  });

  it('strictly hides unscanned body safety and elements in buildProbeHostContext', () => {
    const state = stateWithLaunchedProbe();
    const probe = state.activeProbes[0];
    const unscannedState = { ...state, scannedBodyIds: [] };
    const ctx = buildProbeHostContext(unscannedState, probe);
    for (const body of ctx.currentSystemBodies) {
      expect(body.scanned).toBe(false);
      expect(body.safety).toBeUndefined();
      expect(body.elements).toBeUndefined();
    }
  });
});
