import { expect, type Page } from '@playwright/test';

/**
 * App-shell geometry contract (BT-11): the phone shell is a three-region column —
 * top chrome, a constrained (designated-scroll) content region, bottom chrome —
 * inside a viewport-filling, document-non-scrolling shell. `documentGeometry`
 * (BT-2) proves the document neither overflows nor scrolls; this helper proves the
 * regions stack flush, the main region is the only shell-owned scroller and is
 * shrinkable (`min-h-0`/`min-w-0` so flex children never force the shell past the
 * viewport), and the chrome respects the safe-area insets (`--sat` on top,
 * `--sab` on bottom). Regions are identified by the markers the shell itself
 * renders: `[data-app-chrome="top|bottom"]` and `[data-ux-scroll-region]`.
 */

export interface RegionBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
}

export interface MainRegionStyle {
  readonly marked: boolean;
  readonly overflowY: string;
  readonly minHeight: string;
  readonly minWidth: string;
  readonly overscrollY: string;
}

export interface ShellGeometry {
  readonly innerWidth: number;
  readonly innerHeight: number;
  readonly shell: RegionBox | null;
  readonly topChrome: RegionBox | null;
  readonly stage: RegionBox | null;
  readonly main: RegionBox | null;
  readonly bottomSpacer: RegionBox | null;
  readonly bottomChrome: RegionBox | null;
  readonly mainStyle: MainRegionStyle | null;
  readonly topChromePaddingTopPx: number | null;
  readonly bottomChromePaddingBottomPx: number | null;
}

export interface ShellContractOptions {
  /** Expected `--sat` in px (only when a test overrides it); top padding must clear it. */
  readonly satPx?: number;
  /** Expected `--sab` in px (only when a test overrides it); spacer/drawer heights derive from it. */
  readonly sabPx?: number;
  /** The drawer sheet is open (fullscreen over the stage) rather than the collapsed tab bar. */
  readonly drawerOpen?: boolean;
}

/** Same 1px subpixel allowance the other geometry audits use. */
const TOLERANCE = 1;
/** Collapsed bottom chrome height without the safe-area inset: `h-[calc(3.5rem+var(--sab))]`. */
const COLLAPSED_BAR_PX = 56;

const roundPx = (n: number): number => Math.round(n);
const offBy = (a: number, b: number): boolean => Math.abs(a - b) > TOLERANCE;

function flushViolation(
  violations: string[],
  what: string,
  a: number,
  b: number,
  aLabel: string,
  bLabel: string
): void {
  if (!offBy(a, b)) return;
  const gap = roundPx(b - a);
  violations.push(
    `${what}: ${aLabel} ${roundPx(a)} vs ${bLabel} ${roundPx(b)} — ` +
      (gap > 0 ? `${gap}px gap` : `${-gap}px overlap`)
  );
}

interface PresentRegions {
  readonly shell: RegionBox;
  readonly topChrome: RegionBox;
  readonly stage: RegionBox;
  readonly main: RegionBox;
}

/** Shell/stage/main seams: every adjacent pair flush, nothing past the shell. */
function stackingViolations(g: ShellGeometry, r: PresentRegions): string[] {
  const violations: string[] = [];
  flushViolation(
    violations,
    'app shell height',
    r.shell.height,
    g.innerHeight,
    'shell',
    'viewport'
  );
  if (Math.abs(r.shell.top) > TOLERANCE) {
    violations.push(`app shell top is ${roundPx(r.shell.top)}px, expected flush with viewport top`);
  }
  if (r.shell.left < -TOLERANCE || r.shell.right > g.innerWidth + TOLERANCE) {
    violations.push(
      `app shell width ${roundPx(r.shell.left)}→${roundPx(r.shell.right)} exceeds viewport width ${roundPx(g.innerWidth)}`
    );
  }
  flushViolation(
    violations,
    'top chrome',
    r.topChrome.top,
    r.shell.top,
    'top chrome top',
    'shell top'
  );
  flushViolation(
    violations,
    'top chrome / stage seam',
    r.stage.top,
    r.topChrome.bottom,
    'stage top',
    'top chrome bottom'
  );
  flushViolation(
    violations,
    'stage bottom',
    r.stage.bottom,
    r.shell.bottom,
    'stage bottom',
    'shell bottom'
  );
  flushViolation(violations, 'main region', r.main.top, r.stage.top, 'main top', 'stage top');
  flushViolation(violations, 'main region', r.main.left, r.stage.left, 'main left', 'stage left');
  flushViolation(
    violations,
    'main region width',
    r.main.right,
    r.stage.right,
    'main right',
    'stage right'
  );
  if (r.main.bottom > r.stage.bottom + TOLERANCE) {
    violations.push(
      `main region bottom ${roundPx(r.main.bottom)} extends past stage bottom ${roundPx(r.stage.bottom)}`
    );
  }
  return violations;
}

