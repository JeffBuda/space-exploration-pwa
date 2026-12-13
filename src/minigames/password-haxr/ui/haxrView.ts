/** Pure view helpers for Password Haxr: what each slot shows, the clock text and the live-region sentence. */
import type { StatusTone } from '@/components/elements/StatusBadge';
import { MINIGAME } from '@/engine/constants';
import { LETTER_COUNT, PASSWORD_HAXR } from '../constants';
import { haxrLimitSteps } from '../sim';
import type { HaxrConfig, HaxrSimState } from '../types';

export type SlotStatus = 'locked' | 'active' | 'pending' | 'missed';

export interface SlotView {
  readonly index: number;
  readonly status: SlotStatus;
  /** What the slot draws: its letter once known, else a decorative glyph. */
  readonly glyph: string;
  /** What a screen reader hears instead of the glyph. */
  readonly label: string;
}

export interface ClockBadge {
  readonly tone: StatusTone;
  readonly text: string;
}

export const letterOf = (letter: number): string => PASSWORD_HAXR.ALPHABET.charAt(letter);

const STILL_GLYPH = '?';
const URGENT_PERCENT = 25;

/** The decorative glyph of an uncracked slot: it changes 2.5 times a second and never depends on the code. */
export function scrambleGlyph(slot: number, step: number): string {
  const bucket = Math.floor(step / PASSWORD_HAXR.SCRAMBLE_INTERVAL_STEPS);
  return letterOf((bucket * 7 + slot * 5 + 3) % LETTER_COUNT);
}

function slotView(
  config: HaxrConfig,
  state: HaxrSimState,
  index: number,
  reduceMotion: boolean
): SlotView {
  const where = `Slot ${index + 1} of ${String(config.code.length)}`;
  const letter = letterOf(config.code[index]);
  if (index < state.cursor) {
    return { index, status: 'locked', glyph: letter, label: `${where}: ${letter} locked` };
  }
  if (state.mode === 'EXPIRED') {
    return { index, status: 'missed', glyph: letter, label: `${where}: it was ${letter}` };
  }
  const glyph = reduceMotion ? STILL_GLYPH : scrambleGlyph(index, state.step);
  const active = index === state.cursor;
  return {
    index,
    status: active ? 'active' : 'pending',
    glyph,
    label: `${where}: ${active ? 'active, not cracked yet' : 'not cracked yet'}`,
  };
}

export function slotViews(
  config: HaxrConfig,
  state: HaxrSimState,
  reduceMotion: boolean
): readonly SlotView[] {
  return config.code.map((_, index) => slotView(config, state, index, reduceMotion));
}

export function timeLeftPercent(config: HaxrConfig, state: HaxrSimState): number {
  const limit = haxrLimitSteps(config);
  return Math.max(0, Math.round(((limit - state.step) * 100) / limit));
}

export function crackedPercent(config: HaxrConfig, state: HaxrSimState): number {
  return Math.round((state.cursor * 100) / config.code.length);
}

/** Seconds left to a tenth, in whole-number math. */
export function formatSecondsLeft(config: HaxrConfig, state: HaxrSimState): string {
  const left = Math.max(0, haxrLimitSteps(config) - state.step);
  const tenths = Math.floor((left * 10) / MINIGAME.STEPS_PER_SECOND);
  return `${Math.floor(tenths / 10)}.${tenths % 10}s`;
}

export function clockBadge(config: HaxrConfig, state: HaxrSimState): ClockBadge {
  if (state.mode === 'BREACHED') return { tone: 'success', text: 'BREACHED' };
  if (state.mode === 'EXPIRED') return { tone: 'danger', text: 'EXPIRED' };
  const urgent = timeLeftPercent(config, state) <= URGENT_PERCENT;
  return { tone: urgent ? 'danger' : 'caution', text: `TTL ${formatSecondsLeft(config, state)}` };
}

export function slotHeading(config: HaxrConfig, state: HaxrSimState): string {
  if (state.mode === 'EXPIRED') return 'Cipher expired';
  if (state.cursor >= config.code.length) return `All ${String(config.code.length)} slots locked`;
  return `Active slot ${state.cursor + 1} of ${String(config.code.length)}`;
}

/** Slots cracked from a held final state, when it carries them (a win only). */
export function slotsCracked(finalState: unknown): number | undefined {
  if (typeof finalState !== 'object' || finalState === null || !('cursor' in finalState)) {
    return undefined;
  }
  const { cursor } = finalState;
  return typeof cursor === 'number' ? cursor : undefined;
}

/** The polite live-region sentence: it changes only on a guess or at the end, never on every step. */
export function announcement(config: HaxrConfig, state: HaxrSimState): string {
  if (state.mode === 'BREACHED') return 'Access granted. The whole cipher is cracked.';
  if (state.mode === 'EXPIRED') return 'The cipher expired and the terminal locked.';
  if (state.lastResult === 'HIT') {
    const left = config.code.length - state.cursor;
    return `Locked ${letterOf(state.lastLetter)} in slot ${state.cursor}. ${left} to go.`;
  }
  if (state.lastResult === 'MISS') {
    return `${letterOf(state.lastLetter)} is not in slot ${state.cursor + 1}. Try another letter.`;
  }
  return 'Tap or type a letter to try it in the active slot.';
}
