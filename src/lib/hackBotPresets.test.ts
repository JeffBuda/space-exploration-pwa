import { describe, expect, it } from 'vitest';
import { HACK_BOT_DWELL_SECONDS, HACK_BOT_MAX_RUNS_PER_SESSION } from '@/engine/hackBotConstants';
import type { HackBotTurnInput } from '@/engine/hackBotTurn.types';
import { expectNoNpcWord } from '@/test/noNpcCopy';
import { checkFreighterScript } from './pybotFreighterCheck';
import { createPyBotFreighterTurnEvaluator } from './pybotFreighterRunner';
import { HACK_BOT_PRESETS, HACK_GUIDE_TIPS, type HackBotPreset } from './hackBotPresets';

const evaluate = createPyBotFreighterTurnEvaluator();

function presetNamed(id: string): HackBotPreset {
  const preset = HACK_BOT_PRESETS.find((candidate) => candidate.id === id);
  if (preset === undefined) throw new Error(`no preset ${id}`);
  return preset;
}

function runPreset(id: string, overrides: Partial<HackBotTurnInput> = {}) {
  return evaluate({
    botId: 'bot-1',
    nodeId: 'aster',
    nodeName: 'Aster',
    cargoSymbol: null,
    cargoQty: 0,
    capacity: 40,
    quotes: [{ symbol: 'Fe', bid: 9, ask: 10 }],
    lanes: [
      { toNodeId: 'borealis', toName: 'Borealis', distanceLY: 2, travelSeconds: 120 },
      { toNodeId: 'cygnus', toName: 'Cygnus', distanceLY: 1, travelSeconds: 60 },
    ],
    memory: {},
    rngScope: 'presets:bot-1:turn:0',
    turnIndex: 0,
    ...overrides,
    source: presetNamed(id).code,
  });
}

const HOLDING = { cargoSymbol: 'Fe', cargoQty: 8 };

describe('HACK_BOT_PRESETS', () => {
  it('has six presets with unique ids and non-empty code', () => {
    expect(HACK_BOT_PRESETS).toHaveLength(6);
    expect(new Set(HACK_BOT_PRESETS.map((preset) => preset.id)).size).toBe(6);
    HACK_BOT_PRESETS.forEach((preset) => {
      expect(preset.code.trim()).not.toBe('');
    });
  });

  it.each(HACK_BOT_PRESETS)('$id passes the real Check for the freighter target', (preset) => {
    expect(checkFreighterScript(preset.code)).toBeNull();
  });

  it.each(HACK_BOT_PRESETS)('$id runs in the real VM without a fault at a port', (preset) => {
    expect(runPreset(preset.id).fault).toBeNull();
    expect(runPreset(preset.id, HOLDING).fault).toBeNull();
    expect(runPreset(preset.id, { lanes: [], quotes: [] }).fault).toBeNull();
  });

  it('uses no NPC wording in a label, a summary or a snippet', () => {
    HACK_BOT_PRESETS.forEach((preset) => {
      expectNoNpcWord(preset.label);
      expectNoNpcWord(preset.summary);
      expectNoNpcWord(preset.code);
    });
  });
});

describe('what each preset does', () => {
  it('shuttle departs by the quickest lane, and waits at a port with no lane', () => {
    expect(runPreset('shuttle').command).toEqual({ kind: 'depart', toNodeId: 'cygnus' });
    expect(runPreset('shuttle', { lanes: [] }).command).toBeNull();
  });

  it('round trip buys at its start port, then sells at the next and flies home', () => {
    const start = runPreset('round-trip');
    expect(start.command).toEqual({ kind: 'buy', symbol: 'Fe', qty: 10 });
    expect(start.memory).toEqual({ home: 'aster' });
    const sell = runPreset('round-trip', {
      ...HOLDING,
      nodeId: 'borealis',
      memory: { home: 'aster' },
    });
    expect(sell.command).toEqual({ kind: 'sell', symbol: 'Fe', qty: 8 });
    const home = runPreset('round-trip', {
      nodeId: 'borealis',
      memory: { home: 'aster' },
      lanes: [{ toNodeId: 'aster', toName: 'Aster', distanceLY: 2, travelSeconds: 120 }],
    });
    expect(home.command).toEqual({ kind: 'depart', toNodeId: 'aster' });
  });

  it('patient seller sells only above its margin, otherwise it moves on', () => {
    const memory = { paid: 10 };
    const low = runPreset('patient-seller', {
      ...HOLDING,
      memory,
      quotes: [{ symbol: 'Fe', bid: 10, ask: 11 }],
    });
    expect(low.command?.kind).toBe('depart');
    const high = runPreset('patient-seller', {
      ...HOLDING,
      memory,
      quotes: [{ symbol: 'Fe', bid: 11, ask: 12 }],
    });
    expect(high.command).toEqual({ kind: 'sell', symbol: 'Fe', qty: 8 });
    const buy = runPreset('patient-seller');
    expect(buy.command).toEqual({ kind: 'buy', symbol: 'Fe', qty: 10 });
    expect(buy.memory).toMatchObject({ paid: 10 });
  });

  it('fill the hold buys what fits, and will not sell back where it bought', () => {
    const buy = runPreset('fill-the-hold');
    expect(buy.command).toEqual({ kind: 'buy', symbol: 'Fe', qty: 40 });
    const here = runPreset('fill-the-hold', { ...HOLDING, memory: { bought_at: 'aster' } });
    expect(here.command).toEqual({ kind: 'depart', toNodeId: 'cygnus' });
    const elsewhere = runPreset('fill-the-hold', { ...HOLDING, memory: { bought_at: 'zed' } });
    expect(elsewhere.command).toEqual({ kind: 'sell', symbol: 'Fe', qty: 8 });
  });

  it('port watcher never trades and rotates through the lanes with a counter in notes', () => {
    const first = runPreset('port-watcher');
    expect(first.command).toEqual({ kind: 'depart', toNodeId: 'borealis' });
    const second = runPreset('port-watcher', { memory: first.memory });
    expect(second.command).toEqual({ kind: 'depart', toNodeId: 'cygnus' });
    const third = runPreset('port-watcher', { memory: second.memory });
    expect(third.command).toEqual({ kind: 'depart', toNodeId: 'borealis' });
  });

  it('clear the hold sells only what a port quotes, then moves on', () => {
    expect(runPreset('clear-the-hold', HOLDING).command).toEqual({
      kind: 'sell',
      symbol: 'Fe',
      qty: 8,
    });
    const unquoted = runPreset('clear-the-hold', { ...HOLDING, quotes: [] });
    expect(unquoted.command).toEqual({ kind: 'depart', toNodeId: 'cygnus' });
  });
});

describe('HACK_GUIDE_TIPS', () => {
  it('uses no NPC wording in any title or body', () => {
    HACK_GUIDE_TIPS.forEach((tip) => {
      expectNoNpcWord(tip.title);
      expectNoNpcWord(tip.body);
    });
  });

  it('states the dwell and the run cap the engine really uses', () => {
    const timing = HACK_GUIDE_TIPS.find((tip) => tip.title === 'When it runs');
    expect(timing?.body).toContain(`${String(HACK_BOT_DWELL_SECONDS / 60)}-minute dwell`);
    expect(timing?.body).toContain(`${String(HACK_BOT_MAX_RUNS_PER_SESSION)} runs a visit`);
  });
});
