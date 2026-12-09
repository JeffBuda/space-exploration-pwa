---
workstream: A1
branch: mg/a1-short-slug
depends_on: [P2]
owns:
  - src/example/**
must_not_touch:
  - src/components/**
---

## Goal

One sentence: the single concept this PR delivers.

## Requirements

The findings, guards and decisions it satisfies (for example F-01, G-03, decision 4).

## Read first

About ten files. Name the files, not the whole report.

## Steps

1. Write the failing test (a characterization test before any move).
2. Make the change.
3. Run `npm run guards -- --base=<previous branch>` and the `CLAUDE.md` checklist.
4. Update this PR's row in `docs/minigames/PLAN.md`.

## Done when

The proof named for this PR in `ARCHITECTURE_REVIEW.md`, section 10.4.

## Stop and ask when

A file outside `owns` must change, the golden hash changes in a PR not marked Δ, a new dependency is needed, or a failing test is not understood.
