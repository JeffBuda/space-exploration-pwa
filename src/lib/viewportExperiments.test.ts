// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import {
  EXPERIMENT_ATTR,
  NUDGE_SCROLL_PX,
  VIEWPORT_EXPERIMENTS,
  type ExperimentEnv,
} from './viewportExperiments';

const META = 'width=device-width, initial-scale=1.0, viewport-fit=cover';

let log: ReturnType<typeof vi.fn<(label: string) => void>>;
let scrollTo: Mock;

function experiment(id: string) {
  const found = VIEWPORT_EXPERIMENTS.find((candidate) => candidate.id === id);
  if (!found) throw new Error(`no experiment ${id}`);
  return found;
}

function env(): ExperimentEnv {
  return { win: window, doc: document, log };
}

function nextFrames(count: number): void {
  for (let i = 0; i < count; i += 1) vi.advanceTimersToNextFrame();
}

beforeEach(() => {
  vi.useFakeTimers();
  log = vi.fn();
  scrollTo = vi.fn();
  window.scrollTo = scrollTo;
  document.head.innerHTML = `<meta name="viewport" content="${META}">`;
  document.documentElement.removeAttribute(EXPERIMENT_ATTR);
});

afterEach(() => {
  vi.useRealTimers();
  document.head.innerHTML = '';
  document.documentElement.removeAttribute(EXPERIMENT_ATTR);
});

describe('VIEWPORT_EXPERIMENTS', () => {
  it('lists the three experiments, with only the strip a toggle', () => {
    expect(VIEWPORT_EXPERIMENTS.map(({ id, isOn }) => [id, isOn !== undefined])).toEqual([
      ['nudge-scroll', false],
      ['reapply-meta', false],
      ['lvh-strip', true],
    ]);
  });
});

describe('nudge scroll', () => {
  it('makes room, scrolls, then scrolls back and removes the room two frames later', () => {
    experiment('nudge-scroll').run(env());
    const root = document.documentElement;
    expect(root.getAttribute(EXPERIMENT_ATTR)).toBe('tall');
    expect(scrollTo).toHaveBeenCalledWith(0, NUDGE_SCROLL_PX);
    expect(log.mock.calls.map(([label]) => label)).toEqual([
      'exp nudge: before',
      'exp nudge: scrolled',
    ]);
    nextFrames(2);
    expect(scrollTo).toHaveBeenLastCalledWith(0, 0);
    expect(root.hasAttribute(EXPERIMENT_ATTR)).toBe(false);
    expect(log).toHaveBeenLastCalledWith('exp nudge: returned');
  });

  it('puts back an experiment that was already applied', () => {
    document.documentElement.setAttribute(EXPERIMENT_ATTR, 'lvh-strip');
    experiment('nudge-scroll').run(env());
    nextFrames(2);
    expect(document.documentElement.getAttribute(EXPERIMENT_ATTR)).toBe('lvh-strip');
  });
});

describe('re-apply viewport meta', () => {
  it('drops viewport-fit=cover for two frames, then restores the meta exactly', () => {
    const meta = document.querySelector('meta[name="viewport"]');
    experiment('reapply-meta').run(env());
    expect(meta?.getAttribute('content')).toBe('width=device-width, initial-scale=1.0');
    nextFrames(2);
    expect(meta?.getAttribute('content')).toBe(META);
    expect(log.mock.calls.map(([label]) => label)).toEqual([
      'exp meta: before',
      'exp meta: viewport-fit removed',
      'exp meta: restored',
    ]);
  });

  it('says so when the page has no viewport meta', () => {
    document.head.innerHTML = '';
    experiment('reapply-meta').run(env());
    expect(log).toHaveBeenCalledWith('exp meta: no viewport meta');
    nextFrames(2);
    expect(log).toHaveBeenCalledTimes(1);
  });

  it('keeps a meta without viewport-fit as it was', () => {
    document.head.innerHTML = '<meta name="viewport">';
    const meta = document.querySelector('meta[name="viewport"]');
    experiment('reapply-meta').run(env());
    nextFrames(2);
    expect(meta?.getAttribute('content')).toBe('');
  });
});

describe('lvh shell + red strip', () => {
  it('toggles on and off, logging each state', () => {
    const strip = experiment('lvh-strip');
    strip.run(env());
    expect(document.documentElement.getAttribute(EXPERIMENT_ATTR)).toBe('lvh-strip');
    expect(strip.isOn?.(document)).toBe(true);
    expect(log).toHaveBeenLastCalledWith('exp lvh-strip: on');
    strip.run(env());
    expect(document.documentElement.hasAttribute(EXPERIMENT_ATTR)).toBe(false);
    expect(strip.isOn?.(document)).toBe(false);
    expect(log).toHaveBeenLastCalledWith('exp lvh-strip: off');
  });
});
