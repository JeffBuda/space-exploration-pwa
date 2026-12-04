---
name: repo-inventory
description: Generate a reusable, paste-ready repo context inventory (nested folder/file tree, every function per file, CI checks, and tests) so another AI can be onboarded on the codebase without receiving every line of code.
---

# Repo Context Inventory Skill

Invoke this skill when you need to produce a compact, structured snapshot of a repository that can be pasted into another AI as context — without dumping every line of code. It covers:

1. Nested folder + file tree (source only, build artifacts excluded)
2. Every function in every source file (declarations, arrow consts, React components, methods)
3. CI checks (package.json scripts + GitHub Actions workflows)
4. Tests (vitest unit + Playwright e2e)

## When to use

- You are handing a repo to a new AI session and want to give it structural context efficiently.
- You need a durable reference of the repo's layout, public API surface, and verification gates.
- You want to document a repo's shape before making architectural changes.

## Output format

Produce a single markdown file (default name: `REPO_CONTEXT.md` at the repo root) with five sections:

```
# <repo-name> — Repo context inventory

## 1. Tech stack & scripts (from package.json)
- package manager, test runner, bundler, storybook, lint/format/typecheck scripts

## 2. Nested folder & file tree
- directories and source files, indented; storybook-static/ dist/ node_modules/ .git/ summarized, not enumerated

## 3. Function index (by file)
- every function, component, hook, and test helper with abbreviated signature
- mark exported items `[exported]`
- separate source from tests/stories

## 4. CI checks (package.json scripts + GitHub Actions)
- per-job: name, runs-on, steps/commands
- local verification commands (lint, typecheck, format:check, build, test)

## 5. Tests
- vitest unit test files and what they cover
- Playwright e2e spec files and what they cover
- how to run each locally and in CI
```

## Execution steps

### Step 1 — Discover the repo layout

Run a recursive directory listing excluding `.git`, `node_modules`, `dist`, `storybook-static`, `playwright-report`, and `test-results`. Record every folder and source file path relative to the repo root. Note the root config files (`package.json`, `tsconfig*.json`, `eslint.config.js`, `prettier.config.js`, `postcss.config.js`, `tailwind.config.js`, `vite.config.ts`, `playwright.config.ts`, `.storybook/main.ts`, `.storybook/preview.tsx`).

### Step 2 — Extract every function

For each source file under `src/` (and `tests/`, `.storybook/`), extract function-like definitions using these patterns (adapt to the language):

- `function name(...) {` — function declarations
- `const name = (...) => {` / `const name = (args) => expr` — arrow function consts
- `const X = React.forwardRef<...>(...)` — exported component consts
- `const name = ({props}) => (...)` — arrow component consts
- `export const name = ...` — any exported const that is a function/component
- Class methods and `get`/`set` accessors if present
- Object-literal shorthand methods `key: (args) => {...}` and `key(args) {...}`
- Test helpers: `async function name(...)`, `const name = async (...) =>`

For each function record: `file:line`, name, abbreviated signature (params + return type if present), and whether it is exported. Exclude plain values (e.g. `const midX = (x1 + x2) / 2`) and JSX render props that are inline anonymous arrows (e.g. `render: () => <X />`, `onSelect: () => {}`) unless they are named locals worth listing.

### Step 3 — Capture CI checks

Read `package.json` `scripts` and every file under `.github/workflows/`. For each CI job record: job name, `runs-on`, `needs`, and the exact commands run (e.g. `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run build`, `npm run build-storybook`, `npx playwright test ...`). Also list the local equivalents a developer runs (`npm run lint`, `npm run format`, `npm run typecheck`, `npm run test`, `npm run build`).

### Step 4 — Capture tests

List every test file:

- Vitest unit tests: any `*.test.ts`/`*.test.tsx` under `src/` (run via `npm run test` / `vitest run`). Note what each covers.
- Playwright e2e: every `*.spec.ts` under `tests/e2e/` (run via `npm run test:e2e` / `npx playwright test`). Note what each covers and which CI job runs it.
- Note the Playwright baseURL, viewport, devices, and webServer (Storybook) config from `playwright.config.ts`.

### Step 5 — Write the inventory file

Write `REPO_CONTEXT.md` (or a path the user specifies) using the output format above. Keep signatures abbreviated — this is a structural map, not a semantic analysis. Add a short "Notes for the receiving AI" section calling out anything unusual (e.g. no classes, no getters/setters, all UI must compose from elemental components, mandatory pre-completion checklist).

## Example invocation

```
/repo-inventory
# or with a custom output path:
/repo-inventory --out docs/repo-inventory.md
```

## Quality bar

- The file tree must be complete (no missing source folders/files).
- Every exported function/component in `src/` should appear at least once.
- CI job commands must match `.github/workflows/*.yml` exactly.
- Test file list must match `tests/e2e/` and `src/**/*.test.ts` exactly.
- Output should be copy-pasteable into another AI in one message.
