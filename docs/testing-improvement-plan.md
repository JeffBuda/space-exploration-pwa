# Space Exploration PWA — Automated Testing Improvement Plan

A prioritized sequence of small, independently reviewable PRs to strengthen the repository's automated QA, with particular emphasis on iOS-style mobile layout defects: accidental document scrolling, nested scrollbars, clipping, insufficient spacing, overlap, obscured controls, and text/value overflow.

Each section is an implementation prompt intended to be given to an AI coding agent. Implement **one BT item per PR**, in order. The agent must inspect the current repository and adapt to its actual components, scripts, conventions, and CI configuration rather than blindly applying example code.

## Guiding decisions

- Preserve the current testing stack: Vitest/React Testing Library for logic and component behavior, Storybook for isolated component rendering, and Playwright for real-browser geometry and app-level journeys.
- Do not move routine component layout checks into full-app UAT tests. Storybook plus Playwright should provide browser-rendered component checks without booting and navigating the entire PWA.
- Do not introduce Vitest Browser Mode or another browser-testing framework unless the implementation demonstrates a concrete benefit over the existing Storybook/Playwright setup.
- Prefer deterministic, explainable assertions over subjective AI judgments. AI visual review is supplementary, never the sole deployment gate.
- Optimize for a polished, compact iOS-style PWA: fixed top and bottom app chrome, safe-area support, a viewport-contained app shell, and scrolling only inside explicitly designated content regions.
- Do not claim that automated tests guarantee zero defects. The goal is to prevent known, covered regressions from reaching deployment and to continuously expand coverage.

## Global instructions for every BT prompt

The implementing agent must:

1. Read the relevant source, existing tests, `CLAUDE.md`, package scripts, and GitHub Actions workflows before changing anything.
2. Reuse and improve existing helpers and conventions; avoid parallel frameworks, duplicate assertions, unnecessary dependencies, and broad rewrites.
3. Keep each PR focused on the stated BT item. Do not opportunistically refactor unrelated production code.
4. Add tests that prove the new behavior and, where practical, demonstrate that the test fails against a deliberately broken fixture or controlled regression.
5. Ensure intentional scrolling, clipping, truncation, hidden states, overlays, and responsive behavior are explicitly modeled so valid UI is not reported as a defect.
6. Run the narrowest relevant tests first, then the repository's required validation commands. Discover commands from `package.json` and CI rather than guessing them.
7. Report changed files, test commands and results, remaining gaps, and any design decisions requiring follow-up.
8. Never weaken, skip, quarantine, or update a baseline merely to make a failing test pass. Explain and justify any intentional exception.

---

## P0 — Establish enforceable layout rules and catch the most common defects

### BT-1 — Define the Visual UX Contract for AI implementation and review

**Prompt**

> Review the repository's existing `CLAUDE.md`, design-system documentation, app-shell CSS, and testing conventions. Add a concise, enforceable **Visual UX and Layout Contract** to the appropriate existing developer guidance (prefer `CLAUDE.md` if that is where agent instructions live).
>
> The contract must describe the intended experience as a polished iOS-style PWA rather than a conventional scrolling website:
>
> - The phone app shell fits the available viewport.
> - The document/body does not scroll vertically or horizontally on supported phone layouts.
> - Top and bottom app chrome remain in their designated positions and respect safe-area insets.
> - Only explicitly designated content regions may scroll internally.
> - Accidental nested scrollbars, clipping, overlap, obscured content, and off-screen controls are defects.
> - Important headings, labels, values, status messages, and CTAs remain visible and readable.
> - Existing design tokens govern spacing, padding, sizing, and touch targets.
> - Long text, large numbers, error messages, empty states, and constrained viewports must be handled intentionally.
>
> Require UI-changing work to identify affected stories/screens, add or update browser-based geometry assertions, cover relevant edge cases, use real browser interactions for hit-testing-sensitive controls, and update visual baselines only for intentional changes. State explicitly that compiling, rendering, or passing RTL tests alone does not establish visual correctness.
>
> Keep this guidance actionable and concise. Do not duplicate existing instructions or prescribe arbitrary pixel values that conflict with the current design system. Do not change application behavior in this PR. Add a lightweight documentation check only if the repository already has a suitable mechanism.
>
> **Acceptance criteria**
>
> - The visual contract is discoverable by coding agents and reviewers.
> - It is consistent with the actual supported viewport and design-token conventions.
> - It clearly distinguishes permitted internal scrolling from forbidden document scrolling.
> - No unrelated documentation or production code is changed.