/** The main region is the designated, shrinkable, overscroll-contained scroller. */
function mainStyleViolations(style: MainRegionStyle | null): string[] {
  if (style === null) return ['main region style not measured (region missing)'];
  const violations: string[] = [];
  if (!style.marked) {
    violations.push('main region is not marked data-ux-scroll-region (designated scroller)');
  }
  if (style.overflowY !== 'auto' && style.overflowY !== 'scroll') {
    violations.push(`main region does not scroll vertically (overflowY=${style.overflowY})`);
  }
  if (style.minHeight !== '0px') {
    violations.push(
      `main region cannot shrink vertically (minHeight=${style.minHeight}, expected 0px)`
    );
  }
  if (style.minWidth !== '0px') {
    violations.push(
      `main region cannot shrink horizontally (minWidth=${style.minWidth}, expected 0px)`
    );
  }
  if (style.overscrollY !== 'contain') {
    violations.push(`main region does not contain overscroll (overscrollY=${style.overscrollY})`);
  }
  return violations;
}

/** Bottom reservation + drawer sheet: flush with the shell bottom, `--sab`-derived heights. */
function bottomChromeViolations(
  g: ShellGeometry,
  r: PresentRegions,
  options: ShellContractOptions
): string[] {
  const violations: string[] = [];
  if (g.bottomSpacer !== null) {
    flushViolation(
      violations,
      'bottom reservation',
      g.bottomSpacer.bottom,
      r.stage.bottom,
      'spacer bottom',
      'stage bottom'
    );
    if (r.main.bottom > g.bottomSpacer.top + TOLERANCE) {
      violations.push(
        `main region overlaps the reserved bottom chrome: main bottom ${roundPx(r.main.bottom)} past spacer top ${roundPx(g.bottomSpacer.top)}`
      );
    }
    if (options.sabPx !== undefined) {
      flushViolation(
        violations,
        'bottom reservation height',
        g.bottomSpacer.height,
        COLLAPSED_BAR_PX + options.sabPx,
        'spacer height',
        `3.5rem + --sab (${options.sabPx}px)`
      );
    }
  }
  if (g.bottomChrome === null) {
    violations.push('bottom chrome not found (no element with data-app-chrome="bottom")');
    return violations;
  }
  flushViolation(
    violations,
    'bottom chrome',
    g.bottomChrome.bottom,
    r.shell.bottom,
    'bottom chrome bottom',
    'shell bottom'
  );
  if (options.drawerOpen === true) {
    flushViolation(
      violations,
      'open bottom chrome',
      g.bottomChrome.top,
      r.stage.top,
      'drawer top',
      'stage top (fullscreen)'
    );
  } else if (g.bottomSpacer !== null) {
    flushViolation(
      violations,
      'collapsed bottom chrome',
      g.bottomChrome.height,
      g.bottomSpacer.height,
      'drawer height',
      'reserved spacer height'
    );
  }
  if (options.sabPx !== undefined && g.bottomChromePaddingBottomPx !== null) {
    flushViolation(
      violations,
      'bottom chrome safe-area padding',
      g.bottomChromePaddingBottomPx,
      options.sabPx,
      'padding-bottom',
      '--sab'
    );
  }
  return violations;
}

function topPaddingViolations(g: ShellGeometry, options: ShellContractOptions): string[] {
  if (
    options.satPx === undefined ||
    g.topChromePaddingTopPx === null ||
    g.topChromePaddingTopPx >= options.satPx - TOLERANCE
  ) {
    return [];
  }
  return [
    `top chrome padding-top ${roundPx(g.topChromePaddingTopPx)}px does not clear --sat (${options.satPx}px)`,
  ];
}

