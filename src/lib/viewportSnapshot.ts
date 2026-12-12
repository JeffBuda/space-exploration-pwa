/** Zero-size fixed elements that read what CSS units and fixed boxes resolve to right now. */
export interface ViewportProbes {
  readonly dvh: HTMLElement;
  readonly svh: HTMLElement;
  readonly lvh: HTMLElement;
  /** A `position: fixed; bottom: 0` box: its bottom is the layout viewport's bottom edge. */
  readonly fixedBottom: HTMLElement;
  /** Padded by `env(safe-area-inset-top/bottom)`. */
  readonly safeArea: HTMLElement;
}

const PROBE_ATTR = 'data-viewport-probe';

function makeProbe(doc: Document, key: keyof ViewportProbes): HTMLElement {
  const element = doc.createElement('div');
  element.setAttribute(PROBE_ATTR, key);
  element.setAttribute('aria-hidden', 'true');
  doc.body.append(element);
  return element;
}

/** Appends the probes to `doc.body`; they are invisible, inert and take no layout space. */
export function mountViewportProbes(doc: Document): { probes: ViewportProbes; remove: () => void } {
  const probes: ViewportProbes = {
    dvh: makeProbe(doc, 'dvh'),
    svh: makeProbe(doc, 'svh'),
    lvh: makeProbe(doc, 'lvh'),
    fixedBottom: makeProbe(doc, 'fixedBottom'),
    safeArea: makeProbe(doc, 'safeArea'),
  };
  const mounted: readonly HTMLElement[] = [
    probes.dvh,
    probes.svh,
    probes.lvh,
    probes.fixedBottom,
    probes.safeArea,
  ];
  return {
    probes,
    remove: (): void => {
      mounted.forEach((element) => {
        element.remove();
      });
    },
  };
}

interface Box {
  readonly top: number;
  readonly bottom: number;
}

function boxOf(element: Element | null): Box | null {
  if (!element) return null;
  const { top, bottom } = element.getBoundingClientRect();
  return { top, bottom };
}

function describeFocus(element: Element | null): string {
  if (!element) return 'none';
  const type = element instanceof HTMLInputElement ? `:${element.type}` : '';
  return `${element.tagName}${type}`;
}

/** Plain numbers (two decimals at most) keep a log line short enough to paste. */
function num(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '-';
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
}

function span(box: Box | null): string {
  return box ? `${num(box.top)}..${num(box.bottom)}` : '-';
}

function readVisual(viewport: VisualViewport | null): string {
  if (!viewport) return 'vv -';
  const size = `${num(viewport.width)}x${num(viewport.height)}`;
  const pan = `t=${num(viewport.offsetTop)} l=${num(viewport.offsetLeft)}`;
  const page = `pt=${num(viewport.pageTop)} pl=${num(viewport.pageLeft)}`;
  return `vv ${size} ${pan} ${page} s=${num(viewport.scale)}`;
}

function readUnits(probes: ViewportProbes | null): string {
  if (!probes) return 'units -';
  const high = (element: HTMLElement): string => num(element.getBoundingClientRect().height);
  const fixed = num(probes.fixedBottom.getBoundingClientRect().bottom);
  return `dvh=${high(probes.dvh)} svh=${high(probes.svh)} lvh=${high(probes.lvh)} fixedBottom=${fixed}`;
}

function readSafeArea(probes: ViewportProbes | null): string {
  if (!probes) return 'safe -';
  const style = getComputedStyle(probes.safeArea);
  return `safe t=${num(parseFloat(style.paddingTop))} b=${num(parseFloat(style.paddingBottom))}`;
}

interface BottomGaps {
  readonly visual: number | null;
  readonly inner: number;
  readonly screen: number;
}

/**
 * Empty space below the app shell, three ways (positive = a dead band): against the bottom of
 * the visual viewport, against `innerHeight`, and against the physical screen (assuming the
 * visual viewport fills it).
 */
function measureBottomGaps(win: Window, mainBottom: number): BottomGaps {
  const viewport = win.visualViewport;
  const pan = viewport?.offsetTop ?? 0;
  return {
    visual: viewport ? pan + viewport.height - mainBottom : null,
    inner: win.innerHeight - mainBottom,
    screen: win.screen.height - (mainBottom - pan),
  };
}

