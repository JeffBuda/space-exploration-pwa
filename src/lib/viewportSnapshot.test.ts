// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  formatSessionHeader,
  formatViewportSnapshot,
  hasBottomGap,
  isStandalone,
  measureLargeViewportHeight,
  mountViewportProbes,
} from './viewportSnapshot';

interface FakeVisualViewport {
  width: number;
  height: number;
  offsetTop: number;
  offsetLeft: number;
  pageTop: number;
  pageLeft: number;
  scale: number;
}

function setVisualViewport(partial: Partial<FakeVisualViewport> | null): void {
  const value =
    partial === null
      ? null
      : {
          width: 390,
          height: 844,
          offsetTop: 0,
          offsetLeft: 0,
          pageTop: 0,
          pageLeft: 0,
          scale: 1,
          ...partial,
        };
  Object.defineProperty(window, 'visualViewport', { value, configurable: true });
}

/** `main` (and the page boxes) end at `mainBottom`; probes report the given unit heights. */
function stubBoxes(mainBottom: number, units = { dvh: 844, svh: 760, lvh: 844, fixedBottom: 844 }) {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: Element
  ): DOMRect {
    const probe = this.getAttribute('data-viewport-probe');
    const bottom =
      probe === 'fixedBottom' ? units.fixedBottom : this.tagName === 'MAIN' ? mainBottom : 844;
    const height = probe === 'dvh' || probe === 'svh' || probe === 'lvh' ? units[probe] : bottom;
    return { top: 0, bottom, height } as DOMRect;
  });
}

beforeEach(() => {
  Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: 844, configurable: true });
  Object.defineProperty(window, 'screen', {
    value: { width: 390, height: 844, availHeight: 844 },
    configurable: true,
  });
  setVisualViewport({});
  document.body.innerHTML = '<div id="root"><main></main></div>';
});

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.removeAttribute('data-keyboard-open');
  document.body.innerHTML = '';
});

describe('mountViewportProbes', () => {
  it('adds five inert probes and removes them again', () => {
    const { probes, remove } = mountViewportProbes(document);
    expect(Object.keys(probes).sort()).toEqual(['dvh', 'fixedBottom', 'lvh', 'safeArea', 'svh']);
    const attached = document.querySelectorAll('[data-viewport-probe][aria-hidden="true"]');
    expect(attached).toHaveLength(5);
    remove();
    expect(document.querySelectorAll('[data-viewport-probe]')).toHaveLength(0);
  });
});

describe('formatViewportSnapshot', () => {
  it('reports the visual viewport, layout viewport, boxes, units and a zero gap', () => {
    stubBoxes(844);
    const { probes } = mountViewportProbes(document);
    const line = formatViewportSnapshot(window, document, probes);
    expect(line).toContain('vv 390x844 t=0 l=0 pt=0 pl=0 s=1');
    expect(line).toContain('inner 390x844');
    expect(line).toContain('main 0..844');
    expect(line).toContain('dvh=844 svh=760 lvh=844 fixedBottom=844');
    expect(line).toContain('screen 390x844 avail=844');
    expect(line).toContain('focus=BODY kb=0');
    expect(line).toContain('gap visual=0 inner=0 screen=0');
  });

  it('shows a dead band below the shell as positive gaps, with fractions trimmed to two places', () => {
    stubBoxes(800);
    setVisualViewport({ height: 461.6666, offsetTop: 382.3333 });
    const line = formatViewportSnapshot(window, document, null);
    expect(line).toContain('vv 390x461.67 t=382.33');
    expect(line).toContain('units -');
    expect(line).toContain('safe -');
    expect(line).toContain('gap visual=44 inner=44');
  });

  it('degrades without a visual viewport or a shell', () => {
    setVisualViewport(null);
    document.body.innerHTML = '';
    stubBoxes(0);
    const line = formatViewportSnapshot(window, document, null);
    expect(line).toContain('vv -');
    expect(line).toContain('root -');
    expect(line).toContain('main -');
    expect(line).toContain('gap -');
  });

  it('reports shell/HUD/drawer/composer boxes, app height and literal shell gaps', () => {
    stubBoxes(800);
    document.body.innerHTML =
      '<div id="root"><main data-testid="app-shell"><div data-testid="top-hud-bar"></div>' +
      '<div data-testid="bottom-drawer"></div><div data-testid="chat-composer"></div></main></div>';
    document.documentElement.style.setProperty('--app-height', '844px');
    const line = formatViewportSnapshot(window, document, null);
    expect(line).toContain('shell 0..800h=800');
    expect(line).toContain('hud 0..844h=844');
    expect(line).toContain('drawer 0..844h=844');
    expect(line).toContain('composer 0..844h=844');
    expect(line).toContain('padB shell=');
    expect(line).toContain('appH=844px');
    expect(line).toContain('fullH=');
    expect(line).toContain('shellGap vv=44 inner=44');
    expect(line).toContain('dataKb=closed');
  });

  it('reads the keyboard flag, the focused field type and the safe-area padding', () => {
    stubBoxes(844);
    document.documentElement.setAttribute('data-keyboard-open', 'true');
    const input = document.createElement('input');
    input.type = 'text';
    input.id = 'chat-input';
    document.body.append(input);
    input.focus();
    input.className = 'chat-field px-2';
    const feed = document.createElement('div');
    feed.setAttribute('data-testid', 'chat-feed');
    feed.scrollTop = 42;
    document.body.append(feed);
    const { probes } = mountViewportProbes(document);
    probes.safeArea.style.paddingTop = '59px';
    probes.safeArea.style.paddingBottom = '34px';
    probes.safeArea.style.paddingLeft = '12px';
    probes.safeArea.style.paddingRight = '7px';
    const line = formatViewportSnapshot(window, document, probes);
    expect(line).toContain('focus=INPUT:text#chat-input kb=1');
    expect(line).toContain('elClass=chat-field.px-2');
    expect(line).toContain('feed=42');
    expect(line).toContain('dataKb=open');
    expect(line).toContain('safe t=59 b=34 l=12 r=7');
  });
});

