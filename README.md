# Space Exploration PWA

**Fill the periodic table.** Chart a hand-made galaxy, mine its worlds, and discover all **118 elements**. It is a pocket-sized space game you play in 1–3 minute check-ins, and it keeps mining while you are away.

- **▶ Play the game (GitHub Pages):** [jeffbuda.github.io/space-exploration-pwa](https://jeffbuda.github.io/space-exploration-pwa/). It runs in any browser, and you can add it to your Home Screen.
- **📚 Storybook (GitHub Pages):** [jeffbuda.github.io/space-exploration-pwa/storybook](https://jeffbuda.github.io/space-exploration-pwa/storybook/). Every screen, component and minigame state, in isolation.
- **🔀 Versions:** [jeffbuda.github.io/space-exploration-pwa/versions](https://jeffbuda.github.io/space-exploration-pwa/versions/). The links above follow the newest release; this page also lists the unreleased `main` build and older releases, each with its own Storybook, PyBot IDE and docs. See [versioned hosting](docs/versioned-hosting.md).

- **📝 Releases:** [RELEASES.md](RELEASES.md). The key features that are new in each release.

[Architecture](#architecture) · [AI-first development](#ai-first-development) · [CI pipeline](#the-ci-pipeline)

<p align="center">
  <img src="docs/readme/desktop-system-hub.webp" alt="Desktop command deck late in a run: the whole 54-system sector charted on the left, the current system's orbit view and cargo drawer on the right" width="100%" />
</p>
<p align="center"><sub>Late game on desktop: all 54 systems charted and 101 of 118 elements found.</sub></p>

It installs as a PWA (add it to your Home Screen), works offline, and saves to IndexedDB on your device. There is no account and no server.

## The game

**Genre:** an idle / incremental exploration game with a collection goal. Think "slow-burn trade-and-explore sim" more than "twitchy arcade". Your ship regenerates energy from the sun, long actions (warps, scans, mining) run on timers, and you tap in every few minutes to make the next decision. Tapping can speed a timer up, but it is never required.

**The premise:** a hand-made galaxy is generated from a seed. Every body hides a few elements. The Codex wants all 118. Victory is the last element, and then **Endless mode** keeps the sector open.

### The loop

1. **Scan** a world to see which elements hide on it.
2. **Mine** it. Extraction runs on a cycle, rarer elements take longer, and each new element lands in your Codex.
3. **Trade** at spaceports. Every port has a market with a bid and an ask. Buy probes, or sell your haul.
4. **Take contracts** on the Job Board: passenger runs and supply deliveries, up to four at once, each with its own deadline. Payouts fund the next jump.
5. **Warp** along hyperlanes to new systems. A System Scan reveals the lanes out of a system, so the fog of war lifts one hop at a time.

### The hazards

- **Pirates** hold some hyperlanes. When they ambush you, you play the **Signal Jammer** minigame: match the red carrier's frequency and amplitude (wave height) before the meter runs out, or roll a d100 and risk a toll on your most valuable cargo.
- **Unsafe worlds** need a manual descent. You fly the **Mining Probe Lander** minigame onto a flat pad within the speed limits, or crash and limp back to orbit.
- **Energy** is the budget for everything. Plan a route that you can afford, because the sun recharges you slowly.
- **Unmanned probes** fly a lane on their own, chart it for you, and retire when they run out of range.

### Built for short sessions

The game is built around a **1–3 minute check-in rhythm**. When you close the tab, the engine resolves the time you were gone in one deterministic pass: arrivals, mining, solar recharge, contract deadlines, and probe flights. Come back to a "Welcome back" summary.

### An accessible second front end

**StarBot** is the Ship Co-Pilot, a chat panel that talks to the same engine. The goal is that a player can win the whole game with StarBot alone, with text or voice, using a screen reader, Dictation, Voice Control, or a keyboard. See the [implementation punchlist](docs/implementation-punchlist.md) (StarBot items P-02, P-11, P-16, P-17) and the [list of every command StarBot understands](docs/starbot/COMMANDS.md).

## On your phone

The game is designed phone-first (390×844 is the reference viewport). The bottom bar holds **Here / Map / Hold / Missions / Comms**, and the HUD always shows credits, energy, and your Codex count.

<table>
  <tr>
    <td align="center" valign="top"><img src="docs/readme/mobile-mission-brief.webp" alt="Mission brief on first launch: fill the periodic table, three-step loop, Begin mission button" width="190" /><br /><sub><b>Mission brief</b><br />First launch</sub></td>
    <td align="center" valign="top"><img src="docs/readme/mobile-system-hub.webp" alt="System hub showing an orbit view of the Godel system with planets, moons and element hints" width="190" /><br /><sub><b>System hub</b><br />Orbits and hints</sub></td>
    <td align="center" valign="top"><img src="docs/readme/mobile-mining.webp" alt="Mining a rare element on Sol b with an extraction cycle meter" width="190" /><br /><sub><b>Mining</b><br />Pick an element</sub></td>
    <td align="center" valign="top"><img src="docs/readme/mobile-market.webp" alt="Spaceport market with bid, ask, buy and sell controls per element" width="190" /><br /><sub><b>Market</b><br />Bid, ask, trade</sub></td>
    <td align="center" valign="top"><img src="docs/readme/mobile-star-chart.webp" alt="Star chart drawer with a densely charted late-game sector" width="190" /><br /><sub><b>Star chart</b><br />Late-game sector</sub></td>
  </tr>
</table>

## Arcade minigames

Pirates and unsafe landings are short arcade interludes. Each one is a pure, deterministic simulation that is replayed in the engine, so a result cannot be faked and every run can be reproduced from the seed. Both can be skipped with a d100 roll. These are the [Storybook](https://jeffbuda.github.io/space-exploration-pwa/storybook/) stories, which is how every UI state is developed and reviewed in isolation.

<table>
  <tr>
    <td align="center" valign="top"><img src="docs/readme/minigame-signal-jammer.webp" alt="Signal Jammer minigame with frequency locked and amplitude unmatched, and frequency and amplitude sliders" width="300" /><br /><sub><b>Signal Jammer</b><br />Frequency locked, now match the amplitude</sub></td>
    <td align="center" valign="top"><img src="docs/readme/minigame-probe-lander.webp" alt="Mining Probe Lander minigame with altitude, speed and fuel gauges and a lander above flat pads" width="300" /><br /><sub><b>Mining Probe Lander</b><br />Thrust, steer, touch down gently</sub></td>
  </tr>
</table>

## On desktop

On a wide screen the same game becomes a command deck: the star map on the left, the system and action dock on the right, and the Cargo / StarBot / Log / Goals drawer underneath.

<table>
  <tr>
    <td valign="top"><img src="docs/readme/desktop-pirate-ambush.webp" alt="Desktop pirate ambush: the plotted lane on the map and the Signal Jammer minigame in the action panel" /><br /><sub><b>Pirate ambush</b> on a plotted lane</sub></td>
    <td valign="top"><img src="docs/readme/desktop-mission-brief.webp" alt="Desktop first-launch mission brief next to an empty star map" /><br /><sub><b>First launch</b> mission brief</sub></td>
  </tr>
</table>

## Architecture

The one rule: **all game logic lives in `src/engine/`, and the UIs are thin.** Timers, mining cycles, pirate ambushes and tolls, discovery, the economy, and victory are pure TypeScript driven by actions (`TICK`, `TIME_SKIP_CLICK`, `MINIGAME_SUBMIT`, …). Everything is reproducible from the seed. More front ends will follow (StarBot is the first), so no UI is allowed to own a game-affecting timer or a random number.

```mermaid
flowchart BT
  types[types] --> constants[constants]
  constants --> engine["src/engine<br/>reducer · universe · mining · pirates<br/>contracts · probes · offline · minigame sims"]
  engine --> playkit["src/playkit<br/>read models · intents · autopilot"]
  playkit --> starbot["src/starbot<br/>interpreter · dialogue · persona"]
  starbot --> hooks["src/hooks<br/>tick loop · saves · IndexedDB"]
  engine --> hooks
  hooks --> components["src/components<br/>elements · screens · map · drawer"]
  components --> app["src/App.tsx"]
```

Imports only point downward. This is not a convention. ESLint `boundaries` and `dependency-cruiser` fail the build if a layer reaches the wrong way, and the `engine`, `playkit` and `starbot` layers are banned from using `Date`, `Math.random`, timers, storage, or the DOM.

### What that buys

- **Deterministic by construction.** The whole sector (systems, lanes, pirated lanes, bodies, element hints, contracts) comes from one seed. The same seed and the same actions always give the same game.
- **A bot that can win the game.** `endgameSimulation.playthrough.test.ts` drives the pure reducer from a fresh install to `CODEX_VICTORY` on a basket of seeds, with pirate breaches and crashed landings injected. If the engine ever becomes unwinnable, a test fails.
- **Replay instead of trust.** A minigame submits its input log, and the reducer replays it to decide the outcome. A golden hash fails when any verdict changes.
- **Tick-size invariance.** Live ticks, `TIME_SKIP_CLICK`, and offline catch-up all go through the same engine paths, so they cannot disagree.
- **A design system, not a pile of divs.** Screens are composed from elemental components in `src/components/elements/` (`ActionButton`, `StatusBadge`, `ProgressMeter`, `ModalSheet`, `TradeRow`, …). Raw `<button>` and ad-hoc badge markup are not allowed, and every primitive has a Storybook story.

### Tech stack

| Area      | Choice                                                                                              |
| --------- | --------------------------------------------------------------------------------------------------- |
| App       | React 19, TypeScript 5.9 (strict, `strictTypeChecked` lint), Vite 8                                 |
| Styling   | Tailwind CSS 4 with semantic CSS-variable tokens, Radix UI primitives, shadcn base components       |
| PWA       | `vite-plugin-pwa` and Workbox (installable, offline cold start), IndexedDB saves                    |
| State     | A pure reducer in `src/engine` (no state library), plus one centralized tick hook                   |
| Unit      | Vitest 5 (node and jsdom projects), React Testing Library, fast-check property tests and fuzzing    |
| Browser   | Playwright (Chromium and WebKit at 390×844), axe-core accessibility audits                          |
| UI review | Storybook 11 with the a11y addon, deployed next to the game                                         |
| Quality   | ESLint (boundaries, jsx-a11y, vitest), Prettier, knip, dependency-cruiser, Stryker mutation testing |
| Security  | gitleaks as a pre-commit hook and a CI job                                                          |
| Hosting   | GitHub Pages, deployed by GitHub Actions                                                            |

## AI-first development

This game is built **by AI agents, supervised by a human.** Roughly 265 commits and 117 pull requests landed in about two weeks, and the large majority carry a `Co-Authored-By: Claude` trailer. The human sets direction, owns the design decisions, and approves every merge. The agents write the code, the tests, the stories, and the PR write-ups.

That only works if the repo can say "no" on its own. So the project is set up so an agent can be fast and still be held to a standard:

- **The rules are in the repo, not in a prompt.** [`CLAUDE.md`](CLAUDE.md) and [`AGENTS.md`](AGENTS.md) give every agent the same instructions: engine-first architecture, the elemental-UI rule, function-size and complexity budgets, a comment policy, and a mandatory pre-completion checklist.
- **Every PR ends with a review bundle.** The `pr-audit-handoff` [skill](.claude/skills/pr-audit-handoff/SKILL.md) runs all the gates, audits the diff for AI slop, and writes a Code Review Bundle (verification results, file list, engine and type diffs, UI summary) that is the last section of the PR description. Each PR also gets pseudocode, a Mermaid diagram, and a list of risks and gaps.
- **Guards catch low-quality output.** `npm run guards` enforces a suppression ratchet (`eslint-disable`, `as` casts and `!` never go up), a per-file `useEffect` effect budget (call sites never rise above `scripts/guards/effect-baseline.json`), a comment-density check, a docs-path check, and the minigame scope and registry checks.
- **PRs are always drafts.** Agents never merge. A human says "merge".

### T3 Code and T3 Code Connect

The agents run inside [**T3 Code**](https://github.com/pingdotgg/t3code), an open-source control plane for coding agents. It drives the agents you are already signed in to (here, Claude Code), and it gives each thread its own git worktree, so many pieces of work can run side by side without stepping on each other. Inside a thread, the agent can open and link draft PRs, watch checks and reviews, pull CI logs, re-run a failed job, and hand work to a sub-agent.

[**T3 Connect**](https://github.com/pingdotgg/t3code/blob/main/docs/user/remote-access.md) is T3 Code's tunnel for remote access. The agents run on one machine, and you control them from the web app or the phone app. In practice that means you can start a feature at your desk, approve the next step from your phone, and read the draft PR when the checks go green.

## The CI pipeline

Nothing reaches `main` on trust. A pull request starts these checks in parallel, and each one is a separate GitHub status check so a failure points at one concern. Merging is blocked until the required ones are green:

| Check                                    | What it proves                                                                                                   |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **Typecheck (tsc)**                      | Strict TypeScript compiles.                                                                                      |
| **Lint & Format**                        | ESLint with `--max-warnings 0` (strict typed rules, layer boundaries, a11y) and Prettier.                        |
| **Dead Code & Dep Graph**                | `knip` and `knip:prod` find unused code, and `dependency-cruiser` allows zero cycles and one-way layers.         |
| **Slop Guards**                          | Suppression ratchet, effect budget, comment policy, docs-path check, and minigame scope.                         |
| **Engine & Fuzz Tests**                  | Reducer, universe, offline catch-up, the headless endgame bot, property-based fuzzing, and log replay.           |
| **UI Component Tests**                   | React Testing Library tests of every component and the app shell.                                                |
| **Diff Coverage (≥85%)**                 | At least 85% of the lines a PR adds or changes must be covered by tests.                                         |
| **Production Build**                     | The PWA builds and stays inside its bundle-size budget.                                                          |
| **Browser UAT & Geometry**               | Playwright journeys on the built PWA in Chromium and WebKit, with geometry contracts instead of pixel snapshots. |
| **Storybook + Accessibility (axe-core)** | Every story is scanned for accessibility violations, and also runs nightly.                                      |

A secret scan (gitleaks) runs on every commit in the PR. **Stryker mutation testing** of the engine runs in two advisory workflows (changed files on each PR, and a full sharded run each week) so the test suite is measured for strength and not only for coverage.

```mermaid
flowchart LR
  A["Idea or issue"] --> B["Agent in T3 Code<br/>own worktree"]
  B --> C["Implement + tests + stories"]
  C --> D["Local gate: lint · typecheck · knip<br/>depcruise · coverage · guards"]
  D --> E["pr-audit-handoff<br/>review bundle"]
  E --> F["Draft PR"]
  F --> G{"CI checks<br/>all green?"}
  G -- fail --> H["Agent reads CI logs,<br/>fixes, re-pushes"]
  H --> G
  G -- pass --> I["Human review<br/>+ 'merge'"]
  I --> J["Push to main"]
  J --> K["E2E regression suite"]
  K --> L["Deploy game + Storybook<br/>to GitHub Pages"]
```

After a merge, the deploy workflow runs the full Playwright suite once more, builds the game and Storybook, and publishes both to GitHub Pages. The live site is always a build that passed every gate.

## Getting started

```bash
npm ci
npm run dev            # game at http://localhost:5173
npm run storybook      # component workshop at http://localhost:6006
```

```bash
npm run lint           # ESLint, zero warnings allowed
npm run typecheck      # tsc --noEmit
npm run test           # Vitest (engine + UI)
npm run test:coverage  # with v8 coverage
npm run test:e2e       # Playwright against the built PWA (run `npm run build` first)
npm run knip           # unused files, exports and dependencies
npm run depcruise      # circular deps and layer rules
npm run guards         # slop guards
npm run build          # type-check and production build
```

The full pre-completion checklist, which every agent and every contributor runs before a PR, is in [`CLAUDE.md`](CLAUDE.md).

## Project map

```
src/
├── engine/        # ALL game logic: reducer, universe generator, mining, pirates, contracts,
│                  #   probes, offline progression, minigame sims. Pure TypeScript.
├── playkit/       # Read models, intents and the autopilot solver (no React, no time, no storage)
├── components/    # elements/ (design system), screens/, map/, drawer/, layout/, game/
├── hooks/         # React bindings: persistent game, centralized tick, star-map viewport
├── lib/           # Non-engine helpers: element data, market, persistence, feature flags
├── stories/       # Storybook stories
└── App.tsx        # Shell: wires the game hook to the screens
tests/e2e/         # Playwright journeys against the built PWA
docs/              # Implementation punchlist, StarBot program, mutation testing
```

More reading: [implementation punchlist](docs/implementation-punchlist.md) · [StarBot commands](docs/starbot/COMMANDS.md) · [mutation testing](docs/mutation-testing.md).

## Secret scanning

Secrets are scanned by [gitleaks](https://github.com/gitleaks/gitleaks) in two places:

- **Pre-commit (local):** `.husky/pre-commit` runs `gitleaks git --pre-commit --staged`. It needs the `gitleaks` binary on your PATH.
- **CI:** the `secret-scan` job in `.github/workflows/ci.yml` scans every commit in a PR. It is a required check.

Config lives in `.gitleaks.toml`.

Install the binary once:

```bash
# Windows
winget install --id Gitleaks.Gitleaks -e

# macOS
brew install gitleaks
```

Restart your terminal after installing so the PATH change takes effect. If the binary is missing, the hook prints a warning and skips the scan; CI still enforces it.

If a finding is a false positive, add a narrow allowlist entry to `.gitleaks.toml`. Do not use `git commit --no-verify` to skip a real leak.

## License

[MIT](LICENSE) © 2026 Jeff Buda
