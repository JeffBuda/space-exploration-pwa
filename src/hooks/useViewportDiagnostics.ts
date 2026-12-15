import { useEffect } from 'react';
import { createViewportTrace, type ViewportTrace } from '@/lib/viewportTrace';

let activeTrace: ViewportTrace | null = null;

/** Logs an on-demand viewport snapshot (the Debug view's Mark button); a no-op with no trace. */
export function markViewportTrace(label = 'mark'): void {
  activeTrace?.mark(label);
}

interface Binding {
  readonly target: EventTarget | null;
  readonly type: string;
  readonly handler: EventListener;
  readonly options?: AddEventListenerOptions;
}

function tagOf(target: EventTarget | null): string {
  if (!(target instanceof Element)) return 'window';
  const type = target instanceof HTMLInputElement ? `:${target.type}` : '';
  const id = target.id ? `#${target.id}` : '';
  const role = target.getAttribute('role');
  return `${target.tagName}${type}${id}${role ? `[${role}]` : ''}`;
}

function isTouchEvent(event: Event): event is TouchEvent {
  return 'changedTouches' in event;
}

/** `touchstart y=830 BUTTON`: where the finger landed and what it hit, to see taps below a stale viewport. */
function describeTouch(label: string, event: Event): string {
  if (!isTouchEvent(event)) return label;
  const point = event.changedTouches.item(0);
  if (!point) return label;
  return `${label} y=${String(Math.round(point.clientY))} ${tagOf(event.target)}`;
}

function buildBindings(trace: ViewportTrace): Binding[] {
  const viewport = window.visualViewport;
  const event =
    (label: string): EventListener =>
    () => {
      trace.event(label);
    };
  const touch =
    (label: string): EventListener =>
    (e) => {
      trace.touch(describeTouch(label, e));
    };
  const focus =
    (label: string): EventListener =>
    (e) => {
      trace.event(`${label} ${tagOf(e.target)}`);
    };
  const passive = { capture: true, passive: true };
  return [
    { target: viewport, type: 'resize', handler: event('vv.resize') },
    { target: viewport, type: 'scroll', handler: event('vv.scroll') },
    { target: window, type: 'resize', handler: event('window.resize') },
    { target: window, type: 'scroll', handler: event('window.scroll') },
    { target: window, type: 'orientationchange', handler: event('orientationchange') },
    { target: window, type: 'pageshow', handler: event('pageshow') },
    { target: document, type: 'visibilitychange', handler: event('visibilitychange') },
    { target: document, type: 'focusin', handler: focus('focusin') },
    { target: document, type: 'focusout', handler: focus('focusout') },
    { target: document, type: 'touchstart', handler: touch('touchstart'), options: passive },
    { target: document, type: 'touchend', handler: touch('touchend'), options: passive },
    { target: document, type: 'touchcancel', handler: touch('touchcancel'), options: passive },
  ];
}

/**
 * Feeds the Debug log (Comms > Log > Debug) with the visual viewport, layout viewport, shell
 * boxes and bottom gap around every event that can move them, so one keyboard cycle on a real
 * iPhone yields a trace to paste. Read-only: it changes no layout, scroll or focus.
 */
export function useViewportDiagnostics(): void {
  useEffect(() => {
    const trace = createViewportTrace(window, document);
    activeTrace = trace;
    const bindings = buildBindings(trace);
    bindings.forEach(({ target, type, handler, options }) => {
      target?.addEventListener(type, handler, options);
    });
    return (): void => {
      bindings.forEach(({ target, type, handler, options }) => {
        target?.removeEventListener(type, handler, options);
      });
      trace.stop();
      if (activeTrace === trace) activeTrace = null;
    };
  }, []);
}