### BT-2 — Add document-level overflow and viewport invariants

**Prompt**

> Inspect the existing Playwright layout audit helpers and app-level layout tests. Extend the current test infrastructure with explicit **document-level geometry invariants** for the supported phone layout.
>
> At minimum, detect:
>
> - Unintended horizontal document overflow (`scrollWidth` greater than `clientWidth`, allowing only a justified rendering tolerance).
> - Unintended vertical document overflow (`scrollHeight` greater than `clientHeight`).
> - Unexpected document scroll offsets.
> - App-shell dimensions that exceed the effective viewport.
>
> Run these assertions across representative high-value app states already covered by the repo, including the normal screen and states with drawers/overlays open. Reuse existing setup and phase/state navigation; do not create a duplicate app harness.
>
> The test must distinguish the document from intentionally scrollable descendants. A panel with an explicitly designated internal scroll region may scroll, but the document itself must remain stationary. Include diagnostic output that identifies the failing dimensions and state so an AI agent can fix the cause without guessing.
>
> Check the actual viewport and browser configuration before choosing tolerances. Do not blindly use `100vh` assumptions or suppress differences that conceal real overflow.
>
> **Acceptance criteria**
>
> - A page-level horizontal or vertical overflow regression fails with a useful diagnostic.
> - Intentional internal scrolling still passes.
> - Representative app states are covered without multiplying the entire E2E matrix unnecessarily.
> - Existing clipping, occlusion, and touch-target checks continue to work.

### BT-3 — Explicitly identify and audit critical visible content

**Prompt**

> The current layout audit checks important interactive elements and headings, but ordinary text, labels, status messages, and numeric readouts can still be clipped or obscured. Add an explicit convention for **UX-critical content** and integrate it into the existing browser layout audit.
>
> Use a semantic opt-in marker such as `data-ux-critical` (or an equivalent convention already present in the repo). Apply it to representative high-value content such as:
>
> - Screen and panel titles.
> - Important labels and resource/value readouts.
> - Status, warning, and error messages.
> - Primary action text and other essential explanatory text.
>
> Do not indiscriminately mark every `div` or `span`. Identify the actual important content in the app and mark it at the appropriate component or composition boundary. Where possible, make shared components expose the marker consistently so future usage inherits coverage.
>
> Extend the audit to verify that marked content has a meaningful rendered box, is within the viewport or its intended scroll region, is not clipped by an unintended ancestor, and is not obscured by another element. The test should handle multiline text and inline elements correctly; do not rely on a single center-point hit test for every text node. Report the selector/text and the ancestor or geometry responsible for failure, while avoiding logging sensitive or excessively long content.
>
> Model intentional truncation explicitly. If a value is intentionally truncated, test that the design is intentional and that the full value is available through an appropriate accessible name or interaction where required.
>
> **Acceptance criteria**
>
> - Important non-interactive text and values are included in geometry verification.
> - The audit does not produce noise by treating every DOM node as critical.
> - Known intentional truncation/scrolling is represented explicitly.
> - Add at least one regression fixture proving that clipped or obscured critical content is detected.

### BT-4 — Strengthen the shared geometry audit for clipping, occlusion, and off-screen content

**Prompt**

