# Mutation testing

Stryker mutates `src/engine/**` and `src/minigames/**` (game logic only; tests, `*.types.ts` and
`*.contracts.ts` are excluded) and re-runs the Vitest suite against every mutant. The score is
`(killed + timeout) / (killed + timeout + survived + no-coverage)`. It is **advisory**: thresholds
in `stryker.config.mjs` are `high 80 / low 65 / break null`, so a score never fails anything.
`stryker.config.mjs` is the single source of truth for what gets mutated; CI scripts read its
`mutate` patterns instead of repeating them. Mutation runs are CI-only during PR development:
agents must not run `test:mutation` locally for a PR (in the audit bundle, report it as CI-only);
the scoped local runs below are for deliberate manual investigation only.

## Local, scoped runs

```bash
npm run test:mutation -- --mutate "src/engine/mining.ts"                 # one file
npm run test:mutation -- --mutate "src/engine/mining.ts,src/engine/pirates.ts"
```

Do not run the whole suite locally (about 3.1k mutants, hours). Do not use `--logLevel debug`: the
Vitest runner crashes with a circular-JSON error. Re-runs are incremental
(`.stryker-tmp/incremental.json`, git-ignored); `--force` discards it.

## PR job (`.github/workflows/mutation.yml`)

Runs on PRs to `main` that change engine sources. It computes the changed files against the merge
base, drops anything the config excludes, runs Stryker on just those files, and writes a score
table plus the surviving mutants to the job summary. The HTML/JSON report is uploaded as
`mutation-report-pr`. If no mutable engine file changed it skips with a success.

It never blocks: the job and the Stryker step are `continue-on-error`, the step has a 25-minute
cap, and `break` is null. Do not add it to the required checks. It starts cold (no cache), so a PR
that touches a widely imported file can exceed the cap; the summary then says no report was
produced. Use a local scoped run or the weekly job for those.
`workflow_dispatch` takes a comma-separated `files` input for an on-demand run.

## Weekly full run (`.github/workflows/mutation-weekly.yml`)

Sundays 03:17 UTC, or `workflow_dispatch` (optional `only` input, e.g. `mining,pirates`).

1. **plan**: `scripts/mutation-targets.mjs matrix` builds one shard per engine file. Files over
   600 lines are split into equal line-range shards (`--mutate src/engine/x.ts:1-477`), named
   `x.part1of2` / `x.part2of2`. No engine file is currently that large (the ESLint `max-lines`
   budget keeps them well under), so each file is one shard.
2. **mutate**: one job per shard (`fail-fast: false`, 300-minute ceiling, Stryker step stopped at
   285 minutes so reporting still runs), `--concurrency 3` for the 4-vCPU hosted runner. Each
   shard has its own incremental cache
   (`mutation-v1-<shard>-<YYYY-MM>-<sha256 of the file + its direct tests>`). A changed file
   restores the latest cache of the same month, so only affected mutants are retested; an unchanged
   file is an exact hit and finishes after the dry run. The month bucket forces one fully fresh run
   a month, because Stryker cannot see changes in files it is not mutating. Bump `CACHE_VERSION`
   to force a fresh run now.
3. **aggregate**: merges the shard reports into the job summary (total score and per-file table,
   plus shards that produced no report) and uploads `mutation-full-report` (merged JSON and
   Markdown). Per-shard HTML reports are the `mutation-shard-<name>` artifacts.

### Reading the summary

Colour: 🟢 at or above `high`, 🟡 at or above `low`, 🔴 below `low`. `Errors` counts compile and
runtime-error mutants, which are excluded from the score. Survived and no-coverage mutants are the
work list: each shard summary lists them as `file:line  Mutator  ->  replacement`, and the HTML
artifact shows them in context. A shard marked "no report" crashed or hit its timeout.

### Measured runtimes (historical)

Early local measurements (8-core laptop, Windows, Stryker `--concurrency 3`, cold cache) put a
small shard (`mining`, 40 mutants) at ~1.5 minutes cold and lightly-covered large files at
roughly 3–10 mutants per minute after a 45 s–6 min dry run; hosted runners have 4 vCPUs, so
budget about 1.5×. The per-file mutant-count table that used to live here predated the
`src/minigames/**` scope addition and several engine splits, so it was removed rather than
kept stale — read current counts and scores from the weekly job's `mutation-full-report`
artifact or a scoped local run instead of this page.

Every shard pays a dry run first (45 s to 6 min; all 2.2k tests are instrumented), then roughly
3 to 10 mutants per minute depending on how many tests cover the file. Wall time scales with the
number of tests covering a mutant, so widely used files are slow. If a shard nears the ceiling,
lower `MAX_SHARD_LINES` in `scripts/mutation-targets.mjs`. A dry run that hits a flaky test fails
the whole shard (it then shows up as "no report"); do not run other CPU-heavy work next to a local
Stryker run, which is how that happens.

### Helper scripts

- `scripts/mutation-targets.mjs`: `matrix`, `changed`, `hash` subcommands (unit-tested).
- `scripts/mutation-report.mjs`: merges `mutation.json` reports and renders the Markdown summary
  (unit-tested). The merge drops per-test bookkeeping, shrinking a 14 MB report to about 35 KB.
