# Hack Bots & `Comms → Notes` — Implementation Plan (With Copy-Paste Prompts)

> **Note on `S9-1`:** `S9-1` is the Phase 9 design story from `docs/pybot/PLAN.md` that settles multi-entity VM rules (`ENTITY_CLASSES`, per-entity fog isolation, deterministic per-entity RNG, global tick budgets, and save migrations). Every guardrail we need is baked directly into the prompts below.

---

## Model & Cost Strategy (Haiku vs. Sonnet)

- **Default:** Run **9–10 stories on Haiku 5.5 (medium)** in separate fresh sessions. Each story has a disjoint file list and a machine oracle (`tsc --noEmit`, Vitest, or Playwright).
- **Escalation rule:** If any Haiku story stays red at the same gate after **2 fix attempts**, switch just _that one_ story to **Sonnet 5.5** instead of looping.
- **Optional 1-Sonnet spend:** If you want extra confidence on the engine settlement & fog-of-war guardrails, run **HB-03** on Sonnet 5.5.

---

## Dependency Order & Parallel Lanes

```text
Wave 1 (Parallel — zero file overlap):
  [HB-01] Notes Types & Persistence
  [HB-02] Hack Bot Types & Procedural Generator
  [HB-04] Hack Preset Snippets & Copy Constants

Wave 2 (After Wave 1):
  [HB-03] Engine Settlement & Fog Guardrails  (depends on HB-02)
  [HB-05] Comms -> Notes Sub-Tab UI           (depends on HB-01)

Wave 3 (After Wave 2):
  [HB-06] Comms -> Hacked Bots Sub-Tab UI     (depends on HB-02, HB-03)
  [HB-07] Password Haxr -> Hack Bot Entry     (depends on HB-02, HB-03)

Wave 4 (After Wave 3):
  [HB-08] Hack Bot Editor Screen & Toolbar    (depends on HB-03, HB-04, HB-05)

Wave 5 (Verification & Wiring):
  [HB-09] Full-Flow Wiring & Save Hydration   (depends on HB-05..08)
  [HB-10] E2E Smoke & Regression Pass         (depends on HB-09)
```

---

## Prompt HB-01 — `Comms → Notes` Data Model & Persistence

**Model:** Haiku 5.5, medium | **Depends on:** None | **Wave:** 1

```markdown
# TASK: HB-01 — Implement `Comms → Notes` Data Model & Pure Persistence Helpers

Repository: JeffBuda/space-exploration-pwa

## Scope (May Change ONLY These Files)

- `src/lib/notesStore.ts`
- `src/lib/notesStore.test.ts`

Do NOT modify `src/engine/`, `src/components/`, or any other files.

## Requirements

1. Export TypeScript types:
   - `NoteDoc`:
     - `id: string`
     - `title: string`
     - `body: string`
     - `createdAtMs: number`
     - `updatedAtMs: number`
     - `sourceBotId?: string`
     - `hasFaultDump?: boolean`
   - `FaultDumpPayload`:
     - `line: number`
     - `trace: string`
     - `memorySnapshot: unknown`
     - `capturedAtMs: number`
2. Export pure helper functions (zero mutation of input arrays/objects; zero `Date.now()` or `Math.random()` inside pure helpers — accept `id` and `nowMs` as parameters):
   - `createNoteDoc(notes: readonly NoteDoc[], input: Omit<NoteDoc, 'createdAtMs' | 'updatedAtMs'> & { nowMs: number }): NoteDoc[]` — ALWAYS appends a new note doc (never overwrites an existing note).
   - `updateNoteDoc(notes: readonly NoteDoc[], id: string, patch: { title?: string; body?: string }, nowMs: number): NoteDoc[]`
   - `deleteNoteDoc(notes: readonly NoteDoc[], id: string): NoteDoc[]`
   - `formatFaultDump(source: string, fault?: FaultDumpPayload): string` — returns `source` when `fault` is undefined; when `fault` is defined, appends the **raw, unbounded** fault dump (line number, full trace, and JSON-serialized `memorySnapshot`) with zero silent truncation.
   - `isLargeNoteBody(body: string, thresholdChars?: number): boolean` — helper so UI can show a non-blocking size warning (default threshold e.g. `16_000` chars).
3. Include clean serialization/deserialization helpers (`serializeNotesDocs`, `hydrateNotesDocs`) that safely default malformed/missing inputs to `[]`.

## Verification

- Write Vitest tests in `src/lib/notesStore.test.ts` covering:
  - Creating multiple notes never overwrites existing docs.
  - Updating and deleting notes preserve immutability.
  - `formatFaultDump` includes full untruncated source + fault line + full trace + memory JSON.
  - `hydrateNotesDocs` safely handles `undefined`, `null`, and invalid JSON.
- Run:
  - `npx tsc --noEmit`
  - `npx vitest run src/lib/notesStore.test.ts`
- Stop and report if blocked after 2 attempts.
```

