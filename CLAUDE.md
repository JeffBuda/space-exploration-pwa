# Agent Instructions — Space Exploration PWA

## Code Quality Principles

All code MUST adhere to these principles:

### SOLID

- **Single Responsibility**: Each component, hook, function, or class does one thing. Split large components into smaller, focused ones.
- **Open/Closed**: Extend behavior via composition/new code, not by modifying existing working code.
- **Liskov Substitution**: Subtypes must be substitutable for their base types; prefer interfaces over concrete types.
- **Interface Segregation**: Many small, specific interfaces > one large interface. Props/state split by consumer needs.
- **Dependency Inversion**: Depend on abstractions (interfaces, hooks), not concretions. Inject dependencies via props/context.

### DRY (Don't Repeat Yourself)

- Extract repeated logic into shared hooks, utilities, or components.
- Avoid copy-pasted JSX/CSS/className patterns — create reusable UI primitives.
- Centralize constants, type definitions, and configuration in `src/lib/`.

### Small Single-Purpose Components

- Components render one conceptual UI piece. Target ≤ 60 lines per component function.
- Prefer many small components over few large ones.
- Co-locate related small components in the same file/directory.
- Use `src/components/ui/` for shared primitives (Button, Drawer, etc.).
- Use `src/components/` feature folders for domain-specific components.

### Elemental UI Composition (MANDATORY)

**All screen-level and game components MUST be composed from the elemental UI components in `src/components/elements/`, not raw HTML elements or ad-hoc Tailwind styling.**

The elemental components are the design system's building blocks:

- `ActionButton` — every button (variants: default/secondary/destructive/outline/ghost/icon).
- `StatusBadge` — every status, count, tier, or label chip.
- `InputControls` — Stepper, ToggleSwitch, PillGroup, SearchField for form/input needs.
- `DropdownAndMenu` — select dropdowns and overflow/action menus.
- `Tabs` — tab navigation (elemental `ElementalTabs`).
- `Drawer` / `DrawerInTab` — bottom sheets (Vaul).
- `ProgressMeter` — every progress/meter bar.
- `ModalSheet` — modals, dialogs, and confirmation sheets.
- `CadenceClickerButton` — cadence-scaling tap interactions.

**Rules:**

- Do **NOT** use raw `<button>`, `<select>`, `<input>`, or hand-rolled progress/status/badge markup when an elemental component exists.
- Do **NOT** re-implement button variants, status tones, or progress bars inline with bespoke Tailwind class sets.
- Compose screen components by importing from `@/components/elements/*`. Screen components should be mostly composition; domain-specific logic stays in hooks/lib.
- Use semantic CSS variables (`hsl(var(--primary))`, `var(--sat)`, etc.) and the Tailwind tokens defined in `tailwind.config.js` — never hardcode colors or inject `<style>` tags.
- When a new UI primitive is needed, add it to `src/components/elements/` (or `src/components/ui/` as its shadcn base) and write a Storybook story before using it in screens.

### Enforced Budgets (ESLint)

- Shared UI primitives (`src/components/**`): ≤ 60 lines / complexity ≤ 10 / depth ≤ 4 per function.
- App & lib functions (excluding stories): ≤ 200 lines / complexity ≤ 20 / depth ≤ 5 per function.
- Storybook demo files: ≤ 400 lines / complexity ≤ 30 / depth ≤ 6 (refactor demos toward shared patterns).
- No `any`, no duplicate imports, no unstable nested components, required `jsx-key`.

## Mandatory Pre-Completion Checklist

Before declaring work complete, **every agent MUST run** and pass:

```bash
npm run lint      # ESLint (must exit 0, no errors)
npm run format    # Prettier (must exit 0, no changes)
npm run typecheck # TypeScript (must exit 0, no errors)
npm run knip      # Unused files/exports/types/deps (must exit 0)
```

- Fix all lint errors and formatting issues before finishing.
- CI/CD (`.github/workflows/ci.yml`) runs these exact checks on every PR to `main` — a failing check blocks merge.
- If you modify code, run the checklist locally first.

## Project Structure Reference

