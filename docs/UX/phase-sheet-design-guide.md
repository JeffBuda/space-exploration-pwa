# Phase sheet design guide

How a phase sheet (the bottom sheet over the live Star Map) is laid out on a phone, with the orbit
sheet and its mining colony card as the worked example. Written to be pasted into the Living Design
& Architecture Bible as the "Phase sheets" section.

## Rules

1. **A phone shows the task and its controls without scrolling.** Budget: 393×852 and 360×640. Anything
   the player must read or press to finish the task sits above the fold; reference material goes
   behind an info button (see "Progressive disclosure").
2. **One primary button per screen.** The pinned dock holds it, and it is the last button in the
   dock. Every other button is `secondary`, `outline` or `ghost`. The orbit sheet's primary is
   _Tap to accelerate_ while a colony is building, and otherwise Scan or Land.
3. **The dock is navigation; the body is the task.** Back, Scan and Land live in the dock. A card
   in the body owns the task (the colony offer, the build, the running colony). A task button
   inside the body is `secondary` because the dock already holds the primary.
4. **Give the sheet the height it needs.** `PhaseSheet size="tall"` rises to just under the HUD
   (`max-h-[calc(100%-0.5rem)]`); the default `standard` stops at 88% of the stage. Use `tall` when
   the body is a hero plus a task card. On desktop (`xl`) both sizes are a side panel.
5. **Keep the art, shrink it.** A body or object keeps its visual interest as a banner, not a square
   that pushes the controls down.
6. **Help follows the screen.** The Help? modal text reflects what the player is doing on the
   screen, not just which screen it is.

## Building blocks

| Component                                     | File                                         | Use it for                                                                  |
| --------------------------------------------- | -------------------------------------------- | --------------------------------------------------------------------------- |
| `PhaseSheet` (`size`)                         | `src/components/layout/PhaseSheet.tsx`       | Every phase's sheet; `tall` for hero + task screens                         |
| `ActionDockGrid`, `DockBack`, `DockFullWidth` | `src/components/elements/ActionDockGrid.tsx` | The pinned dock; `DockFullWidth` spans both columns on its own row          |
| `HeroBanner`                                  | `src/components/elements/HeroBanner.tsx`     | A title and chips beside art, height `clamp(5.5rem, 15dvh, 9rem)`           |
| `StatTiles`                                   | `src/components/elements/StatTiles.tsx`      | 1–4 compact label/value tiles; the same `Fact` type as `FactList`           |
| `ProgressMeter` (`valueLabel`)                | `src/components/elements/ProgressMeter.tsx`  | A bar whose header shows a time or count in place of a percentage           |
| `SpeedUpButton`                               | `src/components/elements/SpeedUpButton.tsx`  | The dock's tap-to-accelerate primary                                        |
| `ColonyGuideButton`                           | `src/components/screens/ColonyCards.tsx`     | The 44px info button that opens a long-form guide without adding row height |
| `ModalSheet` (`adaptive`)                     | `src/components/elements/ModalSheet.tsx`     | The guide, status and confirm dialogs                                       |

Use the elemental components rather than raw markup; add a story under `src/stories/` for any new
one. `OrbitingSheet.stories.tsx` shows the whole composition in every colony state, and
`tests/e2e/orbit-colony-layout.spec.ts` asserts the geometry (see "How it is tested").

## Progressive disclosure

The card says what the player needs in one glance (what it is, what it costs, the one button). The
info button opens a `ModalSheet` with the long form: the idea, the tiers, how it serves victory,
and where the proceeds appear. Do not put that text in the body. The Help? modal gives the same
facts in under 90 words, and the guide sheet is where the numbers live.

## Worked example: orbit sheet and mining colony

Layout, top to bottom:

1. `HeroBanner`: body name, moon count chip, `Colony active · N%` chip, the body art on the right.
2. One colony card, by state:
   - **Offer**: "Mining colony", info button, "Hourly Credits toward your Codex. 500 CR upfront.",
     a secondary _Establish Colony_ button. With a criterion unmet the button opens the criteria
     list instead of building.
   - **Building**: tier held, a progress bar of the next tier (header shows the time left),
     `StatTiles` with the hourly pay now and at the next tier, and a hint on finishing. A ghost
     _Status ›_ button opens Colony Status.
   - **Active**: one success row, `7% share · 56 CR/hr · 1,234 CR earned`, that opens Colony Status.
3. The element list, hidden while a build is under way so the card and dock fit.
4. Dock: Back (outline) and Scan or Land (secondary while building), then _Tap to accelerate_ as
   the one primary, full width, during a build.

Finishing a colony stays behind Colony Status on purpose: it ends the build and fixes the share, so
it takes a second tap.

### The colony mechanic (what the guide and Help say)

- **Cost and income.** 500 CR once, no upkeep. The colony pays a profit share of the elements mined
  on the body as Credits every hour: 4 element units an hour at the average element price times the
  share. It builds and pays while the app is closed.
- **Tiers.** The share rises one whole percent at a time, from 1% to 25%. Tier 1 takes 10 minutes
  and each tier takes 2× as long as the one before. Tap to accelerate speeds the build. A build
  runs only while the ship orbits its body. The moment the ship leaves that state (back to the
  system, a landing, a scan run), the colony is done and locks in the whole percent earned; progress
  toward the next percent counts for nothing, and leaving before 1% loses the build. From 1% the
  player may also finish from Colony Status to lock in the share without leaving.
- **Victory.** The player wins by logging all 118 elements. Colony income is paid first each hour,
  so it keeps Credits above the bankruptcy line, and it pays for the probes that find elements.
- **Where the proceeds show.** Comms, then the Financials tab, lists each finished colony
  ("Mining colonies") with its share, hourly pay and total profit. Comms, then the Log filtered to
  Financial, shows every payout. Colony Status shows the same totals for one colony.
- All numbers come from `COLONY_CONSTANTS` and the engine's `tierTimeSeconds` and
  `colonyPayoutAtTier`; copy reads them, it does not restate them.

### Help? copy

`resolveScreenHelp` takes the colony state (`none`, `establishing`, `active`) and returns a variant
of the Orbiting Body entry (`ORBITING_BODY_HELP_BY_COLONY` in `src/lib/screenHelpContent.ts`). All
three share one id, so "understood" tracking counts the screen once. Each entry is under 90 words,
names no internal identifier and does not repeat its title.

## How it is tested

- Unit: `HeroBanner`, `StatTiles`, `ProgressMeter`, `PhaseSheet` (`data-size`), `ActionDockGrid`,
  the colony cards and the dock, `colonyGuideView`, and the Help variants.
- Geometry (Playwright, `chromium-app-ci` and `webkit-app-ci`): at 393×852 and 360×640 the sheet and
  dock sit inside the viewport, the colony controls are visible without scrolling, exactly one
  primary (`bg-primary`) button is on screen, and the building body does not scroll. The offer
  state's no-scroll check runs on 393×852 only, because the element list varies in length.
- No pixel snapshots.

## Reuse checklist for the next sheet

1. Name the one primary and put it last in the dock.
2. Put the task in a card, and navigation in the dock.
3. Use `size="tall"` when the sheet is a hero plus a card.
4. Check 393×852 and 360×640 with `OrbitingSheet.stories.tsx` as the pattern.
5. Put long-form explanation behind an info button and a `ModalSheet`.
6. Make the Help? text change with the state the player is in.