> Review the existing `tests/e2e/helpers/layoutAudit.ts` and its callers. Consolidate and strengthen the existing geometry checks rather than adding a second layout-audit implementation.
>
> Ensure the shared audit can detect, with actionable diagnostics:
>
> - Elements outside the effective viewport when they are expected to be visible.
> - Elements clipped by an ancestor that is not an explicitly permitted clipping/scrolling boundary.
> - Important content hidden behind a sibling, overlay, or fixed chrome when it should be interactable/visible.
> - Zero-sized or unexpectedly collapsed critical elements.
> - Interactive controls whose actual hit target is obscured or outside the usable viewport.
>
> Respect legitimate states: hidden tabs, closed drawers, off-screen carousel items, intentionally scrollable lists, modal backdrops, and controls below the fold inside an internal scroll region must not be falsely flagged. Use the existing application semantics and add explicit opt-outs only when necessary and documented.
>
> Improve diagnostics so failures identify the affected element, bounding box, viewport, clipping ancestor, and likely occluding element. Avoid a naive center-point-only test for large or multiline content; use appropriate visible-area sampling or another robust method.
>
> Add focused unit/helper tests for the geometry logic where feasible, plus browser regression fixtures for representative clipping and occlusion defects. Preserve existing checks and thresholds unless there is evidence they are incorrect.
>
> **Acceptance criteria**
>
> - One shared geometry audit powers app and, where practical, Storybook checks.
> - It catches representative clipping, off-screen, and occlusion regressions.
> - Intentional scrolling and hidden states remain valid.
> - Failure output is specific enough to guide a code fix.

### BT-5 — Replace synthetic interaction checks where real hit-testing matters

**Prompt**

> Search the Storybook and browser test suites for synthetic click dispatches (for example, direct `dispatchEvent('click')`) that are being used to claim that a user can interact with a control.
>
> Where the purpose of the test is to verify user-visible interaction, control placement, or hit-testing, replace synthetic dispatch with real Playwright locator actions such as `getByRole(...).click()` and appropriate keyboard actions. Prefer accessible role/name locators over brittle CSS selectors.
>
> Keep synthetic event dispatch only for tests that intentionally verify event-handler behavior independent of browser hit-testing, and document that distinction. Add assertions for the resulting visible state, not merely that a handler was invoked.
>
> Do not convert every unit test into a browser test. The change is specifically about tests that currently claim to verify a user interaction or reachable control.
>
> **Acceptance criteria**
>
> - Hit-testing-sensitive interaction tests use real browser input.
> - At least one obstructed/unreachable-control scenario is shown to fail where appropriate.
> - Component logic tests remain fast and focused.
> - Existing test coverage is preserved or improved.

---

## P1 — Build comprehensive component-level browser layout verification

### BT-6 — Establish a reusable Storybook component geometry test tier

**Prompt**

> Inspect the existing Storybook setup, its Playwright configuration, elemental stories, and current geometry tests. Extend the existing Storybook browser suite into the primary **component-level layout verification tier**. Do not boot the full PWA for these checks.
>
> Create or reuse a shared geometry assertion helper that can be called against an isolated Storybook story. It should support the contracts already established in the app layout audit: visible bounds, clipping, occlusion, critical content, touch targets, and permitted scroll regions.
>
> Define a deliberate coverage strategy for important elemental components and representative compositions. Start with components that appear in the core app UI and have meaningful layout risk; do not blindly run every possible assertion against every decorative story. Use Storybook tags, story metadata, or an explicit manifest if that fits the existing architecture. Make untested important stories visible in coverage reporting so the suite does not silently drift.
>
> Run the component geometry suite in a real browser at the primary phone reference viewport. Keep it independent from app state seeding, IndexedDB setup, navigation, and full user journeys.
>
> **Acceptance criteria**
>
> - Important component stories receive real-browser geometry checks.
> - Component geometry failures are isolated and fast to diagnose.
> - The suite does not require full-app E2E setup.
> - There is a discoverable list or report showing which important stories are covered.
> - Existing Storybook runtime and accessibility checks continue to run.

### BT-7 — Add component-specific contracts for the core design-system elements

**Prompt**

