import { LANDER } from '../constants';
import type { LanderConfig, LanderSimState } from '../types';
import { isCrash } from './landerView';

export interface LanderPalette {
  readonly background: string;
  readonly terrain: string;
  readonly terrainEdge: string;
  readonly pad: string;
  readonly probe: string;
  readonly flame: string;
  readonly crash: string;
  readonly star: string;
}

/** Size of the drawing surface in world units; the sim counts thousandths of these. */
export const WORLD_UNITS = {
  width: LANDER.WORLD_WIDTH / 1000,
  height: LANDER.WORLD_HEIGHT / 1000,
} as const;

const units = (milli: number): number => milli / 1000;
const HALF_WIDTH = units(LANDER.PROBE_HALF_WIDTH);
const FOOT = units(LANDER.PROBE_FOOT_OFFSET);

/**
 * Canvas cannot read CSS variables, so resolve the semantic HSL tokens once.
 * When the landed body's visual spec is given, the sky and terrain take its
 * tints so the horizon matches the body's orbital colours; probe, pad and
 * flame stay token colours for legibility.
 */
export function readPalette(
  root: HTMLElement,
  spec?: { readonly skyHex: string; readonly terrainHex: string; readonly primaryHex: string }
): LanderPalette {
  const style = getComputedStyle(root);
  const token = (name: string, fallback: string) => {
    const value = style.getPropertyValue(name).trim();
    return `hsl(${value || fallback})`;
  };
  return {
    background: spec?.skyHex ?? token('--background', '230 40% 6%'),
    terrain: spec?.terrainHex ?? token('--muted', '230 30% 15%'),
    terrainEdge: spec?.primaryHex ?? token('--border', '230 30% 20%'),
    pad: token('--color-success', '140 70% 55%'),
    probe: token('--foreground', '190 60% 90%'),
    flame: token('--primary', '190 90% 55%'),
    crash: token('--color-danger', '0 70% 55%'),
    star: token('--foreground', '190 60% 90%'),
  };
}

function drawStars(ctx: CanvasRenderingContext2D, config: LanderConfig, color: string) {
  ctx.fillStyle = color;
  for (const star of config.stars) {
    ctx.globalAlpha = star.alpha;
    ctx.fillRect(units(star.x), units(star.y), star.radius, star.radius);
  }
  ctx.globalAlpha = 1;
}

function drawTerrain(ctx: CanvasRenderingContext2D, config: LanderConfig, p: LanderPalette) {
  const stepX = WORLD_UNITS.width / (config.terrain.length - 1);
  ctx.beginPath();
  ctx.moveTo(0, WORLD_UNITS.height);
  config.terrain.forEach((y, i) => {
    ctx.lineTo(i * stepX, units(y));
  });
  ctx.lineTo(WORLD_UNITS.width, WORLD_UNITS.height);
  ctx.closePath();
  ctx.fillStyle = p.terrain;
  ctx.fill();
  ctx.strokeStyle = p.terrainEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = p.pad;
  ctx.lineWidth = 4;
  for (const pad of config.pads) {
    ctx.beginPath();
    ctx.moveTo(units(pad.x1), units(pad.y));
    ctx.lineTo(units(pad.x2), units(pad.y));
    ctx.stroke();
  }
}

function drawFlames(ctx: CanvasRenderingContext2D, state: LanderSimState, color: string) {
  if (state.fuel <= 0) return;
  const x = units(state.x);
  const y = units(state.y);
  const length = (flicker: number) => 8 + (state.step % 4) * flicker;
  ctx.fillStyle = color;
  if (state.up === 1) ctx.fillRect(x - 4, y + FOOT, 8, length(3));
  if (state.left === 1) ctx.fillRect(x + 12, y - 4, length(2), 4);
  if (state.right === 1) ctx.fillRect(x - 12 - length(2), y - 4, length(2), 4);
}

function drawProbe(ctx: CanvasRenderingContext2D, state: LanderSimState, p: LanderPalette) {
  const color = isCrash(state.mode) ? p.crash : p.probe;
  const x = units(state.x);
  const y = units(state.y);
  ctx.fillStyle = color;
  ctx.fillRect(x - 10, y - 12, 20, 18);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 10, y + 6);
  ctx.lineTo(x - HALF_WIDTH, y + FOOT);
  ctx.moveTo(x + 10, y + 6);
  ctx.lineTo(x + HALF_WIDTH, y + FOOT);
  ctx.stroke();
}

/** Paint one frame of the course in world units (the caller scales the context). */
export function drawLander(
  ctx: CanvasRenderingContext2D,
  config: LanderConfig,
  state: LanderSimState,
  palette: LanderPalette
): void {
  ctx.clearRect(0, 0, WORLD_UNITS.width, WORLD_UNITS.height);
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, WORLD_UNITS.width, WORLD_UNITS.height);
  drawStars(ctx, config, palette.star);
  drawTerrain(ctx, config, palette);
  if (state.mode === 'FLYING') drawFlames(ctx, state, palette.flame);
  drawProbe(ctx, state, palette);
}
