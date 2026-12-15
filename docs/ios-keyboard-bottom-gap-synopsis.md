# iOS keyboard bottom-gap bug — complete synopsis & handoff

> **Purpose.** This document is a self-contained handoff for research agents asked to
> diagnose why this single-page PWA does not draw all the way to the bottom edge of an
> iPhone in portrait mode once the soft keyboard has appeared and disappeared. It records
> the symptom, the visual evidence, **every fix approach already tried (with the actual
> source code of each attempt)**, why each subsequent PR said the previous one failed, the
> exact current state on `main`, and the open questions worth investigating on a real
> device. It is a bug synopsis only — it changes no runtime code.

## TL;DR for the researching agent

- **Device/context:** iPhone, portrait, this PWA installed/fullscreen
  (`display: standalone`, `black-translucent` status bar). The app shell is one
  full-viewport column (`Screen`): HUD at top, screen content in the middle, a bottom
  drawer whose tab bar is pinned to the shell's bottom edge.
- **Works before typing:** on first load the shell fills the screen perfectly, edge to
  edge.
- **Breaks after the keyboard cycle:** tap the StarBot (Co-Pilot) chat input → iOS
  keyboard slides up → type → dismiss the keyboard (Done ✓, swipe-down, or blur) → the
  whole app is left **floating above the bottom of the phone**, with a dead band of empty
  space below the drawer tab bar — roughly the height of the drawer bar in the first
  report, "bigger than before" after the second fix. A touch/drag interaction (e.g.
  dragging the drawer) forces a relayout and the app snaps back to the bottom edge,
  which is why it looks like a stale-size problem.
- **Four fix attempts have shipped** (#75, #210, #222, #224 — see §4). **Every one passed
  the full automated suite** (unit tests with fake `visualViewport`s plus Playwright
  geometry contracts on Chromium/WebKit), and **every one still failed on the real
  iPhone**. Playwright cannot drive a real soft keyboard; there has never been a
  real-device pass recorded for any attempt. PR #224's own body says: "No real-device
  verification … on-device confirmation of the drag-down behaviour is still worthwhile."
- **Current `main` (§5) is attempt #4 (#224):** the shell is sized/translated from the
  _live_ visual-viewport rect (`--app-height` + `--app-offset-top`). The user reports the
  bottom gap still occurs after a keyboard cycle. **Your job: find out what iOS actually
  reports during/after dismissal, and why none of the four models of that reporting
  changes the on-device result.**

> **Status (2026-12-15).** §3, §4.4 and §5 describe `main` as of attempt #4 (#224) and are
> **history**: `useAppViewportHeight`, `viewportHeight.ts`, `--app-height` and the scroll-reset
> hook no longer exist. What is live is §9: attempt #5 (plain shell + Debug log), #6 (nudge when
> the keyboard closes short) and #7 (large-viewport shell + level-triggered recovery). Read §9
> first; a description of "the current state" taken from §3–§5 is stale.

## 1. Symptom in detail

### Reproduction (as reported)