> Using the Storybook geometry tier, identify the core shared UI components and add explicit layout contracts appropriate to each type. Begin with buttons, tabs, badges/status indicators, progress meters, cards/panels, inputs, resource displays, and modal/sheet primitives where they exist.
>
> Examples of appropriate checks include:
>
> - Buttons: minimum touch target, label/icon alignment, text fit, and no unexpected width expansion.
> - Tabs/navigation: touch target, selected-state visibility, label fit, and intentional one-row or wrapping behavior.
> - Badges/status indicators: content containment, padding, and behavior with long labels.
> - Progress indicators: track containment, label visibility, and sensible behavior at boundary values.
> - Cards/panels: internal padding, child spacing, and no unintended sibling overlap.
> - Inputs: visible label, control dimensions, focus state, error/help text placement, and no collision with adjacent controls.
> - Resource/value displays: alignment and behavior with large values and long labels.
> - Modal/sheets: viewport containment, safe-area spacing, and visibility/reachability of primary actions.
>
> Prefer design-system tokens and semantic assertions over arbitrary per-story pixel constants. Do not force identical dimensions on components that intentionally have different variants. Include default, disabled, selected, error, and expanded states only where they materially affect layout.
>
> **Acceptance criteria**
>
> - Each selected component has a small, meaningful set of layout contracts.
> - Tests cover at least one content-stress case where relevant.
> - Contracts match documented component variants and design tokens.
> - Failures distinguish a component defect from a test assumption that is too strict.

### BT-8 — Enforce spacing, padding, and sibling relationship contracts

**Prompt**

> Add deterministic tests for the spacing problems that are not detected by simple visibility or clipping checks. Focus on important component groups and screen compositions rather than arbitrary pairs of DOM elements.
>
> First identify the repository's actual spacing, padding, gap, and sizing tokens. Then identify high-value groups such as HUD label/value pairs, card sections, button groups, navigation items, panel titles/content/CTAs, and modal sections.
>
> For each selected group, test the intended relationship using computed CSS properties and/or bounding-box relationships:
>
> - Required padding is present at the group boundary.
> - Intended gaps between related children meet the design-system rule.
> - Children do not overlap unless explicitly designed to do so.
> - Content does not collide with fixed chrome or neighboring panels.
> - The layout remains valid when text wraps or values grow.
>
> Use a marker such as `data-ux-layout-group` only if it provides a maintainable way to identify groups. Avoid asserting every raw pixel gap on the page; test the layout contract and token usage. Where a component is supposed to use a token, prefer verifying that token rather than duplicating its current numeric value in many tests.
>
> **Acceptance criteria**
>
> - Key compositions have explicit spacing and non-overlap assertions.
> - Tests catch representative too-small-gap and overlap regressions.
> - The implementation avoids brittle whole-page DOM heuristics.
> - Intentional compact/overlapping designs are documented and narrowly exempted.

### BT-9 — Introduce adversarial content fixtures for component layouts

**Prompt**

> Create reusable adversarial content fixtures for layout-sensitive components and Storybook compositions. The aim is to reveal defects that normal short sample content hides.
>
> Cover appropriate combinations of:
>
> - Longest realistic labels and localized/expanded wording where supported.
> - Large resource counts, long numeric values, and boundary values.
> - Multiline status, warning, and error messages.
> - Empty, minimally populated, and fully populated lists/panels.
> - Long button labels and icon-plus-text combinations.
> - Increased text size or other supported accessibility text settings.
>
> Add the fixtures to representative stories and geometry tests. Prefer realistic stress data over nonsensical strings, but include one deliberately extreme case where it helps establish a robust boundary. Ensure intentional ellipsis, wrapping, and internal scrolling are specified by the component contract.
>
> Do not create a combinatorial explosion across all values and states. Select cases based on risk and reuse fixtures across components.
>
> **Acceptance criteria**
>
> - High-risk components are tested with adversarial content.
> - Fixtures are reusable and understandable.
> - Tests catch at least one regression that normal story content would miss.
> - The suite remains bounded in runtime.

### BT-10 — Add a targeted viewport matrix with short-height coverage

**Prompt**

