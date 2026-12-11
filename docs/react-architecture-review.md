# React Architecture Review — Towards Near-Zero `useEffect`

Date: 2026-12-11 · Scope: `src/hooks/`, `src/app/`, `src/App.tsx`, `src/main.tsx`,
minigame UI hooks, `eslint.config.js`, `scripts/verify.mjs`, `scripts/guards/`,
`.github/workflows/ci.yml`. Method: full inventory of every effect, subscription,
timer and observer in production code (stories excluded unless noted).
Each suggestion ends with a self-contained Muse handoff prompt. Work them in
priority order; P0 items are prerequisites that make the rest enforceable.

## 0. Baseline (measured, not vibes)

Production `useEffect` call sites today: **26 in 15 files** (plus 2 in stories).
Components and `src/app/` have **zero** — already enforced by
`no-restricted-syntax` in `eslint.config.js` (hooks + `App.tsx` + minigame `use*`
UI hooks allowed). That is ahead of almost every React codebase.

| #   | File                                                    | Effects | Kind                                                                                                | Verdict                                                                          |
| --- | ------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 1   | `hooks/usePersistentGame.ts`                            | 6       | boot load, visibility/`pagehide` listeners, save-scheduling, 2 ref mirrors                          | **Extract a store — biggest win** (P1-1)                                         |
| 2   | `hooks/useCentralizedTick.ts`                           | 1       | timer + `visibilitychange` re-subscribing when cadence changes                                      | Extract a clock store (P1-2)                                                     |
| 3   | `hooks/useMinigameRunner.ts`                            | 3       | rAF loop, `finishRef` mirror, `runKey` reset (duplicated by a correct render-phase adjust above it) | Key-remount reset (P1-4); loop is legitimate                                     |
| 4   | `hooks/useStarMapViewport.ts`                           | 3       | ResizeObserver, `shipFocusRef` mirror, `nodeCount` re-arm                                           | Store + render-phase adjust (P1-5)                                               |
| 5   | `hooks/usePreparedFile.ts`                              | 2       | async prepare keyed by `inputKey`, `latest` ref mirror                                              | Prepare in the share event handler (P2-2)                                        |
| 6   | `hooks/useGripperDrag.ts`                               | 2       | `latest` ref mirror (runs every render), unmount teardown                                           | Event-owned listeners already half-done; one auditable unmount hook (P1-3, P2-4) |
| 7   | `hooks/useTapCombo.ts`                                  | 1       | unmount-only `clearTimeout`                                                                         | Store-owned timer or shared unmount hook (P2-4)                                  |
| 8   | `hooks/useViewportResetOnKeyboardDismiss.ts`            | 1       | `visualViewport` resize listener                                                                    | `useSyncExternalStore` store (P1-5)                                              |
| 9   | `hooks/useWallClockMs.ts`                               | 1       | `setInterval` → state                                                                               | Clock store via `useSyncExternalStore` (P2-1)                                    |
| 10  | `hooks/useScrollToBottom.ts`                            | 1       | scroll after `changeKey` render                                                                     | Legitimate DOM sync; try CSS first, keep last (P1-5 note)                        |
| 11  | `hooks/useOrbitViewport.ts` (`useRenderedScale`)        | 1       | ResizeObserver on an SVG node                                                                       | Callback ref with cleanup (P2-3)                                                 |
| 12  | `minigames/mining-probe-lander/ui/useLanderPainter.ts`  | 1       | canvas subscribe + first paint                                                                      | Callback ref with cleanup (P2-3)                                                 |
| 13  | `minigames/signal-jammer/ui/useScopePainter.ts`         | 1       | SVG `setAttribute` subscribe                                                                        | Callback ref with cleanup (P2-3)                                                 |
| 14  | `minigames/mining-probe-lander/ui/useLanderControls.ts` | 1       | keyboard listeners (event-owned body, effect shell)                                                 | Keep shell; drop nothing — textbook legit effect                                 |
| 15  | `minigames/password-haxr/ui/usePasswordHaxrControls.ts` | 1       | keyboard listener                                                                                   | Same — textbook legit                                                            |

Exemplars already in the tree to copy: `useMediaQuery` and `usePwaUpdate`
(`useSyncExternalStore` over a framework-free store in `src/lib`), the
injectable `FrameSource`/`browserFrameSource`, `createSaveScheduler`, lazy
minigame UI + `Suspense` (`lazyMinigameUi.tsx`), `useId` in elements.

### What "near zero" honestly means

React's own rule ("You Might Not Need an Effect"): an effect is only for
**synchronizing with an external system** — a timer, a listener, IndexedDB,
a canvas. Those subscriptions cannot be deleted, only **moved**: out of the
React tree into framework-free stores in `src/lib/` (created in `main.tsx`,
read via `useSyncExternalStore`), or into callback refs whose React 19 cleanup
function replaces the effect. Target after this plan: **0 effects in
components/`src/app` (already true), ≤3 in `src/hooks`, painters 0** — with
the remaining subscriptions living in named stores where they are testable
without React. Anyone promising literal zero is hiding effects, not removing them.

### Already-pristine enforcement worth keeping (do not churn)

- `eslint-plugin-boundaries` layer policies + `depcruise` (duplicated on purpose)
- `strictTypeChecked` + `stylisticTypeChecked`, `--max-warnings 0`, unused-disable-directives as error
- Custom rules: no-setstate-in-render, raw-HTML-in-screens ban, announcer ownership, minigame determinism/UI bans, duplicate-component-names
- Guards: suppression ratchet (`ratchet-baseline.json`), comment policy, minigame scope, doc paths
- `knip` + `knip:prod`, diff-coverage ≥85%, bundle budget, axe in Storybook + Playwright, mutation testing (advisory)
- `StrictMode`, `useId`, `lazy()`+`Suspense` for minigames, timer ban on `window.setInterval`

### Gaps found