1. Install/open the PWA on an iPhone in portrait. The app fills the screen exactly.
2. Open the **Comms / StarBot** drawer tab and tap the message input at the bottom.
3. The iOS soft keyboard appears (with iOS's own ↑/↓/✓ accessory bar above it).
4. Type a command; dismiss the keyboard (✓ Done, swipe-down dismiss, or sending/blurring).
5. **Observed:** the app no longer reaches the physical bottom edge. Below the drawer tab
   bar there is a blank dead band (page/background shows through). In the report that
   triggered PR #224, the band was _larger than before_ and the app could be **dragged
   back down** to the screen bottom by touch — i.e. the layout viewport the shell is
   anchored to is taller than the visible slice, or the visible slice is panned inside a
   taller layout page.
6. Interacting (dragging the drawer, forcing relayout) makes the app snap back to the
   bottom edge — the size is eventually corrected by _something_, just not promptly or
   reliably by our code.
7. PR #210 also noted the gap can appear **sometimes on cold launch** with no keyboard
   involved.

### Expected

After the keyboard dismisses — by whichever route (✓, swipe-down with focus kept, blur,
send) — the shell's bottom edge (drawer tab bar) sits on the physical bottom edge of the
screen, immediately, with no user interaction needed. While the keyboard is up, the
input bar sits directly above the keyboard/accessory bar.

### What is _not_ broken

- First load / no-keyboard use renders perfectly.
- Desktop (≥1280px docked deck) and Android/desktop Chromium are unaffected.
- No game-state, save, or engine behaviour is involved — every attempt was
  presentation-only (`src/lib/viewportHeight.ts`, `src/hooks/useAppViewportHeight.ts`,
  `src/hooks/useViewportResetOnKeyboardDismiss.ts`, `src/components/layout/Screen.tsx`,
  `src/index.css`, `ChatTab.tsx`). `git diff -- src/engine/` is empty for all four PRs.

## 2. Visual evidence (PR screenshots)

Screenshots in this repo are Playwright captures (390×844 mobile / 1280×800 desktop) —
there are **no on-device photos** in any PR, which is itself part of the problem (§6).
These show the layout each PR _intended_; the dead band itself was reported by the user
on-device in words ("dead space below the app", "app can be dragged back down").

### PR #210 — after attempt #2 (live `dvh` replacement)

![Mobile (390x844): StarBot chat after keyboard dismiss, drawer tab bar on the bottom edge](https://github.com/user-attachments/assets/6ba690a7-e361-4a4a-aa0a-6791ba8f90e6)

![Desktop (1280x800): docked deck fills the viewport height](https://github.com/user-attachments/assets/98a58f7a-7891-47cb-a81e-7a667d5f4529)

### PR #222 — attempt #3 (remembered full height + hide chrome while typing)

![Mobile: Comms normal layout (no quick-command chips)](https://github.com/user-attachments/assets/761dcab5-7572-42a3-859c-83c173bbed1f)

![Mobile: Comms with keyboard up — HUD, header, pills and tab bar hidden](https://github.com/user-attachments/assets/c3f3168c-663f-4352-a9a6-487af8249ea5)

![Desktop: Comms in the docked console](https://github.com/user-attachments/assets/f4c3032e-51ca-4162-baf4-99a0b903c8cd)

### PR #224 — attempt #4, current `main` (live visual-viewport rect + pan)

![Mobile (390x844), keyboard up: HUD/chrome hidden, no Send/Copy buttons](https://github.com/user-attachments/assets/a0c5705c-c2b0-437e-80ff-345979ff97b2)

![Mobile (390x844), keyboard down: StarBot tab with Send/Copy](https://github.com/user-attachments/assets/5d076e6c-0854-4361-8b95-a6cfdbe2479a)

![Desktop (1280x800): docked StarBot console with Send/Copy](https://github.com/user-attachments/assets/839c6a11-d66e-454e-a105-07b1f89b9ff7)

A second set of #224 screenshots was attached as a PR comment (same three views):
[a0c5705c-class mobile set](https://github.com/user-attachments/assets/0a56ab8c-d7d6-4a5b-9379-c72a49e0a3e6),
[5d076e6c-class mobile set](https://github.com/user-attachments/assets/5685d475-faff-4a6a-a62f-0874d073c17b),
[desktop set](https://github.com/user-attachments/assets/77bd362e-444b-44b1-a279-3d14e22846f8).

PR #75 (attempt #1) attached no GitHub images; its screenshots were local files
(`screenshots/t3/pwa-manifest-service-worker/copilot-chat-input-16px.png` etc.), not
uploaded, and are not part of the repo history.

**What the screenshots cannot show:** the dead band. All were captured in desktop
Chromium/WebKit emulation where `100dvh`, `innerHeight` and `visualViewport.height`
agree. The bug exists only in the gap between what iOS _reports_ and what iOS _displays_
during and after keyboard animation — none of which Playwright can reproduce.

## 3. Layout anatomy (what the shell is)

Current shell root (`src/components/layout/Screen.tsx`, `main` after #224):

```tsx
<main
  className={cn(
    // Height + pan follow the live visual viewport (see useAppViewportHeight). The pan is
    // a `top` offset on the relative shell, not a transform: a transform gets its own
    // compositing and sub-pixel rounding, which pushes edge controls a fraction of a
    // pixel outside the viewport in WebKit.
    'relative top-[var(--app-offset-top,0px)] mx-auto flex h-[var(--app-height,100dvh)] w-full max-w-[430px] flex-col overflow-hidden bg-background lg:max-w-2xl xl:max-w-none',
    className
  )}
>
```

Global CSS (`src/index.css`, added by attempt #3, still current):

```css
html,
body,
#root {
  height: 100%;
}

body {
  @apply bg-background text-foreground;
  overflow: hidden;
  overscroll-behavior: none;
}
```

Viewport meta (`index.html`, unchanged by every attempt):

```html
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
```

The chat input whose focus raises the keyboard (`ChatTab.tsx` `ChatInputBar`) is a
16px (`text-base`) text field with `onBlur={scheduleViewportReset}`; the only other
editable field on screen is inert under the drawer scrim. The tracker hook
`useAppViewportHeight` is mounted once in `App.tsx`.

## 4. Every attempt, in order

| #   | PR   | Commit(s)                                | Merge             | Idea in one line                                                                                                                                      |
| --- | ---- | ---------------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | —    | baseline before #75                      | —                 | Shell = `h-dvh`; chat input 14px. Works until keyboard used.                                                                                          |
| 1   | #75  | `c71f99e`                                | 2026-12-07        | 16px input (kill auto-zoom) + scroll-reset on blur/resize (`scrollTo(0,0)` + zero ancestors).                                                         |
| 2   | #210 | `8d1496b`                                | 2026-12-11 06:30Z | Stop trusting `dvh`: JS `--app-height` = live `visualViewport.height` on resize.                                                                      |
| 3   | #222 | `f4e2f72`                                | 2026-12-11 13:09Z | Remember the **max** full height; size shell to it when keyboard down; hide chrome while typing; lock root CSS.                                       |
| 4   | #224 | `55df312` → squash `806b38a`             | 2026-12-11 18:55Z | Mirror the **live rect** (height **+ pan `offsetTop` → `top`**) so shell always covers the displayed slice. **Current.**                              |
| 3.5 | #223 | `6e62f9b` (merged after #224, `177131f`) | 2026-12-11 20:22Z | Suggestion strip above the input — not a bottom-gap fix, but it changes layout above the input _while the keyboard is up_; included for completeness. |

### 4.0 Baseline (pre-#75): what "rendered just fine" means

```tsx
// Screen.tsx (before #75)
'relative mx-auto flex h-dvh w-full max-w-[430px] flex-col overflow-hidden …'

// ChatTab.tsx ChatInputBar (before #75) — inherits text-sm (14px) from the base Input
<SearchField … inputClassName="min-h-[44px]" … />
```

Two latent defects lived here: (a) a <16px input makes iOS Safari auto-zoom on focus and
stay zoomed/scrolled after dismissal; (b) the shell height was whatever `100dvh`
resolved to, with no JS correction.

### 4.1 Attempt #1 — PR #75 (`c71f99e`, "fix iOS keyboard zoom-stick", 2026-12-06)

**Hypothesis:** the visible stuck-zoom/scroll after dismissal is iOS scrolling the page
to reveal a zoomed input and never scrolling back. Fix the zoom trigger (16px text) and
reset scroll offsets on blur/keyboard-close.

**Source added** (`src/lib/viewportReset.ts` — still on `main` today, verbatim):

```ts
export interface ScrollableNode {
  scrollTop: number;
  scrollLeft: number;
  readonly parentElement: ScrollableNode | null;
}

export interface ScrollableWindow {
  scrollTo: (x: number, y: number) => void;
}

export function resetDisplacedScroll(anchor: ScrollableNode | null, win: ScrollableWindow): void {
  win.scrollTo(0, 0);
  for (let node = anchor?.parentElement ?? null; node; node = node.parentElement) {
    if (node.scrollTop !== 0) node.scrollTop = 0;
    if (node.scrollLeft !== 0) node.scrollLeft = 0;
  }
}
```

**Hook added** (`src/hooks/useViewportResetOnKeyboardDismiss.ts`, original form):

```ts
export function useViewportResetOnKeyboardDismiss(
  anchorRef: RefObject<HTMLElement | null>
): () => void {
  const frameRef = useRef<number | null>(null);

  const scheduleReset = useCallback((): void => {
    if (frameRef.current !== null) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      resetDisplacedScroll(anchorRef.current, window);
    });
  }, [anchorRef]);

  useEffect((): (() => void) | void => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const handleResize = (): void => {
      if (viewport.height >= window.innerHeight - 1) scheduleReset();
    };
    viewport.addEventListener('resize', handleResize);
    return (): void => {
      viewport.removeEventListener('resize', handleResize);
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    };
  }, [scheduleReset]);

  return scheduleReset;
}
```

Plus: chat input `text-sm` → `text-base` (16px, keeps `min-h-[44px]`), chat tab root
`overflow-hidden` with scrolling isolated in the feed, `SearchField` gained an `onBlur`
passthrough wired to `scheduleViewportReset`. Viewport meta deliberately left without
`user-scalable=no`/`maximum-scale` (asserted by test — a hard constraint, see §7).

**Outcome:** fixed the _zoom_-stick symptom it aimed at. It did **not** address shell
height at all — `h-dvh` remained. The bottom-band reports that produced #210 followed.

### 4.2 Attempt #2 — PR #210 (`8d1496b`, "size app shell from live visual viewport, not stale 100dvh", 2026-12-11)

**Hypothesis:** on iOS (standalone PWA especially) `100dvh` can stay stuck at the
keyboard-open height after dismissal; the shell (incl. bottom-pinned drawer bar) floats
above the bottom edge until an interaction forces relayout. A second edge: the keyboard
-dismiss reset only listened for _resize_ back to full height, missing a visual viewport
that settles _displaced_ (`offsetTop > 0`) after resizing.

**Source added** (`src/lib/viewportHeight.ts`, complete):

```ts
export interface ViewportHeights {
  innerHeight: number;
  visualHeight: number | null;
  visualScale: number;
}

export function resolveAppHeightPx({
  innerHeight,
  visualHeight,
  visualScale,
}: ViewportHeights): number {
  if (visualHeight !== null && visualHeight > 0 && visualScale <= 1) {
    return Math.round(visualHeight);
  }
  return innerHeight;
}
```

**Hook added** (`src/hooks/useAppViewportHeight.ts`, complete — note: listens to
`resize` only, no `scroll`, no focus, no memory):

```ts
export const APP_HEIGHT_VAR = '--app-height';

export function useAppViewportHeight(): void {
  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    const apply = (): void => {
      const heightPx = resolveAppHeightPx({
        innerHeight: window.innerHeight,
        visualHeight: viewport?.height ?? null,
        visualScale: viewport?.scale ?? 1,
      });
      if (heightPx > 0) {
        root.style.setProperty(APP_HEIGHT_VAR, `${heightPx}px`);
      }
    };
    apply();
    window.addEventListener('resize', apply);
    window.addEventListener('orientationchange', apply);
    viewport?.addEventListener('resize', apply);
    return (): void => {
      window.removeEventListener('resize', apply);
      window.removeEventListener('orientationchange', apply);
      viewport?.removeEventListener('resize', apply);
      root.style.removeProperty(APP_HEIGHT_VAR);
    };
  }, []);
}
```

And in `Screen.tsx`: `h-dvh` → `h-[var(--app-height,100dvh)]`. The reset hook gained a
`visualViewport` **scroll** listener: if keyboard closed (`height >= innerHeight - 1`)
and (`offsetTop > 0` or `scrollY > 0`) → `scheduleReset()`.

Explicitly **not done** (from the PR body): locking `html/body` with
`position: fixed` / `overflow: hidden` — rejected as risking dialog scroll containment
and iOS focus scrolling.

**Outcome:** merged with full verify + e2e green. Then PR #222's report and PR #224's
body ("the two iOS keyboard regressions reported after #210/#222: (1) the dead band
below the app after the StarBot keyboard closes is **bigger than before** and the app
can be dragged back down to the screen bottom") record that on-device it still failed —
arguably worse. The model "iOS eventually reports the restored height on a resize event
and we just need to follow it" was wrong somewhere: either the restored height never
arrives as such an event, or it arrives but the _displayed slice_ is not the layout
viewport (pan), which this attempt never touched.

### 4.3 Attempt #3 — PR #222 (`f4e2f72`, "maximise chat while the iOS keyboard is up", 2026-12-11)

**Hypotheses:** (a) iOS can leave `innerHeight`/visual height stuck short with **no
further event** — so remember the tallest height ever seen and size to _that_ when the
keyboard is down; (b) re-apply on visual-viewport **scroll** (iOS pans back without
resizing) and 350ms after focus leaves a field (settle re-check); (c) also reclaim
screen space while typing by hiding HUD/drawer chrome, and lock the root so the page
itself can never scroll.

**Source changed** (`src/lib/viewportHeight.ts` — additions/replacements):

```ts
export const KEYBOARD_GAP_PX = 120;

export interface ViewportHeights {
  innerHeight: number;
  visualHeight: number | null;
  visualScale: number;
  /** Tallest layout height seen since the last orientation change (0 = none yet). */
  fullHeight?: number;
  /** A text field is focused; only then can a short visual viewport mean the soft keyboard. */
  editableFocused?: boolean;
}

export function resolveFullHeight({
  innerHeight,
  visualHeight,
  visualOffsetTop = 0,
  currentFullHeight = 0,
}: {
  innerHeight: number;
  visualHeight: number | null;
  visualOffsetTop?: number;
  currentFullHeight?: number;
}): number {
  const seen = Math.max(innerHeight, (visualHeight ?? 0) + visualOffsetTop);
  return Math.max(currentFullHeight, seen);
}

export function resolveKeyboardOpen({
  visualHeight,
  fullHeight = 0,
  editableFocused = false,
}: {
  visualHeight: number | null;
  fullHeight?: number;
  editableFocused?: boolean;
}): boolean {
  if (!editableFocused || visualHeight === null || visualHeight <= 0) return false;
  return fullHeight - visualHeight > KEYBOARD_GAP_PX;
}

export function resolveAppHeightPx({
  innerHeight,
  visualHeight,
  visualScale,
  fullHeight,
  editableFocused,
}: ViewportHeights): number {
  if (visualScale > 1) return innerHeight;
  const full = fullHeight ?? Math.max(innerHeight, visualHeight ?? 0);
  const keyboardOpen = resolveKeyboardOpen({ visualHeight, fullHeight: full, editableFocused });
  if (keyboardOpen && visualHeight !== null) return Math.round(visualHeight);
  if (fullHeight !== undefined) return Math.max(innerHeight, full, visualHeight ?? 0);
  if (visualHeight !== null && visualHeight > 0) return Math.round(visualHeight);
  return innerHeight;
}
```

**Hook changed** (`useAppViewportHeight.ts` — the tracker that survives, in evolved
form, to today): keeps `let fullHeight = 0` and `let keyboardOpenNow = false`; on every
`visualViewport resize/scroll`, `window resize`, `focusin`, and a 350ms settle timer
after `focusout` (`KEYBOARD_SETTLE_MS = 350`) it recomputes `fullHeight` via
`resolveFullHeight` (**max, never shrinks** except: reset to 0 on `orientationchange`,
and on a plain `window resize` while `!keyboardOpenNow`), detects keyboard-open
(focused text field **and** `fullHeight - visualHeight > 120`), writes `--app-height`
(visual height if keyboard open, else the remembered full height), and mirrors the flag
as `data-keyboard-open` on `<html>` for a new `useKeyboardOpen()` hook (MutationObserver)
that unmounts the HUD slot, drawer header/tab bar/spacer and StarBot/Log pills while
typing on phones.

**CSS added** (`src/index.css` — the root lock, still current):

```css
html,
body,
#root {
  height: 100%;
}

body {
  @apply bg-background text-foreground;
  overflow: hidden;
  overscroll-behavior: none;
}
```

**Tried and reverted inside this PR:** `interactive-widget=resizes-content` in the
viewport meta — WebKit logged "unrecognized viewport key" console errors (failing the
e2e quiet-console contracts) and iOS ignores it anyway. Also in this PR: quick-command
chips removed entirely, `autocapitalize="none" autocorrect="off" enterKeyHint="send"` on
the input. The PR body already flagged the residual risk: "the remembered full height
could in theory exceed the visible area if …" and "needs a quick on-device confirmation
(type → chrome gone; ✓/swipe dismiss → app back to the bottom edge)" — confirmation never
came back clean.

**Outcome:** failed on device. PR #224's post-mortem, verbatim in substance: _"the
previous fix sized the shell from a remembered full height — the max of `innerHeight`
and `visualHeight + offsetTop`, never shrinking. During the keyboard open/close
animation iOS reports those values out of sync, so the remembered height can exceed the
real viewport; and any top-anchored shell, whatever its height, leaves blank below it
when iOS leaves the visual viewport panned after dismissal."_

### 4.4 Attempt #4 — PR #224 (`55df312`, squash `806b38a`, current attempt, 2026-12-11)

**Hypothesis:** stop deriving heights from remembered maxima entirely. Mirror the
**live visual-viewport rect** — height _and_ pan — and translate the shell by the pan so
it covers exactly the displayed slice in every state, stuck pan included. The remembered
height survives only as a keyboard-_detection_ baseline, learned solely while no field
is focused so keyboard-shrunk measurements can't corrupt it. (Also fixed a second
regression in the same PR: iOS spends the first tap on a button while its keyboard is up
on focus handling and never delivers the click, so blue Send looked dead — Send/Copy are
now hidden while the keyboard is up and Enter submits explicitly via `keydown`.)

**Source — `src/lib/viewportHeight.ts` (complete, current `main`):**

```ts
/** Live viewport measurements the app-shell sizing reads (plain values work in tests). */
export interface VisualViewportSize {
  innerHeight: number;
  visualHeight: number | null;
  /** Pan of the visual viewport within the layout viewport (`visualViewport.offsetTop`). */
  visualOffsetTop?: number;
  visualScale: number;
}

/** The slice of the layout page currently displayed, in CSS pixels. */
export interface VisualViewportRect {
  heightPx: number;
  offsetTopPx: number;
}

export const KEYBOARD_GAP_PX = 120;

export function resolveVisualViewportRect({
  innerHeight,
  visualHeight,
  visualOffsetTop = 0,
  visualScale,
}: VisualViewportSize): VisualViewportRect {
  if (visualScale > 1 || visualHeight === null || visualHeight <= 0) {
    return { heightPx: innerHeight, offsetTopPx: 0 };
  }
  return {
    heightPx: Math.round(visualHeight),
    offsetTopPx: Math.round(Math.max(0, visualOffsetTop)),
  };
}

export function nextBaselineHeight({
  innerHeight,
  visualHeight,
  currentBaselineHeight = 0,
  editableFocused = false,
}: {
  innerHeight: number;
  visualHeight: number | null;
  currentBaselineHeight?: number;
  editableFocused?: boolean;
}): number {
  // A focused first measurement (autofocus mount) still learns: with no baseline
  // at all, detection could never switch on.
  if (editableFocused && currentBaselineHeight > 0) return currentBaselineHeight;
  return Math.max(currentBaselineHeight, innerHeight, visualHeight ?? 0);
}

export function resolveKeyboardOpen({
  visualHeight,
  baselineHeight = 0,
  editableFocused = false,
}: {
  visualHeight: number | null;
  baselineHeight?: number;
  editableFocused?: boolean;
}): boolean {
  if (!editableFocused || visualHeight === null || visualHeight <= 0) return false;
  return baselineHeight - visualHeight > KEYBOARD_GAP_PX;
}
```

**Source — `src/hooks/useAppViewportHeight.ts` (current `main`, abridged only of the
unchanged event-listener boilerplate):**

```ts
export const APP_HEIGHT_VAR = '--app-height';
export const APP_OFFSET_TOP_VAR = '--app-offset-top';
export const KEYBOARD_OPEN_DATA_ATTR = 'data-keyboard-open';
const KEYBOARD_SETTLE_MS = 350;

const EDITABLE_INPUT_TYPES = new Set(['', 'text', 'search', 'url', 'tel', 'email', 'password']);

function isEditableFocused(element: Element | null): boolean {
  if (!element) return false;
  if (element.tagName === 'TEXTAREA') return true;
  if (element.tagName === 'INPUT') {
    return EDITABLE_INPUT_TYPES.has((element as HTMLInputElement).type.toLowerCase());
  }
  return (element as HTMLElement).isContentEditable;
}

export function useAppViewportHeight(): void {
  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    let baselineHeight = 0;
    let settleTimer: ReturnType<typeof setTimeout> | null = null;

    const apply = (): void => {
      const visualHeight = viewport?.height ?? null;
      const editableFocused = isEditableFocused(document.activeElement);
      baselineHeight = nextBaselineHeight({
        innerHeight: window.innerHeight,
        visualHeight,
        currentBaselineHeight: baselineHeight,
        editableFocused,
      });
      const keyboardOpen = resolveKeyboardOpen({
        visualHeight,
        baselineHeight,
        editableFocused,
      });
      const rect = resolveVisualViewportRect({
        innerHeight: window.innerHeight,
        visualHeight,
        visualOffsetTop: viewport?.offsetTop ?? 0,
        visualScale: viewport?.scale ?? 1,
      });
      if (rect.heightPx > 0) {
        root.style.setProperty(APP_HEIGHT_VAR, `${rect.heightPx}px`);
      }
      root.style.setProperty(APP_OFFSET_TOP_VAR, `${rect.offsetTopPx}px`);
      if (keyboardOpen) {
        root.setAttribute(KEYBOARD_OPEN_DATA_ATTR, 'true');
      } else {
        root.removeAttribute(KEYBOARD_OPEN_DATA_ATTR);
      }
    };

    // A plain window resize while nothing is focused is a real viewport change …
    const handleWindowResize = (): void => {
      if (!isEditableFocused(document.activeElement)) baselineHeight = 0;
      apply();
    };

    const handleOrientationChange = (): void => {
      baselineHeight = 0;
      apply();
      requestAnimationFrame(apply);
    };

    // Timer only, deliberately …
    const scheduleSettle = (): void => {
      if (settleTimer !== null) clearTimeout(settleTimer);
      settleTimer = setTimeout(apply, KEYBOARD_SETTLE_MS);
    };

    apply();
    window.addEventListener('resize', handleWindowResize);
    window.addEventListener('orientationchange', handleOrientationChange);
    document.addEventListener('focusin', apply);
    document.addEventListener('focusout', scheduleSettle);
    viewport?.addEventListener('resize', apply);
    viewport?.addEventListener('scroll', apply);
    return (): void => {
      /* …remove all of the above; remove both CSS vars + the data attr… */
    };
  }, []);
}
```

And in `Screen.tsx` the merged (squash) form uses `top-[var(--app-offset-top,0px)]` on
the `position: relative` shell — note the branch version used
`[transform:translateY(var(--app-offset-top,0px))]`, changed at squash time because
"a transform gets its own compositing and sub-pixel rounding, which pushes edge controls
a fraction of a pixel outside the viewport in WebKit." In `ChatTab.tsx`, Send/Copy
render only when `!useKeyboardOpen()`, and Enter is handled explicitly:

```tsx
const submitDraft = (): void => {
  if (draft.trim() === '') return;
  onSend(draft);
  setDraft('');
};
const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  submitDraft();
};
```

**Outcome:** merged 2026-12-11 with `npm run verify` 9/9 and e2e 390 passed — all in
emulated browsers. The PR itself states on-device confirmation was still outstanding.
**The user reports the bottom gap still happens after a keyboard cycle on the real
iPhone** — which is why this synopsis exists. No PR since #224 has attempted a bottom-gap
fix. (PR #223, merged hours later, added a suggestion strip above the input and swallowed
`mousedown` on chips to keep focus/keyboard up; PR #225 is unrelated StarBot commands.
Neither touches shell sizing — but #223 is now part of the layout-while-typing picture a
researcher must include.)

## 5. Current state on `main` (what a fix would build on)

- `806b38a` (#224) is the last bottom-gap change; `177131f` (#223) and `f092440` (#225)
  landed after it on `main` without touching viewport sizing.
- Live code: `src/lib/viewportHeight.ts` (§4.4, verbatim), `src/hooks/
useAppViewportHeight.ts` (§4.4), `src/hooks/useKeyboardOpen.ts` (MutationObserver mirror
  of `data-keyboard-open`), `src/hooks/useViewportResetOnKeyboardDismiss.ts` (attempt #1
  hook + #210's `scroll` listener: resets `scrollTo(0,0)` + ancestor scrolls when the
  keyboard is closed and `offsetTop > 0 || scrollY > 0`), `src/lib/viewportReset.ts`
  (§4.1), `Screen.tsx` shell (`top-[var(--app-offset-top,0px)] h-[var(--app-height,100dvh)]`),
  root lock CSS (§3).
- Tests that all pass while the device fails: `src/lib/viewportHeight.test.ts`,
  `src/hooks/useAppViewportHeight.test.tsx`, `src/hooks/useViewportResetOnKeyboardDismiss.test.tsx`
  (fake `visualViewport` EventTargets), `tests/e2e/chat-keyboard.spec.ts` (390×844
  Chromium+WebKit: shell bottom == visual height ±2px after focus/type/blur, `--app-height`
  tracking, `--app-offset-top` tracking, Send/Copy hidden with the keyboard flag).

## 6. Why automation cannot see this bug

Every attempt's PR body repeats the same caveat: **Playwright has no soft keyboard.**
Chromium/WebKit emulation keeps `100dvh`, `innerHeight`, `visualViewport.height` and the
displayed slice mutually consistent at all times, so any of the four sizing models
passes. The bug lives in iOS-specific reporting during/after keyboard animation in a
standalone PWA — values that are mutually _inconsistent_ mid-animation (per #224's
post-mortem of #222) and possibly a final settled state nobody has yet logged from a
device. **No attempt has ever been verified on a physical iPhone keyboard cycle.**
That, more than any single wrong formula, is the through-line.

## 7. Constraints any new fix must respect

- **No scale lock:** never add `user-scalable=no` / `maximum-scale` — asserted by unit
  and e2e tests (pinch/map zoom must stay available; accessibility).
- **`interactive-widget=resizes-content` is a dead end on iOS** — WebKit logs an
  unrecognized-viewport-key console error and iOS standalone ignores it (tried & reverted
  in #222).
- **The iOS ↑/↓/✓ accessory bar cannot be removed or populated by web content** (Safari
  or PWA). It is not the bug; don't chase it.
- `position: fixed` body-locking was deliberately rejected in #210 (dialog scroll
  containment / iOS focus-scroll risk) — if revived, that risk must be addressed head-on.
- Presentation-only changes: no engine/game-state involvement; keep it that way.
- A fix claim requires an **on-device** keyboard-cycle check (type → dismiss by ✓ and by
  swipe → drawer tab bar on the bottom edge, no drag needed), not just green CI.

## 8. Open questions & hypotheses for the research agent

Nothing below is established; each is a live candidate compatible with some subset of
the evidence (dead band ≈ drawer-bar height after #210; **bigger** band + draggable
after #222; still present after #224's live-rect mirroring):

1. **What does iOS actually report after dismissal?** Log, timestamped through a full
   cycle on a real device: `visualViewport.height/width/offsetTop/offsetLeft/scale`,
   `window.innerHeight/innerWidth`, `document.documentElement.clientHeight`,
   `--app-height`/`--app-offset-top`, `main.getBoundingClientRect()`, `window.scrollY`,
   `devicePixelRatio`, `document.activeElement`. Which event sequence fires (resize?
   scroll? none?) for each dismissal route (✓ blur, swipe-down _keeping focus_, send)?
2. **Does any event fire at settle at all?** If iOS leaves `visualViewport.height` stuck
   short and fires nothing after the last mid-animation event, attempts #2/#4 (pure
   event-followers) and even #3's 350ms settle (timer starts at `focusout`, which a
   swipe-dismiss with focus kept never produces) all freeze at wrong values.
3. **Is the layout viewport itself stuck short?** With `html,body,#root {height:100%}`
   (attempt #3 onward), does the layout height follow the stuck visual height, so that
   even a correctly-panned shell is inside a short layout page — and the "drag down"
   behaviour is the user scrolling that layout page?
4. **Pan accounting:** when `offsetTop > 0` persists after dismissal, #224 translates the
   shell by it — but is `offsetTop` reported in the same coordinate space/scale during
   and after animation? Does the squash's `top:` (vs branch `transform:`) change
   anything for a `position: relative` shell inside a `height:100%` root (overflow
   clipping at the root's bounds)?
5. **Does `resetDisplacedScroll`'s `scrollTo(0,0)` fight iOS?** Attempt #1's hook still
   runs on blur/resize/scroll-settle. Could zeroing ancestor scrolls + `scrollTo` compete
   with iOS's own pan restoration, leaving the visual viewport panned while our vars say
   otherwise — or vice versa?
6. **Mid-animation corruption:** #222's remembered max was poisoned by out-of-sync
   `innerHeight`/`visualHeight+offsetTop` readings during animation. #224's baseline is
   freeze-while-focused, but its _rect_ still mirrors every mid-animation reading —
   including a final reading captured mid-animation if no settle event follows (Q2).
7. **Pinch-scale guard:** `scale > 1` falls back to `{innerHeight, 0}`. If iOS reports
   `scale` marginally >1 (or stuck) after dismissal, #2/#4 silently size from a possibly
   stuck `innerHeight` at offset 0.
8. **Standalone vs Safari tab, iOS version, device/Home-indicator variance:** is the
   settled-state behaviour different in an installed PWA (`black-translucent`, no browser
   chrome) vs a Safari tab? The reports don't say — establish it.
9. **Cold-launch variant (#210):** what initial readings produce a short shell before any
   keyboard? Same root cause or a separate first-paint race with the service worker /
   install gate?

### Suggested first step

Before writing attempt #5, capture the §8-Q1 trace on a real iPhone (a temporary
diagnostics overlay logging the values above on every `visualViewport` resize/scroll,
window resize, focusin/focusout, and a 1Hz sampler, exported via the chat "Copy log"
affordance). Four attempts failed by reasoning about unobserved iOS behaviour; the
missing artifact is the observation itself.

## 9. Attempt #5: revert to plain `h-dvh` + the in-app Debug log

Four sizing models passed every automated test and failed on the device, and the one build
that let the player drag the app back to the bottom edge was the one before #210. So this
attempt stops guessing and does two things.

**Reverted to the pre-#210 sizing.** The shell is `h-dvh` again. Gone: `--app-height` /
`--app-offset-top` (live rect + pan), the `html/body/#root` height and `overflow: hidden` lock
(#222), and #210's `visualViewport` scroll listener in the blur-reset hook. Kept, because they
are independent of sizing: the 16px input (#75), the `data-keyboard-open` flag
(`useKeyboardTracker`, was `useAppViewportHeight`) that hides the HUD, drawer chrome and
Send/Copy while typing, and Enter-to-send. New: the suggestion strip is hidden while the
keyboard is up (hints for when there is no keyboard to type on).

**Added the observation.** `useViewportDiagnostics` (mounted in `App`) writes to the Debug log,
which is a pill (**Debug**) on Comms > Log, never mixed into _All types_. It is read-only: it
changes no layout, scroll or focus. Hidden, zero-size `position: fixed` probes
(`[data-viewport-probe]`) read what `100dvh`/`100svh`/`100lvh` and a `bottom: 0` fixed box
resolve to, and the safe-area insets.

### Capturing a trace on the phone

1. Comms > Log > Debug, tap **Clear**.
2. Open StarBot, tap the input, type, dismiss the keyboard (do each route in turn: Done ✓,
   swipe-down without blurring, Send).
3. If the app floats above the bottom edge, drag it into place, then tap **Mark now** in
   Comms > Log > Debug (the trace also samples every touch while a gap shows).
4. Tap the **Copy Logs** icon in the filter row and paste it into the investigation. Also note the device and iOS version
   (the `session` line has the user agent and display mode).

### Reading it

Lines are `time [label] snapshot`. Labels: `session` (once), `start`, `focusin`/`focusout`
`<TAG>`, `vv.resize`, `vv.scroll`, `window.resize`, `window.scroll`, `orientationchange`,
`pageshow`, `visibilitychange`, `touchstart`/`touchend`/`touchcancel` (only while hot or while
a gap shows), `+frame` and `+100ms`…`+1500ms` (samples after the last event of a burst, so
they show the settled state), `tick` (once a second for 10 s after any event, so a value
that stays wrong is logged rather than silent), `mark`, `cleared`, and `keyboard` (the tracker's
flag and baseline changing: does the pre-keyboard baseline survive the dismissal?).

| Field      | Meaning                                                                                                   |
| ---------- | --------------------------------------------------------------------------------------------------------- |
| `vv`       | `visualViewport` size, `t`/`l` = offsetTop/Left, `pt`/`pl` = pageTop/Left, `s` = scale                    |
| `inner`    | `innerWidth`×`innerHeight`; `outerH`; `client` = `documentElement` client size                            |
| `scroll`   | `scrollY`/`scrollX`, `scrollingElement.scrollTop` (`se`), `body.scrollTop`                                |
| boxes      | `top..bottom` of `html`, `body`, `#root`, `main` (`-` = absent)                                           |
| `screen`   | `screen` size, `availHeight`, `devicePixelRatio`                                                          |
| units      | probed `dvh`/`svh`/`lvh` heights and the bottom of a fixed `bottom: 0` box                                |
| `safe`     | `env(safe-area-inset-top/bottom)`                                                                         |
| `focus kb` | focused element (`INPUT:text`) and the `data-keyboard-open` flag (1/0)                                    |
| `gap`      | dead band below `main` (positive = band): vs visual-viewport bottom, vs `innerHeight`, vs `screen.height` |

Compare a bad `tick` after dismissal with the `mark` taken after the drag: if only `vv`
changes, the layout was right and WebKit's visual position was stale; if `inner`/`dvh`
change, the layout viewport itself was stuck short (§8 Q2–Q3).

### First device traces (iPhone 15, iOS 27, installed PWA, 2026-12-12)

Two runs, one dismissed with Enter and one by tapping a DIV, give the same result:

| State                | `vv.height` | `innerHeight` | `dvh` | fixed `bottom:0` | `lvh` | `screen` gap |
| -------------------- | ----------- | ------------- | ----- | ---------------- | ----- | ------------ |
| Before the keyboard  | 852         | 852           | 852   | 852              | 852   | 0            |
| Keyboard open        | 483         | 483           | 793   | 483              | 852   | -            |
| After dismissal      | **793**     | **793**       | 793   | **793**          | 852   | **59**       |
| After a downward pan | 852         | 852           | 852   | 852              | 852   | 0            |

- The 59 px is `safe-area-inset-top` (and `svh`): WebKit restores the visible area as "screen
  minus status bar". The shell (`h-dvh`) fills that smaller viewport faithfully, so this is
  not a CSS sizing error, and `vv`, `innerHeight`, `dvh` and the fixed-bottom probe all report
  the same wrong number. Only `lvh` and `screen.height` keep the right one.
- It stays that way through taps and focus changes (16 s, five taps). The first touch **pan**
  restores it within about 130 ms: `vv.height` animates 793 to 852 while the overscroll is
  still only -22 px, and it stays 852 after the bounce-back. So the stuck value is stale
  native state that a scroll-view interaction refreshes, not something the page can compute
  its way around.
- No `window.resize` ever fires (only `visualViewport.resize`), and on this iOS `innerHeight`
  follows the keyboard, so comparing it with `vv.height` says nothing about the keyboard.
- The #75 blur reset (`scrollTo(0, 0)`) ran while the keyboard was still up and did not heal
  it. It also fired when the keyboard _opened_ (`vv.height >= innerHeight - 1`, because
  `innerHeight` shrinks too), so iOS scrolled the page back to reveal the input and the reset
  undid it a frame later. That hook (`useViewportResetOnKeyboardDismiss`, `viewportReset.ts`)
  was removed from this PR. If a stray scroll offset shows up after dismissal, `scroll y=` in
  the trace will say so and a dismissal-only reset can come back.

The Debug view now has three one-tap **experiments** to try while the gap shows, each logging
snapshots before and after: _Nudge scroll_ (makes the root taller than the viewport, scrolls
20 px, scrolls back: the scripted pan), _Re-apply viewport meta_ (drops `viewport-fit=cover`
for two frames, then restores it) and _lvh shell + red strip_ (sizes `main` to `100lvh` and
paints a red band at the bottom of the largest viewport, to see whether WebKit paints in the
missing 59 px). A fix reads `screen=0` in the `gap` field of the lines that follow.

### Release checklist for any viewport-touching PR

Playwright cannot drive a soft keyboard, so a green run is necessary but not evidence.

- [ ] Physical iPhone, installed PWA. Record device model, iOS version and the Debug log.
- [ ] First launch fills the screen edge to edge.
- [ ] StarBot input: dismiss with Done ✓; with keyboard swipe-down (no blur); with Send.
- [ ] No dead band under the drawer and no drag needed after each route.
- [ ] Repeat after rotating the device.

### Attempt #6: automatic nudge when the keyboard closes short (2026-12-14)

The gap came back after keyboard use, so the manual _Nudge scroll_ experiment is now
automatic, once per dismissal: `useViewportGapRecovery` (mounted beside the keyboard
tracker in `App`) learns the pre-keyboard baseline height while nothing is focused,
and 600 ms after the keyboard closes — once iOS's resize animation has settled — it
checks the live visual viewport against that baseline (`viewportGapRecovery`). Still
short means the stale state, and the hook runs the experiment's scripted pan (root at
`100lvh`, scroll 20 px, back two frames later), logging a `gap-recovery` line plus the
usual experiment snapshots. No gap, no scroll: desktops, Android and Safari-toolbar
viewports all read back at their own baseline. Unlike attempts #2–#4 nothing is sized
from the stale viewport; unlike #1 the scroll happens after dismissal, with room to
scroll. Emulation cannot reproduce the stuck state, so the regression net is the
pixel-perfect iPhone 15 full-height spec (`tests/e2e/iphone15-full-height.spec.ts`,
393×852 on hub/welcome/market/transit/orbiting/mining/end-game/install/minigame and
the open StarBot drawer) plus unit tests for the decision and the hook; the device
checklist above still applies — a healed dismissal reads `gap screen=0` in the lines
that follow the `gap-recovery` entry.

### Attempt #7: large-viewport shell and a level-triggered recovery (2026-12-15)

A review of a handoff that described the bug as `useAppViewportHeight` + `--app-height` (attempt
#3's code, deleted in #229) checked its four hypotheses against the §9 traces and the code:

| Hypothesis                                         | Verdict                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vaul caches a keyboard-shrunk `innerHeight`        | Refuted. There is no Vaul in the repo; the drawer is `absolute bottom-0` inside `<main>`, so only the shell's height places it. `html`, `body`, `#root`, `main` and a fixed `bottom: 0` probe all read the same stale 793, so the cause sits below the DOM.                                                                                                                                               |
| Anchor the shell to `100svh` or `fixed; inset: 0`  | Refuted as stated. `svh` is 793 even in the good state (it would make the gap permanent) and a fixed `bottom: 0` box reads 793 when stuck. The one unit that stays 852 in every trace state is `100lvh`.                                                                                                                                                                                                  |
| `fullHeight` baseline captured wrong at cold start | The remembered-height code is gone, but the point survives: the handoff's own trace starts at `vv=793`, `gap screen=59` while only a BUTTON, a SELECT and a DIV take focus. A stuck state needs no text keyboard (a native `select` picker is an input view too, and a launch can begin stuck). #278's recovery needed the keyboard flag and a baseline learned while healthy, so it could not see these. |
| Toggling `pb-0` / 34 px padding leaves the band    | Refuted. The 34 px padding is inside the shell (drawer 703..793). The band is the 59 px outside it, the status-bar height.                                                                                                                                                                                                                                                                                |

**Shell sized from `100lvh` in the installed app.** `index.css` defines `--shell-height`
(`100dvh`, and `100lvh` under `@media (display-mode: standalone) and (max-width: 1279.98px)`);
`html`, `body`, `#root` and `Screen`'s `<main>` read it. No JS and no stale input: in the good
state `lvh` equals `dvh`, so nothing moves; when WebKit leaves `dvh`/`innerHeight` at 793 the
shell is still 852 tall. A browser tab and the desktop deck keep `100dvh` (Safari's toolbars make
`lvh` taller than what is visible there). This is the first time the shell is sized from the unit
the traces show staying right; attempts #2–#4 sized it from the stale viewport.

**Recovery measured against `100lvh`.** `shouldRecoverBottomGap` no longer needs the keyboard
flag or a learned baseline: an installed, visible page whose visual viewport is more than 1 px
short of `100lvh`, with no input view focused (text field, `select`, date or number input), no
pinch zoom and no keyboard flag, is stuck. `useViewportGapRecovery` checks after the viewport
events settle (`visualViewport` resize, window resize, orientation, `pageshow`, visibility, focus
leaving, the keyboard flag clearing, and once at mount), so a launch that starts stuck is caught.
It runs the _Nudge scroll_ at most twice per stuck episode and then logs `healed: viewport 852 of
852 after N nudge(s)` or `still stuck`, so a trace says whether a programmatic scroll reaches the
native refresh at all (a finger pan does; that is the only thing proven).

**Touch coordinates in the trace.** `touchstart`/`touchend` lines now carry `y=<clientY>` and the
tag hit, to show whether taps below the stale viewport (y above 793) reach the page.

### Reading the next device trace

1. Stuck at launch? The `start` line has `vv 393x793`/`gap` values before any keyboard use.
2. With `vv` stuck at 793, `main 0..852` and `gap screen=0` plus a tab bar on the bottom edge
   mean the large-viewport shell paints into the band. A blank band with `screen=0` means WebKit
   clips painting to the stale rect; say so and send the log.
3. Tap the tab bar's lower half (below y=793) while stuck: a `touchstart y=8xx BUTTON` line and a
   tab change mean the band is hit-testable.
4. `gap-recovery` lines: `nudging scroll 1/2`, then `healed` or `still stuck`.

Known limits: `position: fixed` content (`ModalSheet`, the update banner) still anchors to the
stale layout viewport, 59 px above the bottom, until a heal or a pan. Emulation cannot reproduce
the stuck state, so the regression net is `tests/e2e/iphone15-full-height.spec.ts` (the chain
follows `--shell-height`; a tab keeps `100dvh`), `src/test/shellHeightCss.test.ts` (the
installed-app rule exists) and unit tests; the device checklist above still applies.

## 10. References

- PR #75 — PWA manifest/SW + zoom-stick fix (attempt #1): https://github.com/JeffBuda/space-exploration-pwa/pull/75
- PR #210 — live `visualViewport` height, `--app-height` (attempt #2): https://github.com/JeffBuda/space-exploration-pwa/pull/210
- PR #222 — remembered full height + keyboard chrome hiding (attempt #3): https://github.com/JeffBuda/space-exploration-pwa/pull/222
- PR #224 — live visual-viewport rect + pan; Send/Copy fix (attempt #4, current): https://github.com/JeffBuda/space-exploration-pwa/pull/224
- PR #223 — suggestion strip (adjacent, merged after #224): https://github.com/JeffBuda/space-exploration-pwa/pull/223
- Key commits: `c71f99e` (#75), `8d1496b` (#210), `f4e2f72` (#222), `55df312`/`806b38a` (#224)
- Key files for attempts #1–#4 (deleted since #229): `src/lib/viewportHeight.ts`,
  `src/lib/viewportReset.ts`, `src/hooks/useAppViewportHeight.ts`,
  `src/hooks/useViewportResetOnKeyboardDismiss.ts`.
- Key files today: `src/index.css` (`--shell-height`), `src/components/layout/Screen.tsx`,
  `src/hooks/useKeyboardTracker.ts`, `src/hooks/useKeyboardOpen.ts`,
  `src/hooks/useViewportGapRecovery.ts`, `src/lib/viewportGapRecovery.ts`,
  `src/lib/keyboardDetection.ts`, `src/lib/viewportExperiments.ts`,
  `src/hooks/useViewportDiagnostics.ts`, `src/lib/viewportTrace.ts`,
  `src/lib/viewportSnapshot.ts`, `tests/e2e/iphone15-full-height.spec.ts`,
  `tests/e2e/chat-keyboard.spec.ts`