describe('hasBottomGap', () => {
  it('is false when the shell reaches both the visual and the layout bottom', () => {
    stubBoxes(844);
    expect(hasBottomGap(window, document)).toBe(false);
  });

  it('is true when the shell stops short of the layout bottom', () => {
    stubBoxes(800);
    expect(hasBottomGap(window, document)).toBe(true);
  });

  it('is true when a pan leaves the visual bottom below the shell', () => {
    stubBoxes(844);
    setVisualViewport({ height: 844, offsetTop: 40 });
    expect(hasBottomGap(window, document)).toBe(true);
  });

  it('is false with no shell on the page', () => {
    document.body.innerHTML = '';
    expect(hasBottomGap(window, document)).toBe(false);
  });

  it('ignores a sub-pixel difference', () => {
    stubBoxes(843.5);
    setVisualViewport(null);
    expect(hasBottomGap(window, document)).toBe(false);
  });

  describe('when iOS shrinks the visual viewport and innerHeight along with the shell', () => {
    function shrinkViewportTo(height: number): void {
      Object.defineProperty(window, 'innerHeight', { value: height, configurable: true });
      Object.defineProperty(window, 'screen', {
        value: { width: 390, height: 844, availHeight: 844 },
        configurable: true,
      });
      setVisualViewport({ height });
      stubBoxes(height);
    }

    it('still sees the gap against the screen in an installed app', () => {
      Object.defineProperty(window.navigator, 'standalone', { value: true, configurable: true });
      shrinkViewportTo(785);
      expect(hasBottomGap(window, document)).toBe(true);
      Reflect.deleteProperty(window.navigator, 'standalone');
    });

    it('sees it by display mode too', () => {
      Object.defineProperty(window, 'matchMedia', {
        value: () => ({ matches: true }),
        configurable: true,
      });
      shrinkViewportTo(785);
      expect(hasBottomGap(window, document)).toBe(true);
    });

    it('ignores the screen in a browser tab, where toolbars always leave a difference', () => {
      Object.defineProperty(window, 'matchMedia', { value: undefined, configurable: true });
      shrinkViewportTo(785);
      expect(hasBottomGap(window, document)).toBe(false);
    });
  });
});

describe('formatSessionHeader', () => {
  it('names the agent, display mode, orientation and viewport meta', () => {
    document.head.innerHTML =
      '<meta name="viewport" content="width=device-width, viewport-fit=cover">';
    Object.defineProperty(window, 'matchMedia', {
      value: () => ({ matches: true }),
      configurable: true,
    });
    const header = formatSessionHeader(window, document);
    expect(header).toContain(`ua=${window.navigator.userAgent}`);
    expect(header).toContain('displayModeStandalone=true');
    expect(header).toContain('viewportMeta="width=device-width, viewport-fit=cover"');
    document.head.innerHTML = '';
  });

  it('falls back when display-mode and the viewport meta are unavailable', () => {
    Object.defineProperty(window, 'matchMedia', { value: undefined, configurable: true });
    const header = formatSessionHeader(window, document);
    expect(header).toContain('displayModeStandalone=n/a');
    expect(header).toContain('viewportMeta="-"');
  });
});

describe('measureLargeViewportHeight', () => {
  it('reads 100lvh from a probe that is gone again afterwards', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element
    ) {
      const height = this.getAttribute('data-viewport-probe') === 'lvh' ? 852 : 0;
      return { height, top: 0, bottom: height, left: 0, right: 0, width: 0 } as DOMRect;
    });
    expect(measureLargeViewportHeight(document)).toBe(852);
    expect(document.querySelector('[data-viewport-probe]')).toBeNull();
  });
});

describe('isStandalone', () => {
  it('is true for the iOS flag and for the standalone display mode, false in a tab', () => {
    Object.defineProperty(window, 'matchMedia', { value: undefined, configurable: true });
    expect(isStandalone(window)).toBe(false);
    Object.defineProperty(window.navigator, 'standalone', { value: true, configurable: true });
    expect(isStandalone(window)).toBe(true);
    Reflect.deleteProperty(window.navigator, 'standalone');
    Object.defineProperty(window, 'matchMedia', {
      value: () => ({ matches: true }),
      configurable: true,
    });
    expect(isStandalone(window)).toBe(true);
  });
});