> Review the supported device/viewport policy and current Playwright projects. Add a small, risk-based viewport matrix aimed at mobile layout defects, especially vertical space pressure.
>
> Retain the existing primary iPhone-oriented reference viewport. Add a narrower phone width and, importantly, a short-height phone viewport representative of constrained devices. Use actual project support requirements to choose dimensions; document why they were selected rather than assuming a device name guarantees exact browser dimensions.
>
> Run the component Storybook geometry tier across the primary viewport and the most useful constrained viewport(s). Run app-level geometry checks across a smaller representative subset of high-risk states instead of multiplying every phase/state/browser combination.
>
> Include checks for horizontal overflow, vertical chrome collisions, content fit, internal scroll behavior, and touch target reachability. Avoid testing a large matrix where the additional combinations provide little independent coverage.
>
> **Acceptance criteria**
>
> - A short-height layout regression is caught.
> - Narrow-width behavior is verified.
> - Existing baseline viewport behavior remains covered.
> - Runtime growth is measured and bounded.
> - The selected viewport matrix is documented.

### BT-11 — Formalize app-shell geometry, safe-area, and scroll-region contracts

**Prompt**

> Inspect the app-shell components and CSS. Formalize the intended three-region mobile structure: top chrome, a constrained content region, and bottom chrome. Make the smallest production changes needed to ensure the layout can satisfy the contract, and add Playwright assertions for it.
>
> Verify that:
>
> - Top and bottom chrome remain in their designated positions.
> - The main content region receives only the remaining available space.
> - The document remains non-scrollable on the phone layout.
> - Only explicitly designated content regions scroll.
> - Grid/flex children can shrink instead of forcing their parent beyond the viewport (investigate `min-height: 0`, `min-width: 0`, and `minmax(0, 1fr)` where appropriate).
> - Safe-area insets are applied to the correct chrome/content boundaries.
> - Resizing between supported viewport heights does not introduce gaps, overlap, or accidental scrollbars.
>
> Evaluate the existing use of `100vh`, `100dvh`, fixed positioning, grid, and flex. Do not blindly replace CSS values: account for browser support, PWA display mode, and current app behavior. Use CSS environment variables such as safe-area insets where appropriate, with a sensible fallback.
>
> Add explicit markers or semantics for fixed chrome and intentional scroll regions if needed. Ensure the markers reflect real application behavior, not merely test expectations.
>
> **Acceptance criteria**
>
> - The shell has a documented and tested layout contract.
> - Top/bottom chrome and the main content region behave predictably across the selected viewports.
> - Intentional internal scroll areas work while body/document scrolling remains disabled.
> - Any production CSS change is covered by a regression test.

---

## P2 — Add visual regression and efficient adversarial review

### BT-12 — Add a small, stable set of visual screenshot regression baselines

**Prompt**

> Review the current policy and configuration for visual/pixel snapshots. Add a deliberately small screenshot regression suite for high-value compositions where geometry assertions alone cannot detect visual misalignment, poor hierarchy, or unintended whitespace changes.
>
> Start with a bounded canonical set drawn from existing app screens/stories:
>
> 1. Main screen in its normal state.
> 2. Main screen with a representative drawer or overlay open.
> 3. A data-heavy panel or resource display.
> 4. A modal or bottom sheet.
> 5. Chat with the keyboard-visible layout, if supported by the current UI and test environment.
>
> Use Playwright screenshot assertions and the repository's existing browser/OS environment. Ensure fonts, animations, transitions, dynamic content, and data fixtures are deterministic. Mask only genuinely nondeterministic regions and document each mask. Do not mask layout regions simply to avoid failures.
>
> Screenshot checks supplement—not replace—explainable geometry and accessibility assertions. Do not create snapshots for every component/state/viewport. Establish a review process in which a baseline changes only when the visual change is intentional and understood.
>
> **Acceptance criteria**
>
> - A small set of canonical screenshots detects meaningful visual regressions.
> - Baselines are generated and compared in a stable environment.
> - Dynamic content is controlled or narrowly masked.
> - Baseline updates require explicit review and are not automatic on failure.

