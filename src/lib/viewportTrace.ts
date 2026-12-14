import { appendDebugLog, type DebugLogCategory } from './debugLog';
import {
  formatSessionHeader,
  formatViewportSnapshot,
  hasBottomGap,
  mountViewportProbes,
} from './viewportSnapshot';

/** Every viewport-trace line is the `render` subcategory of the Debug log. */
const RENDER_CATEGORY: DebugLogCategory = 'render';

/** After a viewport event the trace stays hot this long: it samples once a second even if silent. */
export const TRACE_HOT_MS = 10_000;

/** Samples after the last event of a burst: they catch the settled state, and a missing event. */
export const SETTLE_SAMPLE_MS: readonly number[] = [100, 350, 700, 1500];

/** While hot, one sample per second even if nothing fires. */
export const TRACE_TICK_MS = 1000;

export interface ViewportTrace {
  /** A browser event: logs the state, runs hot and queues the settle samples. */
  event: (label: string) => void;
  /** A touch: traced only while hot or while the shell leaves a gap (the drag that fixes it). */
  touch: (label: string) => void;
  /** An on-demand snapshot. */
  mark: (label: string) => void;
  stop: () => void;
}

/** Canonical trigger name for a trace label: the settle/frame/mount spellings the device logs use. */
function triggerOf(label: string): string {
  if (label === 'start') return 'mount';
  if (label === '+frame') return 'frame';
  if (label.startsWith('+')) return `settle-${label.slice(1)}`;
  if (label === 'tick') return 'tick';
  return label;
}

/**
 * Records the viewport state to the Debug log: one line per event (an event that changed
 * nothing is still evidence of what fires), samples after the last event of a burst, and a
 * tick each second while hot, so a value that stays wrong is logged rather than silent.
 * Every line carries `trigger=<cause> before|after …` with the full snapshot, and a
 * MutationObserver surfaces `data-keyboard-open` flips (incl. true→false) plus top-HUD /
 * drawer / shell mount-unmount as their own trigger lines.
 * It only reads: it never changes layout, scroll or focus.
 */
export function createViewportTrace(win: Window, doc: Document): ViewportTrace {
  const mounted = mountViewportProbes(doc);
  let hotUntil = 0;
  let settleTimers: ReturnType<typeof setTimeout>[] = [];
  let frame: number | null = null;
  let ticker: ReturnType<typeof setInterval> | null = null;

  const snapshot = (): string => formatViewportSnapshot(win, doc, mounted.probes);

  const sample = (label: string, phase: 'before' | 'after' = 'after'): void => {
    appendDebugLog(
      label,
      `trigger=${triggerOf(label)} ${phase} ${snapshot()}`,
      Date.now(),
      RENDER_CATEGORY
    );
  };

  const cancelSettle = (): void => {
    settleTimers.forEach(clearTimeout);
    settleTimers = [];
    if (frame !== null) win.cancelAnimationFrame(frame);
    frame = null;
  };

  const queueSettle = (): void => {
    cancelSettle();
    frame = win.requestAnimationFrame(() => {
      frame = null;
      sample('+frame');
    });
    settleTimers = SETTLE_SAMPLE_MS.map((ms) =>
      setTimeout(() => {
        sample(`+${String(ms)}ms`);
      }, ms)
    );
  };

  const stopTicker = (): void => {
    if (ticker !== null) clearInterval(ticker);
    ticker = null;
  };

  const heat = (): void => {
    hotUntil = Date.now() + TRACE_HOT_MS;
    ticker ??= setInterval(() => {
      if (Date.now() >= hotUntil) stopTicker();
      else sample('tick');
    }, TRACE_TICK_MS);
  };

  const observe = (label: string): void => {
    heat();
    sample(label, 'before');
    queueSettle();
  };

  // `data-keyboard-open` flips (incl. true→false) and shell-chrome mount/unmount, as
  // first-class trigger lines: a stuck container shows up here even if no viewport
  // event fires alongside it. Chrome detection matches the probe testids only.
  const CHROME_IDS = ['top-hud-bar', 'bottom-drawer', 'app-shell', 'chat-composer'] as const;
  const touchesChrome = (node: Node): boolean =>
    node instanceof Element &&
    (CHROME_IDS.some((id) => node.getAttribute('data-testid') === id) ||
      CHROME_IDS.some((id) => node.querySelector(`[data-testid="${id}"]`) !== null));
  const mutationObserver =
    typeof MutationObserver === 'undefined'
      ? null
      : new MutationObserver((records) => {
          for (const record of records) {
            if (record.type === 'attributes') {
              observe('mutation-keyboard-flag');
              return;
            }
            const nodes = [...record.addedNodes, ...record.removedNodes];
            if (nodes.some(touchesChrome)) {
              observe('chrome-mutation');
              return;
            }
          }
        });
  mutationObserver?.observe(doc.documentElement, {
    attributes: true,
    attributeFilter: ['data-keyboard-open'],
  });
  mutationObserver?.observe(doc.body, { childList: true, subtree: true });

  appendDebugLog('session', formatSessionHeader(win, doc), Date.now(), RENDER_CATEGORY);
  observe('start');

  return {
    event: observe,
    touch: (label) => {
      if (Date.now() < hotUntil || hasBottomGap(win, doc)) observe(label);
    },
    mark: observe,
    stop: () => {
      mutationObserver?.disconnect();
      cancelSettle();
      stopTicker();
      mounted.remove();
    },
  };
}
