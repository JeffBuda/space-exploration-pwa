/** `<html>` attribute that `index.css` reads to apply one experiment's styles. */
export const EXPERIMENT_ATTR = 'data-viewport-experiment';

/** How far the nudge scrolls the page before returning it. */
export const NUDGE_SCROLL_PX = 20;

export interface ExperimentEnv {
  readonly win: Window;
  readonly doc: Document;
  /** Logs a viewport snapshot now and queues the settle samples that follow it. */
  readonly log: (label: string) => void;
}

/** A one-tap attempt to make iOS refresh its stale viewport while the bottom gap shows. */
export interface ViewportExperiment {
  readonly id: string;
  readonly label: string;
  readonly run: (env: ExperimentEnv) => void;
  /** Present on toggles: whether the experiment is applied now. */
  readonly isOn?: (doc: Document) => boolean;
}

function afterFrames(win: Window, frames: number, then: () => void): void {
  if (frames <= 0) {
    then();
    return;
  }
  win.requestAnimationFrame(() => {
    afterFrames(win, frames - 1, then);
  });
}

function restoreAttribute(root: HTMLElement, previous: string | null): void {
  if (previous === null) root.removeAttribute(EXPERIMENT_ATTR);
  else root.setAttribute(EXPERIMENT_ATTR, previous);
}

/**
 * A real finger pan refreshes the stale viewport; this is the scripted version. The root is
 * made taller than the visual viewport so there is room to scroll, scrolled, then returned.
 */
function nudgeScroll({ win, doc, log }: ExperimentEnv): void {
  const root = doc.documentElement;
  const previous = root.getAttribute(EXPERIMENT_ATTR);
  log('exp nudge: before');
  root.setAttribute(EXPERIMENT_ATTR, 'tall');
  win.scrollTo(0, NUDGE_SCROLL_PX);
  log('exp nudge: scrolled');
  afterFrames(win, 2, () => {
    win.scrollTo(0, 0);
    restoreAttribute(root, previous);
    log('exp nudge: returned');
  });
}

/** `content` without its `viewport-fit=cover` directive (and the comma/space before it). */
function withoutViewportFit(content: string): string {
  const marker = 'viewport-fit=cover';
  const at = content.indexOf(marker);
  if (at === -1) return content;
  let start = at;
  while (start > 0 && /\s/.test(content.charAt(start - 1))) start--;
  if (start > 0 && content.charAt(start - 1) === ',') start--;
  return content.slice(0, start) + content.slice(at + marker.length);
}

/** Drops `viewport-fit=cover` for two frames, then restores it, to make WebKit re-read the meta. */
function reapplyViewportMeta({ win, doc, log }: ExperimentEnv): void {
  const meta = doc.querySelector('meta[name="viewport"]');
  if (!meta) {
    log('exp meta: no viewport meta');
    return;
  }
  const original = meta.getAttribute('content') ?? '';
  log('exp meta: before');
  meta.setAttribute('content', withoutViewportFit(original));
  log('exp meta: viewport-fit removed');
  afterFrames(win, 2, () => {
    meta.setAttribute('content', original);
    log('exp meta: restored');
  });
}

const STRIP = 'lvh-strip';

function isStripOn(doc: Document): boolean {
  return doc.documentElement.getAttribute(EXPERIMENT_ATTR) === STRIP;
}

/** Sizes the shell to the largest viewport and paints a red band at its bottom edge. */
function toggleLvhStrip({ doc, log }: ExperimentEnv): void {
  const root = doc.documentElement;
  if (isStripOn(doc)) root.removeAttribute(EXPERIMENT_ATTR);
  else root.setAttribute(EXPERIMENT_ATTR, STRIP);
  log(`exp lvh-strip: ${isStripOn(doc) ? 'on' : 'off'}`);
}

export const VIEWPORT_EXPERIMENTS: readonly ViewportExperiment[] = [
  { id: 'nudge-scroll', label: 'Nudge scroll', run: nudgeScroll },
  { id: 'reapply-meta', label: 'Re-apply viewport meta', run: reapplyViewportMeta },
  { id: STRIP, label: 'lvh shell + red strip', run: toggleLvhStrip, isOn: isStripOn },
];