### BT-13 — Add a bounded adversarial AI UX review for meaningful UI changes

**Prompt**

> Design a budget-conscious, optional-or-required-by-label **adversarial UX review** step for UI-changing PRs. It must complement deterministic tests, not replace them or become the sole pass/fail authority.
>
> The reviewer should receive only the relevant changed files, the Visual UX Contract, a short list of affected Storybook stories/app states, and selected screenshots produced by CI. It should not re-read the entire repository or perform broad open-ended analysis on every commit.
>
> Use a fixed review rubric:
>
> - Is any important content clipped, obscured, or outside the usable screen?
> - Is spacing/padding inconsistent with nearby components or design tokens?
> - Are labels and values aligned and readable?
> - Is the visual hierarchy clear and intentional?
> - Are touch targets crowded or hard to reach?
> - Does the layout remain coherent with long labels, large values, error messages, and constrained height?
> - Are top and bottom app chrome stable?
>
> Require each finding to identify the story/screen, the specific region, the observed issue, severity, and evidence. The reviewer must distinguish confirmed defects from subjective suggestions and must not invent a defect when the screenshot does not establish one.
>
> Make the process token-conscious: run at most one bounded review for a meaningful UI PR or selected changed stories; avoid multi-agent debate and repeated whole-repo analysis. If the repo has no suitable secure CI integration, add the prompt/template and documented manual invocation rather than introducing a fragile service or exposing credentials.
>
> **Acceptance criteria**
>
> - The review consumes a bounded, relevant evidence package.
> - Output is structured and actionable.
> - Deterministic CI tests remain the authoritative gate.
> - The review can be skipped for non-UI changes without wasting tokens.
> - No secrets or private repository content are sent to an unapproved external service.

### BT-14 — Add a lightweight visual-review evidence bundle for PRs

**Prompt**

> Improve the PR feedback loop for layout defects by making the relevant browser evidence easy to inspect. Reuse existing CI artifact upload mechanisms.
>
> For failed component or app geometry tests, retain the useful Playwright artifacts already supported by the repo (for example, trace, screenshot, and test report) and make the failure identify the related story/screen/state. For the bounded screenshot suite, publish the before/after or actual/expected evidence as CI artifacts when available.
>
> Keep artifacts scoped to relevant failures or selected canonical visual tests so CI storage and review noise remain manageable. Do not upload sensitive local data, secrets, or unnecessary full browser profiles. Add a short PR summary or job output explaining where the evidence is available.
>
> **Acceptance criteria**
>
> - A reviewer can locate the screenshot/trace for a layout failure without reproducing it locally.
> - Artifacts map to the failing test and viewport/state.
> - Upload volume and retention are bounded.
> - Artifact collection does not turn passing tests into significantly slower jobs.

---

## P3 — Optimize CI gates and close platform-specific gaps

### BT-15 — Organize CI into fast PR gates and broader scheduled coverage

**Prompt**

> Review all GitHub Actions workflows, Playwright projects, test scripts, sharding, and current runtimes. Propose and implement a risk-based CI schedule that provides fast feedback on each PR while preserving broad regression coverage.
>
> Target structure:
>
> **On every relevant PR**
>
> - Existing lint, typecheck, unit, and component behavior tests.
> - Storybook runtime/accessibility checks as currently required.
> - Component geometry checks in a real browser at the primary phone viewport.
> - Relevant document/app-shell geometry checks.
> - A small number of critical app journeys.
>
> **On UI-changing PRs**
>
> - Add constrained viewport/short-height geometry coverage for affected components and high-risk app states.
> - Run the selected screenshot baselines.
> - Invoke the bounded adversarial UX review only where a safe, approved integration exists.
>
> **Nightly or scheduled**
>
> - Broader Chromium and WebKit coverage.
> - Expanded viewport/state matrix.
> - Full screenshot and geometry regression set.
> - Longer journeys and additional stress combinations.
>
> Choose browser allocation based on the iOS target: retain WebKit as a key signal for iOS-oriented layout, but preserve Chromium coverage for cross-engine regressions. Do not assume WebKit on desktop is identical to Mobile Safari. Avoid running every test in every browser/viewport combination on every PR.
>
> Measure current and proposed runtimes before changing required gates. Preserve CI sharding where it helps. Do not silently make tests non-blocking or remove existing coverage to meet a time target.
>
> **Acceptance criteria**
>
> - The required PR checks give fast feedback on common UI regressions.
> - Broader browser/viewport coverage still runs on a predictable schedule.
> - WebKit and Chromium each have a clear role.
> - Runtime and coverage trade-offs are documented.
> - Required branch protections remain effective.