---

## Prompt HB-02 — Hack Bot Types & Procedural Arbitrage Script Generator

**Model:** Haiku 5.5, medium | **Depends on:** None | **Wave:** 1

```markdown
# TASK: HB-02 — Implement Hack Bot Entity Types & Procedural Python Generator

Repository: JeffBuda/space-exploration-pwa

## Scope (May Change ONLY These Files)

- `src/engine/hackBotTypes.ts`
- `src/engine/hackBotTemplates.ts`
- `src/engine/hackBotTemplates.test.ts`

Do NOT touch `src/components/`, `src/lib/`, or existing `src/engine/` files.

## Pure Engine Rules

- Zero imports from `react`, `react-dom`, `vaul`, `lucide-react`, `window`, `document`, `Date.now()`, `Math.random()`, or `localStorage`.
- Copy-on-write immutability only.

## Requirements

1. In `src/engine/hackBotTypes.ts`, export:
   - `HackBotStatus = 'ACTIVE' | 'IDLE' | 'FAULT'`
   - `HackBotArchetype = 'arbitrage' | 'courier' | 'hauler'`
   - `HackBotFaultDump = { line: number; trace: string; memorySnapshot: unknown; capturedAtMs: number }`
   - `HackBotAccountId = 'NPC_DUMMY' | 'PLAYER_PRIMARY'` (keep `NPC` strictly internal; never in UI copy).
   - `HackBotRecord`:
     - `id: string`
     - `name: string`
     - `archetype: HackBotArchetype`
     - `currentNodeId: string`
     - `homePortId: string`
     - `awayPortId: string`
     - `symbol: string`
     - `dummyAccountLabel: string` (e.g., `ACCT-ABC-904`)
     - `defaultScriptSource: string`
     - `armedScriptSource: string`
     - `hijacked: boolean`
     - `status: HackBotStatus`
     - `memory: Record<string, unknown>`
     - `lastFaultDump?: HackBotFaultDump`
2. In `src/engine/hackBotTemplates.ts`, export a pure, deterministic generator:
   - `generateArbitrageBotScript(params: { homePortId: string; awayPortId: string; symbol: string; dummyAccountLabel: string; batchQty: number }): string`
   - Generates readable subset-Python code defining `HOME_PORT`, `AWAY_PORT`, `SETTLEMENT_ACCT`, `SYMBOL`, and `def on_tick(ctx, mem):` that buys at `HOME_PORT`, warps to `AWAY_PORT`, sells at `AWAY_PORT`, and loops.
   - `createSeededHackBot(params: ...): HackBotRecord` that sets `armedScriptSource === defaultScriptSource`, `hijacked: false`, `status: 'ACTIVE'`, `memory: {}`.

## Verification

- Write Vitest tests in `src/engine/hackBotTemplates.test.ts` verifying:
  - Determinism (identical inputs produce byte-identical script strings).
  - Generated script includes `HOME_PORT`, `AWAY_PORT`, `SYMBOL`, `SETTLEMENT_ACCT`, `buy(`, `sell(`, `warp_toward(`.
  - Default bot initializes cleanly with `hijacked: false` and `status: 'ACTIVE'`.
- Run:
  - `npx tsc --noEmit`
  - `npx vitest run src/engine/hackBotTemplates.test.ts`
- Stop and report if blocked after 2 attempts.
```

---

## Prompt HB-03 — Engine Settlement & Fog Guardrails

**Model:** Haiku 5.5, medium _(optional Sonnet 5.5 upgrade)_ | **Depends on:** HB-02 | **Wave:** 2

```markdown
# TASK: HB-03 — Implement Hack Bot Settlement, Arm Validation & Fog Guardrails

Repository: JeffBuda/space-exploration-pwa

## Scope (May Change ONLY These Files)

- `src/engine/hackBotExecutor.ts`
- `src/engine/hackBotExecutor.test.ts`

Do NOT modify `src/components/`, `src/lib/`, or existing `src/engine/` files.

## Pure Engine Rules

- Zero imports from `react`, `react-dom`, `vaul`, `lucide-react`, `window`, `document`, `Date.now()`, `Math.random()`, or `localStorage`.
- Copy-on-write immutability only. Whole-integer Credits only.

## Requirements

1. **Closed Account Validation:**
   - `resolveSettlementAccount(account: string): 'NPC_DUMMY' | 'PLAYER_PRIMARY' | null`
   - Only recognize `NPC_DUMMY` (or the bot's own `dummyAccountLabel`) and `PLAYER_PRIMARY` (or `'PLAYER_ACCT'`). Return `null` for any other string so arbitrary strings can never mint Credits.
   - Support both:
     - **Full redirection:** `PLAYER_PRIMARY` on both `buy` and `sell`.
     - **Net-proceeds skim:** `NPC_DUMMY` on `buy`, `PLAYER_PRIMARY` on `sell`.
2. **Arm / Commit Validation (`validateHackBotScript`):**
   - Pure validator that rejects empty scripts, missing `def on_tick`, or disallowed verbs/accounts BEFORE replacing `armedScriptSource`. Bad code must NEVER arm.
3. **Restore Default Commit (`commitRestoredDefault`):**
   - Replaces `armedScriptSource` with `defaultScriptSource`, resets/re-seeds `memory` to `{}`, clears `lastFaultDump`, and sets `status: 'ACTIVE'` (leaving `hijacked` as caller specifies, typically `false`).
4. **Fault Isolation (`applyHackBotFault`):**
   - Marks only that bot `status: 'FAULT'`, leaves it idle at its `currentNodeId`, and attaches the raw `lastFaultDump` (`line`, `trace`, `memorySnapshot`, `capturedAtMs`).
5. **Fog-of-War Guard:**
   - Exporting/inspecting a bot's source text returns raw Python API system IDs (diegetic intel allowed), while never mutating any map-visibility state (`revealedNodeIds`, `scannedSystemIds`, `universeEdges`).

## Verification

- Write Vitest tests in `src/engine/hackBotExecutor.test.ts` using `Object.freeze` (deep-frozen inputs) verifying:
  - Unknown account strings are rejected cleanly.
  - Full redirection and net-proceeds skim resolve correctly.
  - Invalid scripts are rejected by `validateHackBotScript`.
  - `commitRestoredDefault` resets `memory` and clears `lastFaultDump` + `FAULT`.
  - `applyHackBotFault` leaves `currentNodeId` unchanged and attaches raw fault dump.
- Run:
  - `npx tsc --noEmit`
  - `npx vitest run src/engine/hackBotExecutor.test.ts`
- Stop and report if blocked after 2 attempts.
```

---

## Prompt HB-04 — One-Click Hack Preset Catalog & On-Theme Copy

**Model:** Haiku 5.5, low | **Depends on:** None | **Wave:** 1

```markdown
# TASK: HB-04 — Create Hack Bot One-Click Preset Snippets & Guide Copy

Repository: JeffBuda/space-exploration-pwa

## Scope (May Change ONLY These Files)

- `src/lib/hackBotPresets.ts`
- `src/lib/hackBotPresets.test.ts`

Do NOT modify any other files.

## Requirements

1. Export `HackBotPreset`:
   - `id: string`
   - `label: string`
   - `summary: string`
   - `accountMode: 'full' | 'skim' | 'periodic' | 'strip' | 'recon' | 'pivot'`
   - `code: string`
2. Export `HACK_BOT_PRESETS: readonly HackBotPreset[]` containing these 6 self-contained Python snippets:
   - Full Buy/Sell Hijack (Gross Takeover)
   - Net-Proceeds Skim (Bot Funds Cargo)
   - Periodic "Protection Tax" (Every 3rd Trip)
   - Hold & Strip (Liquidate Next Port)
   - Fog-Piercing Breadcrumb Logger (Recon Only)
   - Pivot to Scouted Port
3. Export `HACK_GUIDE_TIPS: readonly { title: string; body: string }[]` explaining how players can hack freighters for profit, read unrevealed route IDs and save them to `Comms → Notes`, and use **Restore Default Script** as a safety net.
4. **Strict On-Theme Naming Rule:**
   - NEVER use the word `"NPC"` anywhere in `label`, `summary`, or `HACK_GUIDE_TIPS`. Use **Hacked Bots**, **Hacked Drones**, **Captured Hulls**, or **Freighter Bots**.

## Verification

- Write Vitest tests in `src/lib/hackBotPresets.test.ts` asserting:
  - Exactly 6 presets exist with unique `id`s and non-empty `code`.
  - Zero occurrences of `/\bnpc\b/i` in any user-facing `label`, `summary`, or `HACK_GUIDE_TIPS` string.
- Run:
  - `npx tsc --noEmit`
  - `npx vitest run src/lib/hackBotPresets.test.ts`
- Stop and report if blocked after 2 attempts.
```

---

## Prompt HB-05 — `Comms → Notes` Sub-Tab UI

**Model:** Haiku 5.5, medium | **Depends on:** HB-01 | **Wave:** 2

```markdown
# TASK: HB-05 — Implement `Comms → Notes` Master-Detail Sub-Tab UI

Repository: JeffBuda/space-exploration-pwa

## Scope (May Change ONLY These Files)

- `src/components/layout/drawer/NotesTab.tsx`
- `src/components/layout/drawer/NotesTab.test.tsx`

Do NOT modify `src/engine/`, `CommsTab.tsx`, or persistence files.

## UI & Viewport Rules

- Reuse existing Tailwind/semantic tokens from `src/index.css`; zero inline `<style>` tags; zero native `alert()`, `confirm()`, or `prompt()`.
- All buttons/interactive targets must be `>= 44×44px` (`min-h-[44px] min-w-[44px]`) for `390×844` iOS portrait.
- Never use `"NPC"` in UI text.

## Requirements

1. Props:
   - `notes: readonly NoteDoc[]`
   - `onCreateNote: (title?: string, body?: string) => void`
   - `onUpdateNote: (id: string, patch: { title?: string; body?: string }) => void`
   - `onDeleteNote: (id: string) => void`
2. **List / Detail View:**
   - Displays a scrollable list of all note docs (with title, updated indicator, optional `FAULT DUMP` badge when `hasFaultDump` is true).
   - **New Note** button (`>= 44px`).
   - Selecting a note opens the editable detail view (editable title input + textarea body + **Delete** button + **Back to Notes** on mobile).
   - Friendly empty state when `notes.length === 0`.
3. **Large Raw Fault Dump Warning:**
   - Use `isLargeNoteBody(selectedNote.body)` from `src/lib/notesStore.ts` to show a non-blocking warning banner when a raw fault dump is very large. NEVER truncate the displayed or edited text.

## Verification

- Write React Testing Library tests in `src/components/layout/drawer/NotesTab.test.tsx` verifying:
  - Empty state renders cleanly.
  - Clicking New Note invokes `onCreateNote`.
  - Selecting a note opens detail view and edits invoke `onUpdateNote`.
  - Deleting invokes `onDeleteNote`.
  - Large note body triggers the non-blocking warning without truncating text.
- Run:
  - `npx tsc --noEmit`
  - `npx vitest run src/components/layout/drawer/NotesTab.test.tsx`
- Stop and report if blocked after 2 attempts.
```

---

## Prompt HB-06 — `Comms → Hacked Bots` Sub-Tab UI

**Model:** Haiku 5.5, medium | **Depends on:** HB-02, HB-03 | **Wave:** 3

```markdown
# TASK: HB-06 — Implement `Comms → Hacked Bots` Sub-Tab UI

Repository: JeffBuda/space-exploration-pwa

## Scope (May Change ONLY These Files)

- `src/components/layout/drawer/HackedBotsTab.tsx`
- `src/components/layout/drawer/HackedBotsTab.test.tsx`

Do NOT modify `src/engine/`, `CommsTab.tsx`, or other components.

## UI & Viewport Rules

- Reuse existing Tailwind/semantic tokens; zero inline `<style>` tags.
- All buttons `>= 44×44px`.
- **Zero `"NPC"` vocabulary** anywhere in rendered UI text (use **Hacked Bots**, **Hacked Drones**, **Captured Hulls**).

## Requirements

1. Props:
   - `bots: readonly HackBotRecord[]`
   - `playerNodeId: string`
   - `onOpenEditor: (botId: string) => void`
   - `onCopySourceToNote: (botId: string) => void`
2. Filter `bots` to `bot.hijacked === true` (derived view; no separate state list).
3. Each row displays:
   - Bot `name` and `archetype` badge
   - Status pill (`ACTIVE`, `IDLE`, `FAULT`)
   - Current node ID (`bot.currentNodeId`)
   - If `bot.status === 'FAULT'` and `bot.lastFaultDump`, display the fault line number (`Line X`).
   - Quick actions:
     - **Open Editor** (enabled when `bot.currentNodeId === playerNodeId`, clearly labeled `At another node` when not co-located).
     - **Copy Source to Note**
4. Friendly empty state when zero hijacked bots exist.

## Verification

- Write RTL tests in `src/components/layout/drawer/HackedBotsTab.test.tsx` covering:
  - Empty state when no bots have `hijacked: true`.
  - Non-hijacked bots are excluded.
  - `ACTIVE` / `IDLE` / `FAULT` badges and fault line display correctly.
  - Co-located **Open Editor** enabled vs. remote disabled.
  - Rendered DOM contains zero occurrences of `/\bnpc\b/i`.
- Run:
  - `npx tsc --noEmit`
  - `npx vitest run src/components/layout/drawer/HackedBotsTab.test.tsx`
- Stop and report if blocked after 2 attempts.
```

---

## Prompt HB-07 — Node-Only Encounters & Password Haxr Entry Banner

**Model:** Haiku 5.5, medium | **Depends on:** HB-02, HB-03 | **Wave:** 3

```markdown
# TASK: HB-07 — Implement Node-Only Freighter Encounter Banner

Repository: JeffBuda/space-exploration-pwa

## Scope (May Change ONLY These Files)

- `src/components/screens/HackBotEncounterBanner.tsx`
- `src/components/screens/HackBotEncounterBanner.test.tsx`

Do NOT modify any other files.

## Requirements

1. Props:
   - `bots: readonly HackBotRecord[]`
   - `currentNodeId: string`
   - `inTransit: boolean`
   - `onStartBreach: (botId: string) => void`
   - `onOpenEditor: (botId: string) => void`
2. **Node-Only Rule:** If `inTransit === true`, render `null` (neutral freighters never appear on hyperlane edges).
3. When co-located (`!inTransit` and `bot.currentNodeId === currentNodeId`):
   - If `bot.hijacked === false`: render a non-blocking banner with a `>= 44px` **Breach Transponder** button invoking `onStartBreach(bot.id)`.
   - If `bot.hijacked === true`: render a banner showing status (`ACTIVE`/`IDLE`/`FAULT`) with a `>= 44px` **Open Hack Bot** button invoking `onOpenEditor(bot.id)`.
4. **Zero `"NPC"` vocabulary** in rendered UI copy.

## Verification

- Write RTL tests in `src/components/screens/HackBotEncounterBanner.test.tsx` verifying:
  - Returns empty DOM when `inTransit` is true.
  - Shows **Breach Transponder** for unhacked co-located bot.
  - Shows **Open Hack Bot** for already-hijacked co-located bot.
  - Zero occurrences of `/\bnpc\b/i` in rendered text.
- Run:
  - `npx tsc --noEmit`
  - `npx vitest run src/components/screens/HackBotEncounterBanner.test.tsx`
- Stop and report if blocked after 2 attempts.
```

---

## Prompt HB-08 — Hack Bot Editor Screen, Cursor Injection & Toolbar

**Model:** Haiku 5.5, medium | **Depends on:** HB-03, HB-04, HB-05 | **Wave:** 4

```markdown
# TASK: HB-08 — Implement Hack Bot Full-Editable Code Screen & Toolbar

Repository: JeffBuda/space-exploration-pwa

## Scope (May Change ONLY These Files)

- `src/components/screens/HackBotEditorScreen.tsx`
- `src/components/screens/HackBotEditorScreen.test.tsx`

Do NOT modify any other files.

## Requirements

1. Props:
   - `bot: HackBotRecord`
   - `onArmScript: (botId: string, source: string, isRestoredDefault: boolean) => void`
   - `onCopySourceToNote: (botId: string, currentEditorSource: string) => void`
   - `onClose: () => void`
2. **Full-Editable Python Buffer:**
   - Controlled `<textarea>` initialized to `bot.armedScriptSource` (code is fully editable).
   - Tracks cursor position (`selectionStart` / `selectionEnd`).
3. **Toolbar Actions (all `>= 44×44px`):**
   - **Arm / Commit:** Calls `validateHackBotScript(buffer)` from `src/engine/hackBotExecutor.ts`.
     - If invalid: displays inline error and does **NOT** call `onArmScript` (bad code never arms).
     - If valid: calls `onArmScript(bot.id, buffer, isRestoredDefault)`.
   - **Copy Source to Note:** Calls `onCopySourceToNote(bot.id, buffer)` using the **current editor buffer** (including unsaved edits).
   - **Restore Default Script:** Resets **only the editor buffer** to `bot.defaultScriptSource` and flags `isRestoredDefault = true`. Does **NOT** call `onArmScript` until the player explicitly taps **Arm / Commit**.
4. **Collapsible Hack Guide + One-Click Preset Injection:**
   - Renders `HACK_GUIDE_TIPS` and `HACK_BOT_PRESETS` from `src/lib/hackBotPresets.ts`.
   - Clicking **Inject** on a preset inserts `preset.code` **at the current cursor position** inside the `<textarea>` (preserving surrounding code).
5. **Zero `"NPC"` vocabulary** in rendered UI copy.

## Verification

- Write RTL tests in `src/components/screens/HackBotEditorScreen.test.tsx` verifying:
  - One-click preset injects at cursor position.
  - **Restore Default Script** resets editor buffer only and does NOT call `onArmScript` until **Arm / Commit** is clicked (passing `isRestoredDefault = true`).
  - **Copy Source to Note** passes the live unsaved editor buffer.
  - Invalid script blocks **Arm / Commit** and displays inline error.
  - Zero occurrences of `/\bnpc\b/i` in rendered text.
- Run:
  - `npx tsc --noEmit`
  - `npx vitest run src/components/screens/HackBotEditorScreen.test.tsx`
- Stop and report if blocked after 2 attempts.
```

---

## Prompt HB-09 — `Comms` Tab Wiring & Save Migration

**Model:** Haiku 5.5, medium | **Depends on:** HB-05, HB-06, HB-07, HB-08 | **Wave:** 5

```markdown
# TASK: HB-09 — Wire `Notes` and `Hacked Bots` Into `Comms` & Add Save Defaults

Repository: JeffBuda/space-exploration-pwa

## Scope (May Change ONLY These Files)

- `src/components/layout/drawer/CommsTab.tsx` (or the repo's exact Comms drawer file)
- `src/lib/persistence.ts` (or the repo's exact save/hydration module)
- `src/lib/persistence.test.ts`

## Requirements

1. Register two new sub-tabs in the existing `Comms` top segmented switcher (do NOT add a second bottom tab bar):
   - **Notes** → renders `NotesTab`
   - **Hacked Bots** → renders `HackedBotsTab`
2. Add safe migration/hydration defaults so older saves without `hackBots` or `notesDocs` load cleanly with `[]` and never crash.
3. Wire **Copy Source to Note** to call `formatFaultDump(currentBuffer, bot.status === 'FAULT' ? bot.lastFaultDump : undefined)` and `createNoteDoc(...)` (always appending a new doc).
4. Wire **Arm / Commit** after **Restore Default Script** to call `commitRestoredDefault(...)` so `memory` resets and `FAULT` clears.

## Verification

- Add migration round-trip test in `src/lib/persistence.test.ts`.
- Run:
  - `npx tsc --noEmit`
  - `npx vitest run src/lib/persistence.test.ts`
  - `npm run build`
- Stop and report if blocked after 2 attempts.
```

---

## Prompt HB-10 — End-to-End Smoke & Regression Pass

**Model:** Haiku 5.5, low | **Depends on:** HB-09 | **Wave:** 5

```markdown
# TASK: HB-10 — Add E2E Playwright Smoke Test for Hack Bots & `Comms → Notes`

Repository: JeffBuda/space-exploration-pwa

## Scope (May Change ONLY These Files)

- `tests/e2e/hack-bots.spec.ts`

## Requirements

Write a Playwright test targeting `390×844` iOS portrait that verifies:

1. Zero `console.error` and zero `pageerror`.
2. Opening `Comms` shows **Notes** and **Hacked Bots** sub-tabs with `>= 44×44px` hitboxes and no second bottom tab bar.
3. Creating/editing a note in `Comms → Notes` persists across tab switches.
4. `Comms → Hacked Bots` renders cleanly (empty state or active rows) with zero occurrences of `"NPC"` in visible text.

## Verification

- Run:
  - `npx playwright test tests/e2e/hack-bots.spec.ts`
- Stop and report if blocked after 2 attempts.
```
