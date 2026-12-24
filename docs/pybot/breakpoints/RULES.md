# Rules for every breakpoint PR prompt

Paste this whole file, then the runbook for one PR, into the implementing model. The model builds that one PR and nothing else. The design is finished and was built once as a prototype, so the job is to copy it faithfully, prove it with the gates, and open the PR. It is not to improve it.

## 1. What you may and may not do

1. Do exactly the steps of the runbook, in order. Do not add, rename, reorder or "tidy" anything the runbook does not name.
2. **The copy rule.** Every file in a runbook is given in full or as a diff. Type it in exactly: same names, same order, same text. Do not fix style, do not shorten, do not add comments, do not change `...` to a different character. If a gate fails after an exact copy, **STOP and report** (section 6). Do not edit the code to make the gate pass.
3. A diff is applied with the Edit tool, hunk by hunk. A line that starts with `-` is removed, a line that starts with `+` is added, and a line that starts with a space is context that must already be in the file. If a context line is not in the file, **STOP and report**: `main` has moved and the runbook needs a refresh. Do not guess.
4. Do not run `git apply`, `patch`, `sed -i` or any bulk rewrite on source files. Use Edit and Write.
5. Use the shell only for the commands the runbook gives. Run them from the repository root. This is a Windows machine with Git Bash and PowerShell; the commands below work in both.
6. Do not change the model budget: this work is built on Haiku 5.5 (PB-159). Say so in the PR description.

## 2. Files you must never edit

`eslint.config.js`, `eslint-rules/**`, `scripts/guards/**` (including `scripts/guards/pybot-ratchet-baseline.json`), `scripts/classify-changes.mjs`, `knip.*`, `.dependency-cruiser.*`, `.github/workflows/**`, `package.json`, `package-lock.json`, and anything outside the files the runbook names. If a rule blocks you, STOP and report. Never add `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, or a cast.

## 3. The PyBot code rules (why the code in the runbooks looks the way it does)

`src/pybot/` and `src/pybot-ide/` use a stricter lint profile (`eslint-rules/pybot.cjs`) than the rest of the repo. The runbook code already obeys it. If you ever write a line yourself, it must too:

- No `let`, no `for`/`while`/`do` loops, no `class`, no `this`, no `throw`, no `try`.
- No `as` casts, no `!` non-null assertions, no `any`, no suppression comments.
- No mutation: no `.push`, `.pop`, `.shift`, `.unshift`, `.splice`, `.sort`, `.reverse`, `.fill`, `.set`, `.add`, `.delete`, `.clear`, no `Object.assign`, no assigning to a property or index, no `++`/`--`. Build new arrays and objects instead. (`Decoration.set(...)` counts as `.set`, so the editor code uses `Decoration.none.update(...)`.)
- React: no `useEffect`, `useLayoutEffect`, `useMemo`, `useCallback`, `useRef`, `useContext`, `memo`, `forwardRef`. The only allowed hooks are `use`, `useReducer`, `useState`, `useSyncExternalStore`, `useId`. The one ref callback of the IDE is in `CodeEditor.tsx`, and its count must stay at 1.
- Module-level constants must be primitives or `Object.freeze(...)`.
- At most 40 lines per function, complexity 8, nesting depth 3, 4 parameters, 250 lines per file (blank lines and comments do not count).
- Types are `readonly`. A component returns `IdeElement` (from `src/pybot-ide/ui/element.ts`).
- `src/pybot-ide` may import `src/pybot`, `@/components/elements/*`, `@/components/ui/*`, `@/game/gameReducer`, `@/lib/persistence`, `@/lib/copilot*`, `@/lib/pybotVmLog`, and engine types and constants. It may **not** import `@/lib/records` or any other `src/lib` file.
- No code comment that repeats the code. The runbook files carry the few comments that are allowed.

## 4. The fast loop (after every step that writes a file)

```bash
npx prettier --write <the files you just wrote>
npx tsc --noEmit
npx eslint <the files you just wrote>
```

All three must print nothing but the file names (prettier) or nothing at all. Fix only by re-copying the runbook text exactly. When the runbook names a test file, also run `npx vitest run <that file>` and compare the count with the runbook.

## 5. Finish (once per PR)

1. `npm run check:fast`. It must print `PASS` for typecheck, format, knip:prod, knip, guards, depcruise and lint.
2. The tests the runbook lists, with the counts it gives.
3. `npm run verify` once. Fix every FAIL as one batch by re-copying; then run it once more. Do not run it a third time without reporting.
4. Anything the runbook lists under "PR-specific checks".
5. Commit with a message that starts with `feat(pybot-ide):` or `feat(pybot):` as the runbook says. End the message with the attribution lines your harness gives.
6. Push the branch. Open a **Draft** PR with `gh pr create --draft`, using the title and description skeleton in the runbook. Follow `CLAUDE.md` rule 4: summary, then Pull Request Explanation (pseudocode, a Mermaid diagram, risks), then the Code Review Bundle from the `pr-audit-handoff` skill, run once.
7. Arm auto-merge: `gh pr merge --auto --squash`. Do not poll CI. End the turn.
8. Do not start the next PR until this one has merged into `main`. Then the next runbook starts from a fresh `origin/main`.

## 6. STOP and report

Stop, change nothing more, and report the exact command and its output when:

- a context line of a diff is missing from the file;
- a gate fails after an exact copy of the runbook text;
- a test count differs from the runbook;
- a rule would force you to edit a file in section 2;
- `origin/main` changed one of the files the runbook edits since the runbook was written (run `git log origin/main -3 -- <file>` for each edited file; if one is newer than `docs/pybot/BREAKPOINTS.md`, stop).

Report in this shape: `PR n, step k: <command> failed: <first 30 lines of output>`. Do not try a second fix.