### BT-16 — Verify that the tested build is the exact build deployed

**Prompt**

> Trace the current build, artifact, E2E test, and deployment workflows. Verify whether deployment uses the exact PWA artifact that passed CI browser tests, or rebuilds the application after testing.
>
> Where practical, change the pipeline so the build artifact tested by Playwright is the same immutable artifact promoted to deployment. Preserve provenance and make the relationship visible in workflow outputs. If environment-specific configuration requires a later packaging step, separate that step from recompiling application code and document the distinction.
>
> Ensure deployment is blocked when required build, unit, component geometry, app geometry, accessibility, or critical journey gates fail. Keep rollback behavior and deployment permissions intact. Do not weaken branch protection or create a path that bypasses required checks.
>
> **Acceptance criteria**
>
> - The deployed artifact is traceably identical to the artifact that passed the required tests, to the extent supported by the deployment platform.
> - No post-test rebuild can introduce untested application code.
> - Required checks are enforced before promotion.
> - Artifact provenance and failure behavior are documented.

### BT-17 — Add automated real-iOS-device smoke coverage for platform-specific behavior

**Prompt**

> Assess which remaining layout risks cannot be represented reliably by the current desktop Playwright/WebKit setup, especially installed-PWA behavior, Mobile Safari visual viewport changes, the on-screen keyboard, safe-area insets, and touch behavior.
>
> Recommend and, if the repository's existing infrastructure and budget support it, implement a minimal automated real-iOS-device smoke suite. Keep it intentionally small and focused on platform-specific risks rather than duplicating the full Playwright suite.
>
> Prioritize:
>
> - Launching the PWA in its supported iOS mode.
> - Confirming top/bottom chrome respects safe areas.
> - Opening and closing the keyboard on the chat/input screen.
> - Verifying the visible content area and bottom controls respond correctly to keyboard appearance/dismissal.
> - Confirming primary controls remain tappable and the document does not unexpectedly scroll.
>
> Compare available device/cloud automation options, required credentials, cost, maintenance, and whether the project can run them reliably. Do not add a paid provider or commit credentials without explicit project approval. If automated device access is not currently affordable, document a concrete future integration point and retain deterministic simulated-viewport tests in CI.
>
> **Acceptance criteria**
>
> - The repo has a clear documented position on what desktop WebKit can and cannot validate for iOS.
> - Any implemented device suite is small, reliable, and focused on real platform gaps.
> - No credentials or paid-service dependencies are introduced without approval.

---

## Suggested PR sequence and stop points

Implement in numerical order. The sequence is intentionally incremental:

| Stage             | PRs            | Outcome                                                                                                                         |
| ----------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Foundation        | BT-1 to BT-5   | Clear visual rules, document overflow detection, critical-content coverage, stronger geometry audit, real hit-testing           |
| Component tier    | BT-6 to BT-11  | Isolated browser component tests, component contracts, spacing assertions, stress fixtures, viewport matrix, app-shell contract |
| Visual review     | BT-12 to BT-14 | Selective screenshot regression, bounded adversarial review, useful CI evidence                                                 |
| Release assurance | BT-15 to BT-17 | Efficient CI matrix, tested-artifact promotion, optional real-iOS smoke coverage                                                |