1. Only `reactHooks.configs.recommended.rules` is enabled — the **React Compiler lint rules** in the already-installed `eslint-plugin-react-hooks@7` (`set-state-in-effect`, `purity`, `immutability`, `refs`, …) are not asserted. Two suspicious disables exist: `react-hooks/refs` in `StarMapCanvas.tsx`, `exhaustive-deps` ×2 in `useContractsShell.ts`.
2. **No effect budget**: the hooks layer itself is unlimited. Nothing stops 26 → 60.
3. Timers/listeners outside stores are only half-banned: bare `setTimeout` in a component (`LogTab.tsx` "Copied!") slips through; `window.setInterval` ban doesn't cover bare `setInterval` (`useWallClockMs`).
4. `jsx-a11y` is `recommended`, not `strict` — for a VoiceOver-first StarBot goal, `strict` rules (interactive-element/keyboard rules over the canvas/svg maps) are the ones that matter.
5. **No error boundary anywhere in `src/`** — a render crash in a screen is a white screen (the save survives in IndexedDB, but the player can't reach it).
6. Manual `useMemo`/`useCallback` discipline is load-bearing in `App.tsx` (fresh objects every tick: `stripHandlers`, `helpBar`, `view`); React Compiler would own this instead of humans.

---

## P0 — Make it enforceable first (lint + budgets, no behavior change)

### P0-1. Enable the React Compiler lint rules as errors

`eslint-plugin-react-hooks@7.1.1` is installed but only `configs.recommended.rules`
(rules-of-hooks + exhaustive-deps) is spread. The installed v7 also ships a
`recommended-latest` preset carrying the compiler rules (`react-hooks/set-state-in-effect`,
`purity`, `immutability`, `refs`, `component-hook-factories`, `incompatible-library`,
`static-components`, `error-boundaries`, `preserve-manual-memoization` — verified in
`node_modules`). Enable that compiler rule set as `error` for `src/**` production files, and fix
what it finds — starting with the two existing disable comments. This is the
automated version of "no ref mirrors, no setState-in-effect, no mutation during
render": it will flag the `latest`/`finishRef`/`shipFocusRef` mirror effects
the day they're written. Do **not** enable the Compiler transform yet (P2-5).

> **Muse handoff prompt — P0-1**
> In the Space Exploration PWA repo, enable the React Compiler lint rules from the already-installed `eslint-plugin-react-hooks` (v7) in `eslint.config.js`: apply its compiler rule set (`set-state-in-effect`, `purity`, `immutability`, `refs`, and any sibling compiler rules the installed version exports — check `node_modules/eslint-plugin-react-hooks` for the real names/preset export, don't guess) as `error` for production `src/**` files (not tests/stories). Fix every violation it surfaces by changing the code (no new `eslint-disable` comments — the repo bans them without a reason and the ratchet counts them). Known suspects: `src/components/map/StarMapCanvas.tsx` (`react-hooks/refs` disable) and `src/app/useContractsShell.ts` (two `exhaustive-deps` disables) — resolve the underlying issue per React docs patterns. Constraints: follow `CLAUDE.md` (engine-first, no `any`, ≤ budgets); this is lint + minimal fixes only — no behavior changes, no Compiler transform. While iterating run `npx eslint <touched files>` and `npx tsc --noEmit`; finish with one `npm run verify` and fix all FAILs. Open a Draft PR with the standard structure (summary → explanation with pseudocode + Mermaid diagram → pr-audit-handoff bundle last).

### P0-2. Effect & subscription budget ratchet in the guards

Add `scripts/guards/effectBudget.mjs` (sibling of `ratchet.mjs`, wired into
`scripts/guards/run.mjs` and thus `npm run verify` + CI's Slop Guards job):
count `useEffect`/`useLayoutEffect` call sites in production `src/**` and record
the baseline (today: 26 call sites / 15 files) in a new
`ratchet-baseline.json`-style file. The guard **fails if the count increases**;
decreases are welcome and the baseline is lowered in the same PR. Also count
raw `addEventListener`, `setTimeout`, `setInterval`, `new ResizeObserver` outside
an allowlist file (stores in `src/lib/`, the named keyboard/drag hooks) so effects
can't be laundered into direct subscriptions. Include tests for the guard itself
(follow `ratchet.test.mjs` patterns).

> **Muse handoff prompt — P0-2**
> In the Space Exploration PWA repo, add an effect-budget guard modeled on `scripts/guards/ratchet.mjs`: create `scripts/guards/effectBudget.mjs` + `effectBudget.test.mjs` and wire it into `scripts/guards/run.mjs`. It counts `useEffect`/`useLayoutEffect` call sites in production `src/**` (exclude `*.test.*`, `*.stories.*`) and fails if the count exceeds the baseline stored in `scripts/guards/ratchet-baseline.json` (add an `effectCallSites` key; measure today's real count first — imports don't count, call expressions do). Also fail on `addEventListener`/`setTimeout`/`setInterval`/`new ResizeObserver` outside an explicit allowlist constant in the guard (allow: `src/lib/**`, `src/hooks/useGripperDrag.ts`, `src/hooks/useViewportResetOnKeyboardDismiss.ts`, minigame `ui/use*Controls.ts`, `src/lib/frameSource.ts`, `src/lib/saveScheduler.ts` — justify each in a comment). Note `src/components/layout/drawer/LogTab.tsx` currently calls `setTimeout` in a component: instead of allowlisting it, file that as out-of-scope in the PR description (P3-1 fixes it) — do not silently allowlist components. Follow `CLAUDE.md` budgets; iterate with `npx vitest run scripts/guards/effectBudget.test.mjs`; finish with one `npm run verify`; Draft PR per repo workflow with pr-audit-handoff bundle.

### P0-3. `jsx-a11y` strict + the missing `plugin-react` rules

Current `react` plugin usage enables only jsx-key, no-duplicate-props,
no-unstable-nested-components, self-closing-comp, jsx-no-leaked-render.
Switch `jsxA11y.configs.recommended` → strict for production files and turn on
`react/jsx-no-target-blank`, `react/no-danger`, `react/button-has-type` where
an elemental equivalent exists, `react/no-array-index-key` (as error in
map-heavy screens; check clock/log lists first). VoiceOver is a stated StarBot
goal — the strict interactive-element rules are what catch canvas/SVG tap
targets that keyboard/AT users can't operate. Fix violations with the elemental
components/dialog patterns already in `CLAUDE.md`, never by disabling.

> **Muse handoff prompt — P0-3**
> In the Space Exploration PWA repo, tighten a11y/React lint in `eslint.config.js`: replace `jsxA11y.configs.recommended.rules` with the strict config's rules for production files (keep tests/stories as-is if strict is unworkable there — say why in the PR), and enable `react/jsx-no-target-blank: error`, `react/no-danger: error`, `react/button-has-type: error` (raw `<button>` is already banned in screens — this catches elements/minigame UI), and `react/no-array-index-key: error` after checking list renderers (clock ticks, log entries, map nodes) actually key by stable ids. Fix all violations using existing elemental components (`src/components/elements/`), `lookup` from `src/lib/records.ts`, and real ids — no new eslint-disable comments (repo ratchet). Pay special attention to canvas/SVG interaction surfaces (`StarMapCanvas`, orbit view, minigame painters): interactive elements need keyboard operability or a DOM-button equivalent, consistent with the VoiceOver goal. Iterate with `npx eslint <touched>` + `npx tsc --noEmit`; one `npm run verify` at the end (expect possible pre-existing flakes on this machine — a clean-main comparison distinguishes them; quote failing lines only). Draft PR per `CLAUDE.md` PR workflow including pr-audit-handoff; screenshots required (UI lint fixes may touch screens).

## P1 — Remove the effect clusters (structure changes, one PR each)

### P1-1. Extract a framework-free game store from `usePersistentGame` (removes 5–6 effects)

`usePersistentGame.ts` (326 lines) interleaves: React state, boot hydration,
visibility/`pagehide` lifecycle, save scheduling, and two ref mirrors
(`hydratedRef`, `stateRef`) maintained by effects purely so dispatch/save
callbacks can stay stable. Replace with a store created **outside React** in
`main.tsx` (exactly like `pwaUpdateStore` + `startServiceWorker`): the store
owns `state`, `hydrated`, `welcomeBack`, the `SaveScheduler`, the boot load and
the visibility listeners, and its `dispatch` updates `stateRef`-equivalent
internal fields synchronously (killing both mirrors) and schedules saves inside
dispatch (killing the schedule-on-render effect). `usePersistentGame` becomes a
~30-line `useSyncExternalStore(store.subscribe, store.getSnapshot)` shim.
Existing lifecycle/save-rate tests (`usePersistentGame.lifecycle.test.tsx`,
`.saveRate.test.tsx`) migrate to store tests. This is the template every other
store extraction copies.

> **Muse handoff prompt — P1-1**
> In the Space Exploration PWA repo, refactor `src/hooks/usePersistentGame.ts` into a framework-free external store plus a thin hook. Create `src/lib/gameStore.ts` (following `src/lib/pwaUpdateStore.ts` shape: `subscribe`, `getSnapshot` returning a stable snapshot object `{ state, hydrated, welcomeBack }`, `dispatch`, `acknowledgeWelcomeBack`, `exportSave`, `importSave`, `getLogSnapshotSync`, `copyLogs`, `copyError`, `getDiagnosticBundle`, plus internal boot/visibility wiring started by a `startGameStore()` or store factory invoked from `src/main.tsx` before render). Move ALL of: boot hydration + offline resolution, `visibilitychange`/`pagehide` listeners, `createSaveScheduler` wiring, save-on-dispatch logic (urgent vs `NON_URGENT_ACTIONS`, baseline skip) into the store — `dispatch` in the store updates its internal current state synchronously so the `hydratedRef`/`stateRef` mirror effects and the save-scheduling effect disappear. `usePersistentGame` becomes only `useSyncExternalStore` binding (keep its exported return type identical so `App.tsx` is untouched). Preserve behavior exactly: iOS force-close safety, no persisting pre-hydration tick state, welcome-back threshold, log baseline reset on `RESET_NEW_RUN`. Migrate/extend `usePersistentGame.lifecycle.test.tsx` and `.saveRate.test.tsx` to cover the store directly (inject fake timers/clock as existing tests do). Constraints from `CLAUDE.md`: engine stays pure (Date/IndexedDB only in store/lib), no `any`. Iterate: `npx tsc --noEmit` + `npx vitest run src/hooks/usePersistentGame` (+ new store tests); finish with one `npm run verify`; Draft PR per workflow with pr-audit-handoff. Also update the effect baseline in `scripts/guards/ratchet-baseline.json` if P0-2 has landed.

### P1-2. Move the tick loop out of React into a clock store (removes re-subscription churn)

`useCentralizedTick` re-creates its timer+listener effect whenever cadence
changes (tab/mode switches), and re-measures its baseline on each re-subscribe.
Create `src/lib/tickClock.ts`: a store with `subscribe(listener)` started once
from `main.tsx` (or by the game store from P1-1) that fires `dispatch(TICK…)`
using the injected frame/timer source, reading `tickCadenceMs(state)` fresh on
every fire from a `getState` callback — so cadence changes need no re-subscription.
Keep the pure `resumeBaselineMs` export and its tests. `useCentralizedTick`
either disappears (loop started in `main.tsx` like the SW) or becomes a no-op
compatibility shim during migration. Visibility handling (`hidden` → stop,
short gap → one tick, long gap → leave to offline progression) moves verbatim.

> **Muse handoff prompt — P1-2**
> In the Space Exploration PWA repo, extract the centralized tick loop from `src/hooks/useCentralizedTick.ts` into a framework-free `src/lib/tickClock.ts` store (pattern: `src/lib/frameSource.ts`/`pwaUpdateStore.ts`). The store exposes `createTickClock({ getState, dispatch, now?, setTimer?, clearTimer? })` returning `{ start, stop }`; `start()` subscribes **once** to `visibilitychange` and arms a timer that, on each fire, recomputes `tickCadenceMs(getState())` from `@/engine/tickCadence` so phase/cadence changes never re-subscribe (today's effect re-arms on every cadence change). Preserve exact semantics: delta measured from last fire × `speedMultiplier` (make multiplier a store option read per-fire), `resumeBaselineMs` pure helper and its welcome-back-threshold logic unchanged, `document.visibilityState === 'hidden'` stops the timer. Start the clock from `src/main.tsx` after the game store exists (coordinate with P1-1 if landed: prefer starting inside the game store module). Delete/replace `useCentralizedTick` and update `App.tsx` (remove the hook call; keep one comment pointer to `tickClock`). Migrate `useCentralizedTick.test.tsx` to store tests with fake timers. Engine untouched (pure). Iterate with `npx tsc --noEmit` + touched vitest files; one `npm run verify`; Draft PR per `CLAUDE.md` with pr-audit-handoff bundle; lower effect baseline if P0-2 landed.

### P1-3. Delete every ref-mirror effect (the `latest`/`finishRef`/`shipFocusRef` pattern)

Seven effects exist only to copy a prop/callback into a ref: `usePersistentGame`
×2 (P1-1 removes these), `useMinigameRunner.finishRef`, `usePreparedFile.latest`,
`useGripperDrag.latest` (runs on _every_ render), `useStarMapViewport.shipFocusRef`.
Per-file fixes, in order of preference: **(a)** write the ref inside the event
handler that changes the value (dispatch, pointer handlers) — the value only
changes there anyway; **(b)** re-subscribe the effect with the callback in its
deps (keyboard/visibility listeners are cheap to re-subscribe); **(c)** hold the
latest callback in the external store (P1-1/P1-2) and read it there. Do **not**
replace with render-body ref assignment (Compiler `refs` rule, P0-1, bans it)
and do **not** adopt `useEffectEvent` from React 19.2 — it's behind a feature
flag in current builds; if you experiment, isolate it in one hook and say so.

> **Muse handoff prompt — P1-3**
> In the Space Exploration PWA repo, eliminate ref-mirror `useEffect`s in `src/hooks/useMinigameRunner.ts` (`finishRef`), `src/hooks/usePreparedFile.ts` (`latest`), `src/hooks/useGripperDrag.ts` (`latest` — today it runs every render), and `src/hooks/useStarMapViewport.ts` (`shipFocusRef`). For each, apply the first fitting pattern from `CLAUDE.md`/React docs: update the ref inside the event handler/dispatch that changes the value; or add the callback/prop to the subscription effect's deps and re-subscribe (only where the listener is cheap — keyboard, visibility); or read the latest value from the relevant store if P1-1/P1-2 landed. Do NOT assign refs during render and do NOT use `useEffectEvent` (experimental flag). Keep behavior identical and keep every existing test green — run each hook's `*.test.tsx` as you go. If P0-1 (Compiler lint) landed, confirm these files pass it without disables. Iterate with `npx tsc --noEmit` + touched tests; one `npm run verify` at the end, fixing all FAILs in one batch; Draft PR per workflow with pr-audit-handoff; lower the effect baseline (P0-2) in the same PR.

### P1-4. `useMinigameRunner`: replace `runKey` state surgery with key remount

The hook currently does the same reset twice: a correct render-phase adjust
(`seenKey`/`setState` during render, lines ~51–59) _and_ an effect resetting
`runRef`/`finishedRef` (~61–66), plus the `finishRef` mirror effect. The React-docs
answer is a `key`: the host (`lazyMinigameUi`/container) renders the runner hook
under `key={runKey}`, so a new attempt is a fresh mount — delete both mechanisms
and the `runKey` option, keep the rAF frame-loop effect (true external-system
sync; its unsubscribe is the cleanup). `onFinish` identity changes are handled by
P1-3. Painters' `onStep` subscription is unaffected.

> **Muse handoff prompt — P1-4**
> In the Space Exploration PWA repo, simplify `src/hooks/useMinigameRunner.ts`: remove the `runKey` option and both reset mechanisms (the render-phase `seenKey` adjust and the `startedKeyRef` effect) plus the `finishRef` mirror effect, and instead remount by key at the call site — find where minigame containers/host pass `runKey` (check `src/minigames/host/`, `lazyMinigameUi.tsx`, and container components) and put `key={...}` on the component that calls `useMinigameRunner` so attempt two is a fresh mount. The `onFinish` callback must be read latest-value-safely per P1-3's pattern (or captured via the mount that the key provides — justify in code). Keep the fixed-step frame loop effect exactly as-is (it is legitimate external sync with unsubscribe cleanup) and keep `input`/`onStep` APIs identical for painters/controls. Update `useMinigameRunner.test.tsx`: replace runKey-change tests with remount tests (renderHook with key change via rerender of a wrapper component). Check coverage thresholds for `src/hooks/useMinigame*.ts` in `vite.config.ts` still pass (100% lines/branches today — don't lower them). Iterate `npx tsc --noEmit` + `npx vitest run src/hooks/useMinigameRunner.test.tsx` + minigame host tests; one `npm run verify`; Draft PR with pr-audit-handoff; lower effect baseline if P0-2 landed.

### P1-5. Measured-size and viewport hooks → stores + callback refs; scroll stays honest

`useStarMapViewport` (ResizeObserver effect re-subscribing on `nodes`/`bounds`
changes), `useRenderedScale` (`useOrbitViewport.ts`), and
`useViewportResetOnKeyboardDismiss` (`visualViewport` listener) all follow the
`useMediaQuery` shape: create `src/lib/viewportSizeStore.ts` /
`visualViewportStore.ts` (subscribe/getSnapshot, started lazily) and bind with
`useSyncExternalStore`. In the same PR, replace the star-map `nodeCount` re-arm
effect with the documented render-phase adjust (`if (nodeCount !== prev) { … }`
during render calling setState on its own state only, or derive `hasInitialized`
from compared state) and stop the ResizeObserver effect depending on `nodes`
(read latest nodes' bounds via the store snapshot instead). `useScrollToBottom`
is the one effect that is genuinely "sync DOM after commit": first try CSS
(scroll anchoring / column-reverse must not break VoiceOver order — verify, and
if it does, keep the hook and document why in a comment; honest-kept beats clever).

> **Muse handoff prompt — P1-5**
> In the Space Exploration PWA repo, convert measured-size/viewport effects to external stores following `src/hooks/useMediaQuery.ts`: (1) create `src/lib/viewportSizeStore.ts` — a `useSyncExternalStore`-compatible store observing an element's size via ResizeObserver (factory taking the element or a ref-getter; expose `getSize` snapshot with stable object identity). Use it in `useRenderedScale` (`src/hooks/useOrbitViewport.ts`) and for container size in `useStarMapViewport.ts`. (2) In `useStarMapViewport`, remove the `nodeCount` re-arm effect using the React-docs render-phase adjust pattern (compare during render, setState only own state) or derive the flag; make the ResizeObserver subscription NOT depend on `nodes`/`worldBounds` (read latest via store/ref updated in handlers, per P1-3). (3) Create `src/lib/visualViewportStore.ts` (subscribe to `window.visualViewport` resize, snapshot = isFullHeight boolean) and reimplement `useViewportResetOnKeyboardDismiss` on it, keeping its `scheduleReset` API and rAF coalescing. (4) For `useScrollToBottom`: attempt the CSS approach only if you can prove with the existing ChatTab tests + an a11y check that reading order is unchanged; otherwise keep the hook, add a one-line comment stating it is DOM-after-commit sync (category: legitimate effect), and exclude it in the PR text — do not delete a working scroll pin for fashion. jsdom lacks ResizeObserver/visualViewport in places — existing tests show the polyfill pattern; follow it. Iterate `npx tsc --noEmit` + touched hook tests; one `npm run verify`; Draft PR with pr-audit-handoff (+ screenshots: star map is UI).

## P2 — Modern React 19 idioms and the Compiler

### P2-1. `useWallClockMs` → shared clock store

Per-component `setInterval` + state (also the pattern behind any future
countdown display). One store in `src/lib/clockStore.ts`: single interval,
`getSnapshot` returns `Math.floor(Date.now()/refreshMs)*refreshMs` (stable
between ticks so `useSyncExternalStore` doesn't loop), configurable refresh.
Hook becomes one line. Display-only comment stays.

> **Muse handoff prompt — P2-1**
> In the Space Exploration PWA repo, replace `src/hooks/useWallClockMs.ts`'s per-component `setInterval` with a shared external store `src/lib/clockStore.ts` (pattern: `useMediaQuery`/`pwaUpdateStore`): one interval for all subscribers, `getSnapshot()` returns the rounded tick time (`Math.floor(now/refreshMs)*refreshMs` with refreshMs captured at store creation, default 1000) so the snapshot identity is stable between ticks; export `createClockStore(refreshMs)` for tests + a default instance; `useWallClockMs(refreshMs)` binds via `useSyncExternalStore` (for non-default refreshMs, create/cache a store per refreshMs in a module Map — justify). Keep the "display-only, never feeds game rules" contract and the existing test semantics (migrate `useWallClockMs.test.tsx` to fake timers against the store; assert one interval serves two subscribers). No `App.tsx` changes beyond possibly none at all. Iterate `npx tsc --noEmit` + touched tests; one `npm run verify`; Draft PR with pr-audit-handoff.

### P2-2. `usePreparedFile`: prepare inside the event handler, not an effect

The effect builds a `File` whenever `inputKey` changes so a later tap can share
it synchronously. On iOS, `navigator.share`/`canShare` need transient user
activation — building ahead is a workaround, but the effect+ref-mirror+cancel
flag machinery is the most fragile hook in the tree. Preferred shape: cache
`Promise<File>` per `inputKey` in the hook's ref (written in the handler that
sets `inputKey`), and `await` it in the share click handler itself — modern iOS
Safari tolerates an awaited promise started during the gesture if the share call
follows promptly; **verify against the repo's Playwright webkit tests** and keep
the pre-build only if a test proves the race. Either way the prepare-trigger
effect and the `latest` mirror die. If evidence says pre-build is required, fall
back to: handler writes cache, one effect only _starts_ the promise (no mirror).

> **Muse handoff prompt — P2-2**
> In the Space Exploration PWA repo, rework `src/hooks/usePreparedFile.ts` (used for share/export flows — find callers first) to remove its two effects (the `latest` ref mirror and the prepare-on-`inputKey` effect). New shape: return `{ getFile: () => Promise<File|null>, invalidate: () => void }` (or keep return type if callers make that costly — justify), where the promise is created lazily inside the caller's click/share handler and cached per key in a ref written by the handler that changes the key; the handler `await`s `getFile()` then calls share/download. iOS constraint: `navigator.share` needs transient activation — check `tests/e2e` webkit coverage and `src/lib/shareOrDownload.ts` for existing evidence; if awaiting breaks activation in tests, keep a handler-triggered pre-start (started from the same event that sets the key, NOT from an effect) and document the finding in the PR. Update callers + tests accordingly; stale-key results must never leak (key-checked cache). Iterate `npx tsc --noEmit` + touched tests (+ relevant e2e if you claim iOS behavior); one `npm run verify`; Draft PR with pr-audit-handoff.

### P2-3. Painters via callback refs with cleanup (React 19) — effects → 0

`useLanderPainter` and `useScopePainter` subscribe to sim steps in an effect and
that effect's cleanup is the unsubscribe. React 19 callback refs may **return a
cleanup function** that runs on unmount / ref change — so the subscription can
live in the ref callback itself: `ref={node => { …subscribe…; return unsubscribe; }}`
(typed `RefCallback<T>`). Initial paint happens in the callback (post-commit, DOM
ready — the thing the effect was waiting for). Repaint-on-prop-change
(`wave`/`tuning`/`reduceMotion`/`config`) is handled by the painter reading
latest props from handler-updated refs (P1-3 pattern) or by re-running the
callback via a changed callback identity — pick per painter and justify. Same
treatment is available for `useRenderedScale`'s observer if P1-5's store doesn't
cover it. Verify StrictMode double-invoke correctness (subscribe/cleanup/subscribe
must be idempotent — the cleanup makes it so).

> **Muse handoff prompt — P2-3**
> In the Space Exploration PWA repo, convert `src/minigames/mining-probe-lander/ui/useLanderPainter.ts` and `src/minigames/signal-jammer/ui/useScopePainter.ts` from `useEffect` subscriptions to React 19 callback refs returning cleanup: the hook returns a `RefCallback<HTMLCanvasElement>` / combined SVG ref callback that, when given the node, sizes/sets up, does the initial paint, subscribes via the existing `onStep`, and returns the unsubscribe as its cleanup. Handle prop changes (`config`, `wave`, `tuning`, `reduceMotion`) by reading latest values from handler-updated refs (no ref-mirror effects — see P1-3) or by callback identity change, whichever you can justify per painter; repaint-on-change must still occur. Prove StrictMode safety with existing tests (mount→cleanup→mount paints once, no leaked subscriptions: assert listener counts via the fake step source the tests already use). Keep `LanderPainterOptions`/`ScopePainterOptions` shapes stable for containers (`LanderContainer`, `PirateEncounterContainer`). Mind minigame UI bans (custom ESLint rules — painters must not own game timers; you're only moving the subscription). Iterate `npx tsc --noEmit` + minigame UI tests + coverage thresholds in `vite.config.ts` for these files; one `npm run verify`; Draft PR with pr-audit-handoff (+ screenshots: canvas screens are UI).

### P2-4. Unmount-cleanup effects → one audited `useUnmountCleanup` + store-owned timers

Two effects exist solely to run teardown on unmount: `useTapCombo` (clear the
decay timeout) and `useGripperDrag` (run `teardown.current`). Honest options:
**(a)** timers owned by stores are disposed by the store (P2-1 pattern) — the
tap-combo decay timer can live in a tiny store or be cleared by the next tap and
by component key-remount; **(b)** where unmount teardown is truly needed, hide it
in ONE hook `src/hooks/useUnmountCleanup.ts` (`useEffect(() => cleanup, [cleanup])`
shape, itself allowlisted in the effect budget) so the pattern is audited in one
place instead of scattered. For `useGripperDrag`, note listeners are already
added in the pointerdown _event handler_ and removed on pointerup — the unmount
effect is only a safety net; with (b) it stays one line. Target: unmount-cleanup
logic exists in exactly one file.

> **Muse handoff prompt — P2-4**
> In the Space Exploration PWA repo, consolidate unmount-cleanup effects: create `src/hooks/useUnmountCleanup.ts` exporting `useUnmountCleanup(cleanup: () => void)` (internally one `useEffect` returning the cleanup, reading latest via handler-updated ref or dep — no mirror effect; document the category in its comment: legitimate effect, unmount sync). Migrate `src/hooks/useTapCombo.ts` (clear decay timeout on unmount) and `src/hooks/useGripperDrag.ts` (run drag teardown on unmount) to it, deleting their bespoke unmount effects. Additionally, in `useTapCombo`, clear any pending reset timer at the top of `tap()` (already done — verify) so unmount is a safety net, not load-bearing. Add the new hook to the effect-budget allowlist if P0-2 landed (it's the single sanctioned unmount site). Tests: existing tap-combo/gripper tests must pass unchanged; add a test that the shared hook runs cleanup exactly once on unmount. Iterate `npx tsc --noEmit` + touched tests; one `npm run verify`; Draft PR with pr-audit-handoff.

### P2-5. React Compiler transform pilot (after P0-1 lint is clean)

With compiler lint green, pilot the transform: enable `babel-plugin-react-compiler`
through `@vitejs/plugin-react` (v6.3.1 is installed — check its current compiler
option name in the installed docs/types, do not guess) scoped to `src/components/**`

- `src/App.tsx` first, behind the existing build (no flag day: measure, then keep).
  Win: `App.tsx`'s hand-built `stripHandlers`/`helpBar`/`view` objects and manual
  `useMemo` chains stop being correctness-critical — tick re-renders (≈ every
  cadence tick) memoize automatically. Exclusions: files with intentional mutable
  pointer/ref machinery (`useStarMapViewport`, `useOrbitViewport`, painters) stay
  out until lint proves them compatible. Gate on: full unit suite, `npm run build` +
  bundle budget, Playwright geometry suite. If the pilot regresses, the PR documents
  measurements and reverts — that's a success outcome too.

> **Muse handoff prompt — P2-5**
> In the Space Exploration PWA repo, pilot the React Compiler transform (P0-1 lint must already be green — if not, stop and say so). Enable `babel-plugin-react-compiler` via `@vitejs/plugin-react` in `vite.config.ts` scoped to `src/components/**` and `src/App.tsx` only (check the installed plugin-react v6 API for the exact option — `reactCompilerPreset` or babel plugin entry — read its types in node_modules). Explicitly exclude hook files with mutable pointer/gesture refs (`useStarMapViewport`, `useOrbitViewport`, minigame painters) via config or directory scope and list exclusions in the PR. Then, in `src/App.tsx` only, delete manual `useMemo`/`useCallback` that the Compiler now owns IF a before/after render-count check (existing tests or a quick profiler test you add) shows no regression — otherwise keep code identical and let the pilot be measurement-only. Verify: full unit tests, `npm run build`, `npm run check:bundle`, e2e geometry spot-check (`npm run test:e2e` if UI changed per `CLAUDE.md` step 3). One `npm run verify` before PR. Draft PR per workflow with pr-audit-handoff; include before/after bundle numbers and an explicit keep/revert recommendation.

### P2-6. Add error boundaries (none exist today)

`grep ErrorBoundary src/` → zero. A throw in any screen/minigame UI white-screens
the PWA. Add an elemental `ErrorBoundary` (class component in
`src/components/elements/` or `layout/`, with Storybook story per repo rules)
wrapping: the shell content in `App.tsx`, and each lazy minigame host
(`lazyMinigameUi`). Fallback UI: calm message + "your run is saved" + Reload
button (`location.reload()` — the store rehydrates from IndexedDB; game store
from P1-1 makes this truthful). Log the error through existing `logStorage`
runtime-error channel if the boundary can reach it without violating layering
(components → lib is fine). Test with RTL: throwing child → fallback renders,
siblings survive.

> **Muse handoff prompt — P2-6**
> In the Space Exploration PWA repo, add error boundaries (none exist today): create an elemental `ErrorBoundary` component (`src/components/elements/ErrorBoundary.tsx` + Storybook story in `src/stories/` per `CLAUDE.md` component rules — class component internally, props `children`, optional `fallback`/`onError`; default fallback uses elemental `ActionButton`/`ModalSheet`-free simple panel: message "Something went wrong — your run is saved." + Reload button calling `window.location.reload()`). Wrap shell content in `src/App.tsx` and each minigame in `src/minigames/host/lazyMinigameUi.tsx` (inside/around `Suspense`). If `logStorage` runtime-error reporting is reachable from components layer without breaking `eslint-plugin-boundaries`, report caught errors; otherwise accept an `onError` prop wired in `App.tsx`. Add RTL tests: throwing child renders fallback, sibling content still renders, reload button exists. No game-state changes. Iterate `npx tsc --noEmit` + touched tests; one `npm run verify`; Draft PR with pr-audit-handoff + mobile/desktop screenshots of the fallback (use a story screenshot if live trigger is impractical — say so).

## P3 — Hygiene that keeps the tree pristine

### P3-1. Timer/subscription allowlist lint (catches the `LogTab` component timer)

Extend `no-restricted-syntax` (or a small custom rule in `eslint-rules/`,
following `no-setstate-in-render.cjs`): ban `setTimeout`/`setInterval`/
`addEventListener`/`new ResizeObserver` call expressions outside an allowlist
(implementation files themselves: `src/lib/**` stores, the sanctioned hooks
from P1/P2, `main.tsx`). First violation it should catch: `setTimeout` in
`src/components/layout/drawer/LogTab.tsx` (`CopyLogsButton`) — fix by moving the
"Copied!" reset to the component's unmount-safe pattern via `useUnmountCleanup`
(P2-4) with the timer created in the click handler, or a `useTimedFlag` hook in
`src/hooks/`. This makes "components are pure" mechanically true for time too,
not just for `useEffect`.

> **Muse handoff prompt — P3-1**
> In the Space Exploration PWA repo, add a custom ESLint rule `eslint-rules/no-raw-timers-or-listeners.cjs` (model on `eslint-rules/no-setstate-in-render.cjs`, with a `RuleTester` test file following `scripts/guards/*.test.mjs` style) banning `setTimeout`, `setInterval`, `addEventListener`, `new ResizeObserver`, `new IntersectionObserver` in production files outside an allowlist option passed from `eslint.config.js`. Allowlist only sanctioned implementation sites: `src/lib/**`, `src/hooks/useViewportResetOnKeyboardDismiss.ts` (or its store successor), `src/hooks/useGripperDrag.ts`, `src/hooks/useUnmountCleanup.ts` if created, `src/main.tsx`, minigame `ui/use*Controls.ts`, test/stories exempt. Register it as `error` in `eslint.config.js`. Fix the known violation it catches — `setTimeout` in `CopyLogsButton` (`src/components/layout/drawer/LogTab.tsx`): create `src/hooks/useTimedFlag.ts` (timer set in the event handler, cleared on unmount via the shared unmount pattern, no effect beyond cleanup) and use it for the "Copied!" flag. If the rule flags more sites, fix each by moving the timer/listener into `src/lib/` stores or sanctioned hooks — no new disables. Iterate `npx eslint <touched>` + rule tests + `npx tsc --noEmit`; one `npm run verify`; Draft PR with pr-audit-handoff (+ screenshots if LogTab UI touched).

### P3-2. Derived-state hygiene in `App.tsx` — document, don't memoize blindly

`computeRouteSummary(...)` and `buildProbesView(state, dispatch)` run on every
render (i.e., every tick) without `useMemo`. That is _correct_ React (derive
during render) — the risk is only perf. Add a short comment block at those call
sites stating the derive-during-render intent and the revisit trigger (profile
if tick cadence < 1s in any phase — check `TICK_CADENCE_MS`); let P2-5's
Compiler own memoization. Also hoist the inline `stripHandlers`/`helpBar`
object literals into the same comment's scope so future editors don't cargo-cult
`useEffect(() => setX(derived))` regressions. Zero behavior change; the value is
preventing the next person from "fixing" it with an effect.

> **Muse handoff prompt — P3-2**
> In the Space Exploration PWA repo, documentation-only change in `src/App.tsx`: at the `computeRouteSummary(...)` and `buildProbesView(...)` call sites (and the inline `stripHandlers`/`helpBar`/`view` object constructions), add concise comments per `CLAUDE.md` Comment Policy stating these are derived during render on purpose (recomputed per tick; cheap relative to cadence — cite the actual `TICK_CADENCE_MS` values you verified in `src/engine/constants.ts`), that memoization is deliberately left to the React Compiler pilot (docs/react-architecture-review.md P2-5), and that derived values must never be copied into state via `useEffect`. Check `tickCadenceMs`/`TICK_CADENCE_MS` first; if any cadence is <250ms, instead wrap those two derivations in `useMemo` with correct deps and say why. No other code changes. Run `npx tsc --noEmit`, `npx prettier --check src/App.tsx`, and the App test file you touch (`npx vitest run src/App` matching file); finish with one `npm run verify` (docs/comment-only — expect clean-main flake comparison if gates fail). Draft PR per workflow with pr-audit-handoff.

### P3-3. React 19 idioms sweep: ref-as-prop, form actions, deferred filtering

Adopt where they delete code, not for novelty: **(a)** elemental components
using `forwardRef` → ref-as-prop (React 19; `@types/react` 19 already in tree) —
check `Button`/`Drawer` primitives in `src/components/ui/`; **(b)** genuine
forms (save import, search fields) → `<form action>` + `useActionState` from
`react` so pending/error state is framework-owned instead of hand-rolled
useState pairs; **(c)** `useDeferredValue` for the LogTab category filter and any
list filtering over tick-updating data so typing stays responsive on iOS;
**(d)** keep `useId` (already correct) and add it where hand-rolled ids exist
(`grep -rn "Math.random\|crypto.randomUUID"` in components should be empty —
engine randomness is seeded; UI ids are `useId`). Each sub-item its own commit;
skip any that doesn't delete lines.

> **Muse handoff prompt — P3-3**
> In the Space Exploration PWA repo, do a React 19 idioms sweep, ONE sub-item per commit, skipping any that doesn't delete code: (a) convert `forwardRef` in `src/components/ui/` primitives (check Button/input-ish primitives Button, Drawer parts) to ref-as-prop and update callers; (b) find genuine forms (import-save textarea form, any search inputs in components) and convert to `<form action={...}>` + `useActionState` from `react`, removing hand-rolled pending/error useState pairs while keeping elemental `InputControls` composition and iOS submit behavior (forms must work with the software keyboard; keep existing tests green); (c) wrap LogTab's category filter result (`src/components/layout/drawer/LogTab.tsx`) in `useDeferredValue` so tick updates don't block filter taps on iOS; (d) grep components for hand-rolled id generation and replace with `useId` (elemental Slider/Stepper already do this correctly — match them). Respect `CLAUDE.md` elemental-UI mandate and component budgets; no behavior changes beyond (b)'s native pending semantics. Iterate `npx tsc --noEmit` + touched tests per commit; one `npm run verify` at the end; Draft PR per workflow with pr-audit-handoff + screenshots (UI changes).

### P3-4. Guard: every new elemental component ships a story

`CLAUDE.md` mandates a Storybook story for new primitives, but nothing checks
it. Add a guard (sibling to `minigameScopeGuard.mjs`): every non-test
`src/components/elements/*.tsx` exporting a component must have a matching
`*.stories.tsx` under `src/stories/` referencing it (name-matching heuristic
documented in the guard; explicit allowlist with reasons for the exceptions
that exist today — measure first, allowlist reality, ratchet down). Wire into
`scripts/guards/run.mjs`. This protects the design-system-as-codebase property
that makes the elemental layer trustworthy for future UIs.

> **Muse handoff prompt — P3-4**
> In the Space Exploration PWA repo, add `scripts/guards/elementStoriesGuard.mjs` (+ `.test.mjs`, modeled on `scripts/guards/minigameScopeGuard.mjs` and wired into `scripts/guards/run.mjs`): fail if a production component file under `src/components/elements/` exports a component with no corresponding story under `src/stories/` that imports it. First run it as a measurement: list today's uncovered elements, and for each either (preferred) note it in the PR as follow-up debt with an allowlist entry carrying a reason, or write the missing minimal story if trivial. The allowlist lives in the guard with per-entry reasons (repo comment policy applies); the guard's job is preventing NEW uncovered elements. Keep heuristic simple and documented (import-path matching, not AST heroics). Iterate with `npx vitest run scripts/guards/elementStoriesGuard.test.mjs`; one `npm run verify`; Draft PR per workflow with pr-audit-handoff.

### P3-5. Effects in stories: keep demos honest, count them separately

Two story files use `useEffect` (`IOSInstallGate.stories.tsx`,
`SystemMenuAndDiagnostics.stories.tsx`) under a blanket exemption. That's fine
for demos, but the exemption (`no-restricted-syntax: 'off'` for all stories)
also hides production-shaped code. Narrow it: stories keep the exemption, but
the P0-2 budget guard reports story effect count separately (informational line,
not a failure) so demo debt is visible. When touching those stories for other
reasons, prefer the store patterns above. Low priority — do last, bundle with
any storybook work.

> **Muse handoff prompt — P3-5**
> In the Space Exploration PWA repo, make story `useEffect` usage visible without banning it: extend the P0-2 effect-budget guard (`scripts/guards/effectBudget.mjs`, create it if P0-2 hasn't landed — then this PR includes P0-2) to also print (not fail on) the count of `useEffect` call sites under `src/stories/**`, currently in `IOSInstallGate.stories.tsx` and `SystemMenuAndDiagnostics.stories.tsx`. In those two stories, replace demo-only effects with the production patterns where trivially applicable (e.g. a fake store + `useSyncExternalStore`, or direct handler logic) and leave a one-line comment where an effect is genuinely demo-appropriate (simulating an external system). No production code changes. Update guard tests. Iterate with touched vitest files + `npx tsc --noEmit`; one `npm run verify`; Draft PR per workflow with pr-audit-handoff.

---

## Verification & sequencing notes

- Order: P0-1 → P0-2 → P0-3 (independent, any order) → P1-1 → P1-2 → P1-3 →
  P1-4/P1-5 → P2-1…P2-4 → P2-6 (any time) → P2-5 (needs P0-1 clean) → P3-*.
- Per `CLAUDE.md` Verification Budget: iterate with `npx tsc --noEmit` + touched
  test files only; one `npm run verify` when PR-ready; UI-touching PRs also get
  `test:e2e` + Storybook build + screenshots at creation.
- Known machine flakes (per project memory): verify's test gate and webkit
  hud-geometry can fail on clean `main` — prove with a clean-main comparison
  before attributing a failure to a PR.
- End state metric: `grep -rn "useEffect" src/hooks src/minigames/**/ui/use*.ts`
  shows only the frame-loop/runner subscription (moved behind P1-4's key remount
  host or a store), keyboard controls (2), the shared unmount hook (1), and any
  store-binding shims that still need one — each with a comment naming the
  external system it syncs with. Everything else is stores in `src/lib/`,
  callback refs, event handlers, or render derivation. That is the pristine
  target: **effects are rare, named, and auditable — not zero by hiding.**