```
src/
├── components/
│   ├── ui/           # Shared primitives (Button, Drawer, etc.) — small, single-purpose
│   └── game/         # Game feature components (TopHudBar, CargoHoldList) — small, presentational
├── hooks/
│   ├── useGame.ts        # React binding for pure game state (useReducer + bound actions)
│   └── useCadenceClicker.ts # Shared cadence-scaling clicker hook for demos
├── lib/
│   ├── elements.ts       # Periodic table data (constants only)
│   ├── game.ts           # Pure game logic (types, constants, pure functions)
│   ├── gameState.ts      # Pure state shape + reducer + selectors (no React)
│   └── utils.ts          # Shared utilities (cn, etc.)
├── stories/              # Storybook stories (isolated component demos)
├── App.tsx               # Thin shell — wires useGame hook + composes components
└── main.tsx              # Entry point
```

## Adding New Components

1. Create small, single-purpose components in `src/components/ui/` or feature folder.
2. Export from the component file; import where needed.
3. Write a Storybook story in `src/stories/<feature>/ComponentName.stories.tsx`.
4. Run the pre-completion checklist.

## TypeScript Standards

- Strict mode enabled (`tsconfig.json`).
- No `any` — use proper types, generics, or `unknown`.
- Prefer `interface` for object shapes; `type` for unions/primitives.
- Use `readonly` for immutable data structures.

## PR Workflow Instructions

**Every agent MUST follow these rules when creating/managing PRs:**

1. **Invoke `pr-audit-handoff` before review** — whenever opening a PR, preparing a handoff, or finishing a feature/bugfix task for review, invoke and follow the `pr-audit-handoff` skill (`.claude/skills/pr-audit-handoff/SKILL.md`, mirrored at `.agents/skills/pr-audit-handoff/SKILL.md`) before concluding the turn, and include the resulting Principal Dev Audit Bundle as the last substantive section of the PR description.

2. **Always create PRs as Draft** — never open a PR as "ready for review" by default. Use `gh pr create --draft` or the equivalent API call.
   - **On successful completion of any work, always create a Draft PR** (after the pre-completion checklist passes and `pr-audit-handoff` has run). Do not stop at a local commit or ask whether to open one; if a PR for the branch already exists, push to it instead.

3. **Never merge PRs without explicit user approval** — after all checks pass, wait for the user to say "merge" or "proceed" before merging. Do not auto-merge.

4. **Structure every PR description as: natural-language summary → audit bundle (last).** After completing implementation work:
   - Open with a natural-language summary of what changed in the PR.
   - Then invoke the `pr-audit-handoff` skill and append its entire output (the Principal Dev Handoff Bundle in the exact format specified by that skill). The audit bundle **must be the last substantive section** in the PR description so the Principal Dev (Hydrogen) can cross-check against the Living Design & Architecture Bible via the GitHub app without hunting past unrelated text.
   - The audit bundle must include:
     - Verification Gate Results (`tsc`, `vitest`, `build`, Anti-Slop Audit)
     - Changed & Created Files (`git diff --stat`)
     - Engine & Type Diffs (verbatim diffs for `src/engine/` and `src/types/`)
     - UI / Component Summary (files touched, state consumed, actions dispatched, intentional omissions)

5. **Generate and manage screenshots for every PR using Playwright.** Before creating or updating a PR, capture screenshots of every screen affected by the change so the reviewer can verify visual behavior without running the app:
   - Build the app: `npm run build`
   - Serve it locally: `npm run preview -- --port 4173` (keep running in the background)
   - Launch Playwright against `http://localhost:4173/space-exploration-pwa/` using the iPhone 14 device profile (390×844) defined in `playwright.config.ts`
   - Navigate to each affected screen. Use the `seedGameRun` helper from `tests/e2e/helpers/seedIndexedDb.ts` to land directly in specific `gamePhase` states (e.g. `STAR_SYSTEM_HUB`, `IN_TRANSIT`, `SPACEPORT_WELCOME`, `LANDED_MINING`)
   - Capture a full-page screenshot of each affected screen and save to `screenshots/<branch-name>/<screen-name>.png` (e.g. `screenshots/fix/hud-screen-name/system-hub.png`)
   - **Attach** every screenshot to the PR — paste into the GitHub.com PR editor after creation
   - **Delete** screenshots from previous versions of the PR that are no longer relevant
   - **Update** any screenshot whose rendered output changed since the last PR version
   - Stop the preview server when done

   Screenshots must show the HUD bar screen name clearly so the Principal Dev can verify the fix against the issue.
