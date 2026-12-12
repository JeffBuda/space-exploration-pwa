// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { getBodyVisualSpec } from '@/engine/celestialAppearance';
import { landerConfigFor } from '../config';
import { LANDER_SIM } from '../sim';
import { drawLander, readPalette, type LanderPalette } from './landerDraw';

const PALETTE: LanderPalette = {
  background: 'bg',
  terrain: 'terrain',
  terrainEdge: 'edge',
  pad: 'pad',
  probe: 'probe',
  flame: 'flame',
  crash: 'crash',
  star: 'star',
};

const config = landerConfigFor('draw-test::Safe moon::1');

function fakeContext() {
  const fills: string[] = [];
  const strokes: string[] = [];
  const ctx = {
    clearRect: vi.fn(),
    fillRect: vi.fn(() => fills.push(ctx.fillStyle)),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(() => strokes.push(ctx.strokeStyle)),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    globalAlpha: 1,
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, fills, strokes };
}

describe('drawLander', () => {
  const flying = LANDER_SIM.init(config);

  it('paints the sky, terrain, pads and probe, with a flame for each held thruster', () => {
    const { ctx, fills, strokes } = fakeContext();
    drawLander(ctx, config, { ...flying, up: 1, left: 1, right: 1 }, PALETTE);
    expect(fills).toContain('bg');
    expect(fills.filter((fill) => fill === 'flame')).toHaveLength(3);
    expect(strokes).toContain('pad');
    expect(strokes.at(-1)).toBe('probe');
  });

  it('paints no flame without fuel or outside flight, and the probe red after a crash', () => {
    const noFuel = fakeContext();
    drawLander(noFuel.ctx, config, { ...flying, fuel: 0, up: 1 }, PALETTE);
    expect(noFuel.fills).not.toContain('flame');
    const crashed = fakeContext();
    drawLander(crashed.ctx, config, { ...flying, mode: 'CRASHED_IMPACT', up: 1 }, PALETTE);
    expect(crashed.fills).not.toContain('flame');
    expect(crashed.strokes.at(-1)).toBe('crash');
  });
});

describe('readPalette', () => {
  it('resolves tokens, and falls back when a token is missing', () => {
    const root = document.createElement('div');
    root.style.setProperty('--primary', '1 2% 3%');
    const palette = readPalette(root);
    expect(palette.flame).toBe('hsl(1 2% 3%)');
    expect(palette.background).toBe('hsl(230 40% 6%)');
  });

  it('tints sky and terrain from the body spec, keeping token probe colours', () => {
    const root = document.createElement('div');
    const spec = getBodyVisualSpec('seed-a', { id: 'lander-body', kind: 'moon' });
    const palette = readPalette(root, spec);
    expect(palette.background).toBe(spec.skyHex);
    expect(palette.terrain).toBe(spec.terrainHex);
    expect(palette.terrainEdge).toBe(spec.primaryHex);
    expect(palette.pad).toBe('hsl(140 70% 55%)');
  });
});