/** Pure: a measured shell in, human-readable contract violations out. */
export function shellGeometryViolations(
  g: ShellGeometry,
  options: ShellContractOptions = {}
): string[] {
  const regions: readonly (readonly [string, RegionBox | null])[] = [
    ['app shell', g.shell],
    ['top chrome', g.topChrome],
    ['stage', g.stage],
    ['main region', g.main],
  ];
  const missing = regions
    .filter(([, box]) => box === null)
    .map(([name]) => `${name} not found (shell marker missing)`);
  if (g.shell === null || g.topChrome === null || g.stage === null || g.main === null) {
    return missing;
  }
  const present: PresentRegions = {
    shell: g.shell,
    topChrome: g.topChrome,
    stage: g.stage,
    main: g.main,
  };
  return [
    ...stackingViolations(g, present),
    ...mainStyleViolations(g.mainStyle),
    ...bottomChromeViolations(g, present, options),
    ...topPaddingViolations(g, options),
  ];
}

/** Runs inside the page. Self-contained: `page.evaluate` serializes only this function. */
function measureInPage(): ShellGeometry {
  const boxOf = (selector: string): RegionBox | null => {
    const el = document.querySelector(selector);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      left: r.left,
      top: r.top,
      right: r.right,
      bottom: r.bottom,
      width: r.width,
      height: r.height,
    };
  };
  const mainEl = document.querySelector('[data-testid="screen-main"]');
  const mainStyle: MainRegionStyle | null = mainEl
    ? {
        marked: mainEl.hasAttribute('data-ux-scroll-region'),
        overflowY: getComputedStyle(mainEl).overflowY,
        minHeight: getComputedStyle(mainEl).minHeight,
        minWidth: getComputedStyle(mainEl).minWidth,
        overscrollY: getComputedStyle(mainEl).overscrollBehaviorY,
      }
    : null;
  const paddingTopOf = (selector: string): number | null => {
    const el = document.querySelector(selector);
    return el ? parseFloat(getComputedStyle(el).paddingTop) : null;
  };
  const paddingBottomOf = (selector: string): number | null => {
    const el = document.querySelector(selector);
    return el ? parseFloat(getComputedStyle(el).paddingBottom) : null;
  };
  return {
    innerWidth,
    innerHeight,
    shell: boxOf('[data-testid="app-shell"]'),
    topChrome: boxOf('[data-app-chrome="top"]'),
    stage: boxOf('[data-testid="screen-stage"]'),
    main: boxOf('[data-testid="screen-main"]'),
    bottomSpacer: boxOf('[data-testid="drawer-dock-spacer"]'),
    bottomChrome: boxOf('[data-app-chrome="bottom"]'),
    mainStyle,
    topChromePaddingTopPx: paddingTopOf('[data-app-chrome="top"]'),
    bottomChromePaddingBottomPx: paddingBottomOf('[data-app-chrome="bottom"]'),
  };
}

export async function measureShellGeometry(page: Page): Promise<ShellGeometry> {
  return page.evaluate(measureInPage);
}

/** Asserts the three-region shell contract; the failure lists every broken seam. */
export async function expectShellContract(
  page: Page,
  where: string,
  options: ShellContractOptions = {}
): Promise<ShellGeometry> {
  const g = await measureShellGeometry(page);
  const sum = (name: string, box: RegionBox | null): string =>
    `${name} ${box ? `${roundPx(box.width)}x${roundPx(box.height)} @${roundPx(box.top)}` : 'missing'}`;
  const diagnostics =
    `inner ${roundPx(g.innerWidth)}x${roundPx(g.innerHeight)}; ` +
    [
      sum('shell', g.shell),
      sum('top', g.topChrome),
      sum('stage', g.stage),
      sum('main', g.main),
      sum('bottom', g.bottomChrome),
    ].join('; ');
  expect(
    shellGeometryViolations(g, options),
    `${where}: app-shell contract — ${diagnostics}`
  ).toEqual([]);
  return g;
}
