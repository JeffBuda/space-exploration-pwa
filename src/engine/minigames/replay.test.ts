import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MINIGAME } from '../constants';
import { EMPTY_LOG, normalizeLog, replay, replayTo } from './replay';
import { inputRun, runLog, startRun, stepRun, type MinigameRun } from './run';
import { SIGNAL_JAMMER_SIM as sim } from './signalJammer.sim';
import type { JammerConfig, JammerSimState } from './signalJammer.types';

const config: JammerConfig = { wave: { frequencyTenths: 30, periodMs: 500 } };
const WIN = [30, 500];

describe('normalizeLog', () => {
  it('keeps a well formed log and clamps steps to the window', () => {
    const log = { steps: 9999, events: [{ step: 0, input: WIN }] };
    expect(normalizeLog(log, 600)).toEqual({ steps: 600, events: log.events });
  });

  it.each([
    ['not an object', 5],
    ['null', null],
    ['an array', []],
    ['negative steps', { steps: -1, events: [] }],
    ['fractional steps', { steps: 1.5, events: [] }],
    ['events not an array', { steps: 5, events: 'x' }],
    ['a malformed event', { steps: 5, events: [{ step: 0 }] }],
    ['a negative event step', { steps: 5, events: [{ step: -1, input: [1] }] }],
    ['non-integer input', { steps: 5, events: [{ step: 0, input: [0.5] }] }],
    ['too many input values', { steps: 5, events: [{ step: 0, input: [1, 2, 3, 4, 5] }] }],
    [
      'decreasing steps',
      {
        steps: 5,
        events: [
          { step: 3, input: [1] },
          { step: 2, input: [1] },
        ],
      },
    ],
    ['null event', { steps: 5, events: [null] }],
  ])('rejects %s as the empty log', (_name, raw) => {
    expect(normalizeLog(raw, 600)).toBe(EMPTY_LOG);
  });

  it('rejects a log over the event cap', () => {
    const events = Array.from({ length: MINIGAME.MAX_LOG_EVENTS + 1 }, () => ({
      step: 0,
      input: [1],
    }));
    expect(normalizeLog({ steps: 5, events }, 600)).toBe(EMPTY_LOG);
  });
});

describe('replay', () => {
  it('wins when the logged inputs jam the signal, and records the mode changes', () => {
    const verdict = replay(sim, config, { steps: 100, events: [{ step: 4, input: WIN }] });
    expect(verdict).toEqual({
      won: true,
      steps: 5,
      finalMode: 'JAMMED',
      trace: [[4, 'TUNING', 'JAMMED']],
    });
  });

  it('loses when the window closes, and when nothing was played', () => {
    expect(replay(sim, config, { steps: 600, events: [] })).toMatchObject({
      won: false,
      finalMode: 'TIMED_OUT',
      trace: [[599, 'TUNING', 'TIMED_OUT']],
    });
    expect(replay(sim, config, EMPTY_LOG)).toMatchObject({ won: false, steps: 0 });
  });

  it('only runs the steps the log claims', () => {
    const log = { steps: 3, events: [{ step: 4, input: WIN }] };
    expect(replay(sim, config, log)).toMatchObject({ won: false, steps: 3 });
  });

  it('the last input logged at the same step wins', () => {
    const log = {
      steps: 10,
      events: [
        { step: 2, input: [10, 200] },
        { step: 2, input: WIN },
      ],
    };
    expect(replay(sim, config, log).won).toBe(true);
    const reversed = { steps: 10, events: [...log.events].reverse() };
    expect(replay(sim, config, reversed).won).toBe(false);
  });

  it('replayTo stops before the given step and exposes the sim state', () => {
    const log = { steps: 50, events: [{ step: 10, input: WIN }] };
    expect(replayTo(sim, config, log, 10)).toMatchObject({ steps: 10, state: { mode: 'TUNING' } });
    expect(replayTo(sim, config, log, 11)).toMatchObject({
      won: true,
      state: { mode: 'JAMMED', step: 11 },
    });
  });
});

describe('run vs replay parity', () => {
  /** Plays the live-run API the way the UI does: input arrives between steps. */
  function playRun(
    inputs: Readonly<Record<number, readonly number[]>>,
    steps: number
  ): MinigameRun<JammerSimState> {
    return Array.from({ length: steps }).reduce<MinigameRun<JammerSimState>>(
      (acc, _, step) => {
        const raw = inputs[step];
        return stepRun(sim, config, raw ? inputRun(acc, raw) : acc);
      },
      startRun(sim, config)
    );
  }
  const playLive = (inputs: Readonly<Record<number, readonly number[]>>, steps: number) =>
    runLog(playRun(inputs, steps));

  it('a live run and the replay of its log agree on every step count and verdict', () => {
    fc.assert(
      fc.property(
        fc.dictionary(
          fc.integer({ min: 0, max: 80 }),
          fc.tuple(fc.integer({ min: 8, max: 72 }), fc.integer({ min: 180, max: 1320 }))
        ),
        fc.integer({ min: 0, max: 700 }),
        (rawInputs, steps) => {
          const inputs: Record<number, readonly number[]> = rawInputs;
          const live = playLive(inputs, steps);
          const verdict = replay(sim, config, live);
          expect(verdict.steps).toBe(live.steps);
          const direct = playRun(inputs, steps);
          expect(verdict.finalMode).toBe(direct.state.mode);
          expect(verdict.won).toBe(sim.isWin(direct.state));
        }
      ),
      { numRuns: 200 }
    );
  });

  it('frame jitter cannot change the verdict: only the log decides', () => {
    const events = [
      { step: 7, input: [12, 300] },
      { step: 40, input: WIN },
    ];
    const a = replay(sim, config, { steps: 600, events });
    const b = replay(sim, config, { steps: 600, events: [...events] });
    expect(a).toEqual(b);
  });
});