function formatGaps(gaps: BottomGaps | null): string {
  if (!gaps) return 'gap -';
  return `gap visual=${num(gaps.visual)} inner=${num(gaps.inner)} screen=${num(gaps.screen)}`;
}

/**
 * Whether the shell leaves more than a pixel of dead space below it. The visual viewport and
 * `innerHeight` both shrink with the bug, so only the screen measure sees it; it is trusted
 * in a standalone app, where the shell is meant to fill the screen.
 */
export function hasBottomGap(win: Window, doc: Document): boolean {
  const mainBottom = doc.querySelector('main')?.getBoundingClientRect().bottom;
  if (mainBottom === undefined) return false;
  const gaps = measureBottomGaps(win, mainBottom);
  const screenGap = isStandalone(win) ? Math.abs(gaps.screen) : 0;
  return [Math.abs(gaps.visual ?? 0), Math.abs(gaps.inner), screenGap].some((gap) => gap > 1);
}

function readScroll(win: Window, doc: Document): string {
  const scrolling = doc.scrollingElement?.scrollTop;
  return `scroll y=${num(win.scrollY)} x=${num(win.scrollX)} se=${num(scrolling)} body=${num(doc.body.scrollTop)}`;
}

function readLayout(win: Window, doc: Document): string {
  const root = doc.documentElement;
  const client = `${num(root.clientWidth)}x${num(root.clientHeight)}`;
  return `inner ${num(win.innerWidth)}x${num(win.innerHeight)} outerH=${num(win.outerHeight)} client ${client}`;
}

function readBoxes(doc: Document): { text: string; mainBottom: number | null } {
  const main = boxOf(doc.querySelector('main'));
  const boxes = [
    `html ${span(boxOf(doc.documentElement))}`,
    `body ${span(boxOf(doc.body))}`,
    `root ${span(boxOf(doc.getElementById('root')))}`,
    `main ${span(main)}`,
  ];
  return { text: boxes.join(' '), mainBottom: main?.bottom ?? null };
}

function readDevice(win: Window): string {
  const { width, height, availHeight } = win.screen;
  return `screen ${num(width)}x${num(height)} avail=${num(availHeight)} dpr=${num(win.devicePixelRatio)}`;
}

/**
 * One line holding everything the iOS bottom-gap investigation compares: layout and visual
 * viewport, scroll offsets, the shell's real boxes, CSS-unit probes, safe areas, focus and the
 * three bottom-gap measures. Reading it forces layout; call it from events, not per frame.
 */
export function formatViewportSnapshot(
  win: Window,
  doc: Document,
  probes: ViewportProbes | null
): string {
  const boxes = readBoxes(doc);
  const keyboard = doc.documentElement.hasAttribute('data-keyboard-open');
  return [
    readVisual(win.visualViewport),
    readLayout(win, doc),
    readScroll(win, doc),
    boxes.text,
    readDevice(win),
    readUnits(probes),
    readSafeArea(probes),
    `focus=${describeFocus(doc.activeElement)} kb=${keyboard ? '1' : '0'}`,
    formatGaps(boxes.mainBottom === null ? null : measureBottomGaps(win, boxes.mainBottom)),
  ].join(' | ');
}

function describeStandalone(win: Window): string {
  return 'standalone' in win.navigator ? String(win.navigator.standalone) : 'n/a';
}

function displayModeStandalone(win: Window): boolean | null {
  if (typeof win.matchMedia !== 'function') return null;
  return win.matchMedia('(display-mode: standalone)').matches;
}

function describeDisplayMode(win: Window): string {
  return String(displayModeStandalone(win) ?? 'n/a');
}

/** Running as an installed app (home-screen launch), not as a browser tab. */
function isStandalone(win: Window): boolean {
  return describeStandalone(win) === 'true' || displayModeStandalone(win) === true;
}

function describeOrientation(win: Window): string {
  return typeof win.screen.orientation === 'object' ? win.screen.orientation.type : '-';
}

/** The once-per-launch line: what device and display mode produced the rest of the trace. */
export function formatSessionHeader(win: Window, doc: Document): string {
  const meta = doc.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? '-';
  return [
    `ua=${win.navigator.userAgent}`,
    `standalone=${describeStandalone(win)} displayModeStandalone=${describeDisplayMode(win)}`,
    `orientation=${describeOrientation(win)}`,
    `viewportMeta="${meta}"`,
  ].join(' ');
}
