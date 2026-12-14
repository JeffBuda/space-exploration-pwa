// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearDebugLog, getDebugLog } from './debugLog';
import {
  SETTLE_SAMPLE_MS,
  TRACE_HOT_MS,
  TRACE_TICK_MS,
  createViewportTrace,
  type ViewportTrace,
} from './viewportTrace';

let mainBottom = 844;
let trace: ViewportTrace | null = null;

function labels(): string[] {
  return getDebugLog().map((entry) => entry.label);
}

function count(label: string): number {
  return labels().filter((l) => l === label).length;
}

function start(): ViewportTrace {
  trace = createViewportTrace(window, document);
  return trace;
}

beforeEach(() => {
  vi.useFakeTimers();
  mainBottom = 844;
  Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true });
  Object.defineProperty(window, 'visualViewport', { value: null, configurable: true });
  Object.defineProperty(window, 'screen', {
    value: { width: 390, height: 844, availHeight: 844 },
    configurable: true,
  });
  Object.defineProperty(window, 'matchMedia', {
    value: () => ({ matches: false }),
    configurable: true,
  });
  document.body.innerHTML = '<main></main>';
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: Element
  ): DOMRect {
    return { top: 0, bottom: this.tagName === 'MAIN' ? mainBottom : 844, height: 844 } as DOMRect;
  });
  clearDebugLog();
});

afterEach(() => {
  trace?.stop();
  trace = null;
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('createViewportTrace', () => {
  it('opens with the session header and a start sample', () => {
    start();
    expect(labels()).toEqual(['session', 'start']);
  });

  it('stamps every trace line with the render category', () => {
    const t = start();
    t.event('vv.resize');
    expect(getDebugLog().length).toBeGreaterThan(0);
    expect(getDebugLog().every((entry) => entry.category === 'render')).toBe(true);
  });

  it('queues a frame sample and the settle samples after an observed event', () => {
    start();
    vi.advanceTimersByTime(20);
    expect(count('+frame')).toBe(1);
    vi.advanceTimersByTime(SETTLE_SAMPLE_MS.at(-1) ?? 0);
    for (const ms of SETTLE_SAMPLE_MS) expect(count(`+${String(ms)}ms`)).toBe(1);
  });

  it('restarts the settle samples while events keep arriving, so they follow the burst', () => {
    const t = start();
    for (let i = 0; i < 5; i += 1) {
      vi.advanceTimersByTime(50);
      t.event('vv.scroll');
    }
    expect(count('+100ms')).toBe(0);
    vi.advanceTimersByTime(100);
    expect(count('+100ms')).toBe(1);
  });

  it('logs every event, including repeats that changed nothing', () => {
    const t = start();
    t.event('vv.scroll');
    t.event('vv.scroll');
    expect(count('vv.scroll')).toBe(2);
    mainBottom = 700;
    t.event('vv.scroll');
    expect(
      getDebugLog()
        .filter((e) => e.label === 'vv.scroll')
        .at(-1)?.text
    ).toContain('main 0..700');
  });

  it('ticks once a second while hot and goes quiet when the hot window ends', () => {
    start();
    vi.advanceTimersByTime(TRACE_HOT_MS + 5 * TRACE_TICK_MS);
    expect(count('tick')).toBe(TRACE_HOT_MS / TRACE_TICK_MS - 1);
    const after = getDebugLog().length;
    vi.advanceTimersByTime(5 * TRACE_TICK_MS);
    expect(getDebugLog()).toHaveLength(after);
  });

  it('re-heats on a new event so ticking resumes', () => {
    const t = start();
    vi.advanceTimersByTime(TRACE_HOT_MS + 2 * TRACE_TICK_MS);
    const quiet = count('tick');
    t.event('focusin INPUT');
    vi.advanceTimersByTime(3 * TRACE_TICK_MS);
    expect(count('tick')).toBeGreaterThan(quiet);
  });

  it('ignores a touch when cold and the shell fills the screen', () => {
    const t = start();
    vi.advanceTimersByTime(TRACE_HOT_MS + 2 * TRACE_TICK_MS);
    const before = getDebugLog().length;
    t.touch('touchend');
    vi.advanceTimersByTime(2000);
    expect(getDebugLog()).toHaveLength(before);
  });

  it('traces a touch when cold but a gap shows, and shows the fix after the drag', () => {
    const t = start();
    vi.advanceTimersByTime(TRACE_HOT_MS + 2 * TRACE_TICK_MS);
    mainBottom = 700;
    t.touch('touchstart');
    expect(count('touchstart')).toBe(1);
    mainBottom = 844;
    t.touch('touchend');
    vi.advanceTimersByTime(150);
    expect(count('touchend')).toBe(1);
    expect(getDebugLog().at(-1)?.text).toContain('gap visual=-');
  });

  it('traces a touch while hot even with no gap', () => {
    const t = start();
    mainBottom = 600;
    t.touch('touchend');
    mainBottom = 844;
    expect(count('touchend')).toBe(1);
  });

  it('logs a mark each time it is asked', () => {
    const t = start();
    t.mark('mark');
    t.mark('mark');
    expect(count('mark')).toBe(2);
  });

  it('tags lines with their canonical trigger and before/after phase', () => {
    const t = start();
    t.event('vv.resize');
    const resizeLine = getDebugLog().find((e) => e.label === 'vv.resize');
    expect(resizeLine?.text).toContain('trigger=vv.resize before');
    vi.advanceTimersByTime(400);
    const settleLine = getDebugLog().find((e) => e.label === '+350ms');
    expect(settleLine?.text).toContain('trigger=settle-350ms after');
    const frameLine = getDebugLog().find((e) => e.label === '+frame');
    expect(frameLine?.text).toContain('trigger=frame after');
    expect(getDebugLog().find((e) => e.label === 'start')?.text).toContain('trigger=mount before');
  });

  it('surfaces keyboard-flag flips and top-chrome mounts as mutation triggers', async () => {
    start();
    document.documentElement.setAttribute('data-keyboard-open', 'true');
    await Promise.resolve();
    expect(labels()).toContain('mutation-keyboard-flag');
    document.documentElement.removeAttribute('data-keyboard-open');
    await Promise.resolve();
    expect(count('mutation-keyboard-flag')).toBe(2);
    expect(
      getDebugLog()
        .filter((e) => e.label === 'mutation-keyboard-flag')
        .at(-1)?.text
    ).toContain('dataKb=closed');
    const hud = document.createElement('div');
    hud.setAttribute('data-testid', 'top-hud-bar');
    document.body.append(hud);
    await Promise.resolve();
    expect(labels()).toContain('chrome-mutation');
  });

  it('removes its probes and stops sampling on stop', () => {
    const t = start();
    expect(document.querySelectorAll('[data-viewport-probe]')).toHaveLength(5);
    t.stop();
    expect(document.querySelectorAll('[data-viewport-probe]')).toHaveLength(0);
    const before = getDebugLog().length;
    vi.advanceTimersByTime(5000);
    expect(getDebugLog()).toHaveLength(before);
  });
});