**Recommended early stopping point:** after BT-11, the repository should have a materially stronger deterministic layout-testing system. BT-12 through BT-14 add visual and review signals. BT-15 and BT-16 harden delivery. BT-17 is a later investment dependent on device-testing budget and infrastructure.

## Definition of done for the overall program

The testing improvement program is complete when:

- The Visual UX Contract is part of normal AI implementation guidance.
- The document cannot silently acquire horizontal or vertical scrolling on supported phone layouts.
- Critical text and values are included in browser geometry audits.
- Component-level geometry tests run against isolated Storybook stories in a real browser.
- Key components and compositions have explicit clipping, spacing, overlap, and touch-target contracts.
- Constrained viewport and adversarial content cases are covered.
- App shell, safe area, internal scroll regions, and keyboard-sensitive states have appropriate tests.
- A small, stable set of screenshot baselines catches visual changes not covered by geometry assertions.
- AI UX review, if used, is bounded and supplementary.
- CI provides fast PR feedback and broader scheduled coverage without removing meaningful gates.
- The artifact deployed is the artifact that passed required validation.
- Remaining unautomated iOS-specific risks are explicitly documented rather than assumed to be covered.

**Quality objective:** zero known, covered regressions deployed—not an unsupported promise that any automated test suite can guarantee zero defects.

## Future work

Out-of-scope items noticed while implementing BT-1…BT-6, recorded for consideration (none are required by those BT items):

- **Stale-server hijack in local Playwright runs.** `reuseExistingServer: !CI` happily reuses a preview/Storybook server from another worktree squatting on 4173/6006, silently testing a foreign build (observed: a UAT failure caused by another checkout's server; the `E2E_PORT`/`STORYBOOK_PORT` knobs are the workaround). Consider failing fast when the port is already bound by a foreign server, or verifying a served-build marker before running.
- **Local `npm run verify` test-gate flakes.** On the dev machine the full Vitest run intermittently times out (`App.wipToggle` at 5s, engine property tests at 30s under parallel load); the same files pass narrowly every time and CI is unaffected. Consider longer per-file timeouts for the heavy App jsdom tests, local sharding, or fewer workers locally.
- **HUD title-row crowding at 390px.** BT-4 hid the route synopsis while a leg chip shows because title + chip + menu squeezed it to 0px. Longest-realistic system names under the same row (title “Traveling X → Y”, leg chip, menu) deserve adversarial fixtures (see BT-9) and possibly a designed degradation (truncate title vs hide synopsis).
- **`getByText(...).first()` brittleness.** Assertions that grab the first text match can silently bind to an intentionally hidden element (UAT 4B hit this via the BT-4-hidden synopsis). Audit remaining `.first()` text assertions for hidden-element matches (e.g. `hidden sm:` chips).
- **Diff coverage only counts `src/**`.** Changes under `scripts/guards/**` and `tests/e2e/**` report 0/0 changed executable lines (the guard suite is unit-tested, but nothing enforces it). Consider extending diff-coverage accounting or explicitly accepting the exemption.
- **Duplicated page-side helper.** `describe()` exists in both `collectViolations` and `collectCriticalTextViolations` because `page.evaluate` serializes only the passed function. If lint budgets tighten further, compose the page functions from shared source strings rather than duplicating logic.
- **Broken doc reference.** ESLint messages point at `docs/e2e-testing-guide.md`, which does not exist; the port knobs (`E2E_PORT`, `STORYBOOK_PORT`) are documented only in config comments. Consider creating that guide or fixing the references.
- **BT-12 vs. current policy.** BT-12 proposes screenshot baselines, but `CLAUDE.md` currently mandates “No pixel-snapshot tests (`toHaveScreenshot()`)”. Reconcile explicitly when BT-12 is picked up (bounded canonical set vs. blanket ban).
- **ModalSheet `01_StandardModal` story does not render a ModalSheet.** BT-7 found that story draws its own body/buttons; the BT-6 manifest still keys it, and the real dialog variant is covered via the `03_Alert` story. Rewrite `_01` to render an actual standard-variant `ModalSheet` (or rename it honestly) when next touching that file.
