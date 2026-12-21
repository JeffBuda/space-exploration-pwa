# PyBot API reference site

This file decides how the PyBot scripting API is documented, checked and published. It is design only: no
docs tooling exists yet. The stories that build it are S3-5 (stubs and contract check) and S7-4 (the Pages
route). Decisions are in [DECISIONS.md](DECISIONS.md) as PB-152 to PB-155; open questions are OQ-28 and OQ-29.

## 1. Decision

**MkDocs with `mkdocstrings[python]`** builds a static reference site from **typed Python stub modules**,
which are the single source of truth for the API. **Material for MkDocs** is the optional theme [PB-152, Owner].

Why this stack, for this project's themes:

- **Automated testability.** `mkdocs build --strict` turns broken `:::` references, missing symbols, bad
  links and invalid config into a non-zero exit code. A CPython check over the same stubs turns missing
  docstring sections, signature drift and registry drift into failures. Neither needs a human to read the output.
- **Prose and reference together.** `mkdocstrings` renders reference blocks (`::: pybot.ship`) from the stubs.
  Hand-written Markdown pages cover the cross-cutting rules that a signature cannot show (section 3).
- **Why not `pdoc` or Sphinx.** `pdoc` is light but has little room for the prose and site structure a
  scripting guide needs. Sphinx `autodoc` works, but its configuration cost is high for an API this small.

Material for MkDocs entered **maintenance mode** on 2025-11-05. Its team now builds Zensical, and it does not
support MkDocs 2.0, which is not backward-compatible. So the pins are `mkdocs<2` and an exact
`mkdocs-material` version, and the theme is optional. Zensical is a roadmap item (ROADMAP.md, OQ-29).

## 2. Single source of truth: typed stubs

```mermaid
flowchart LR
  R["COMMANDS registry<br/>(S0b-1, runtime truth)"] -->|"manifest, generated"| M["pybot-stubs/manifest.json"]
  S["pybot-stubs/pybot/*.py<br/>typed, bodies are ..."] --> C["scripts/pybot/api_contract.py<br/>CPython 3.12, ast only"]
  M --> C
  S --> D["mkdocs build --strict<br/>mkdocstrings renders ::: blocks"]
  P["pybot-docs/*.md<br/>prose: rules and recipes"] --> D
  C -->|"pass"| D
  D --> O["dist-pybot-docs/"]
  O -->|"deploy workflow copies"| G["dist/pybot-docs/<br/>GitHub Pages /space-exploration-pwa/pybot-docs/"]
```

Layout [PB-153, Proposed]:

| Path                            | What it holds                                                                                                                                                       |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pybot-stubs/pybot/`            | One `.py` module per global (`ship.py`, `system.py`, `universe.py`, `market.py`, …), plus `commands.py`, `queries.py`, and the helper library                       |
| `pybot-stubs/manifest.json`     | Command names and telemetry field names generated from the registry and the projection schema by `scripts/pybot/buildApiManifest.mjs`. Committed; freshness checked |
| `scripts/pybot/api_contract.py` | The contract check (section 4). Stdlib only, so it runs before the docs packages are installed                                                                      |
| `pybot-docs/`                   | Markdown prose pages and `::: pybot.<module>` reference pages. `docs_dir` is this folder, **not** `docs/`, which holds the internal design files                    |
| `mkdocs.pybot.yml`              | Site config: `docs_dir: pybot-docs`, `site_dir: dist-pybot-docs`, `site_url: /space-exploration-pwa/pybot-docs/`                                                    |
| `requirements-docs.txt`         | Pinned docs packages. Not used by the PWA bundle, and nothing in `package.json` depends on them                                                                     |

Why `.py` and not `.pyi`: mkdocstrings reads source through Griffe. I could not confirm from public docs that
it reads `.pyi` files, so the plan does not depend on them. Stubs are `.py` modules with full annotations and
`...` bodies. They import nothing from the engine and never run. S3-5 starts with a spike that renders one
stub module; if that fails, the layout stays and only the reference blocks change.

Stub rules:

- Each global is a module. Records are frozen classes with annotated read-only fields. The one writable
  name, `memory`, is typed `dict[str, Json]`.
- The stubs describe the **player verbs only** [Owner, PB-011]. No parameter carries a payload (cost, price,
  bid, ask or a table of stolen cargo). The host builds those.
- Field names match the real read model (`Observation`, `src/playkit/types.ts`) and the real `GameAction`
  names. Anything listed in API.md but not in the engine is not in a stub.
- **`probes` is not in v1 stubs.** API.md lists it in the telemetry table, but PLAN puts probes in Phase 9
  (OQ-28). The contract check fails if a probe stub appears before S9-2.

## 3. What the prose must cover

A signature cannot tell a human or an AI script author the rules below. Each topic gets a page in `pybot-docs/`,
and each claim links to the spec section it comes from, so it can be checked against
[SPEC.md](SPEC.md), [LANGUAGE.md](LANGUAGE.md) and [API.md](API.md):

| Topic                 | Must state                                                                                                              | Source                    |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| Entry point and run   | The script defines `def main():`, which returns one command or `None`. The host runs it once per trigger, not per tick  | PB-133, SPEC §2           |
| Read-only vs writable | Records are frozen copies; `memory` is the only writable dict and survives runs, saves and restarts                     | API §2, LANGUAGE §7       |
| Units and ranges      | Seconds, energy and credits; prices as last seen; a long `TICK` is clamped to the engine's `MAX_TICK_SECONDS`           | API §2, PLAN Status S0a-1 |
| Fog of war            | Only revealed systems and seen prices exist. A hidden id and a nonexistent id give the same error text                  | API §2 rules              |
| Faults and no-ops     | A rejected command or an exceeded budget is a fault: the run rolls back and PyBot halts. A `None` return is not a fault | SPEC §6                   |
| Limits                | Instruction, memory (64 KB), source (32 KB, 2,000 lines) and console caps, from one table                               | LANGUAGE §8, PB-142       |
| Helpers and imports   | `from pybot import *` is required; a helper without its import is a Check error                                         | PB-144                    |
| Recipes               | End-to-end scripts (starter miner, careful trader) that the reference script in S5-1 must match                         | API §4                    |

Notes for the writer:

- The task brief named `on_tick` and `pyBotState` persistence. The design does not have them: the entry point is
  `main()` (PB-133) and state lives in `memory`. The docs use the design names, and this list changes only with a
  new decision.
- Each prose claim that is still `[Proposed]` in the design stays marked in the page, so readers are not told a
  rule the engine does not yet enforce.

## 4. The contract check

`scripts/pybot/api_contract.py` reads the stubs with `ast`. It executes no stub code and imports no game code.
It prints `path:line rule message` for each failure and exits 1 on any failure [PB-153, Proposed].

| Rule | Check                                                                                                                                                                                                                                                                                          |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1   | Every public name has a summary line, and every command, query and helper has an `Example:` block                                                                                                                                                                                              |
| R2   | Every function has `Args:` for each parameter and `Returns:`. Every record has `Invariants:`, and every field line names its unit or `Visibility:`                                                                                                                                             |
| R3   | No parameter name is on the payload list (cost, price, bid, ask, payload, table). This enforces PB-011 at the documentation layer                                                                                                                                                              |
| R4   | Parity: the command names in the stubs equal the commands the registry marks callable by `pybot`, and the field names equal the telemetry projection. Both come from `manifest.json`, which `scripts/pybot/buildApiManifest.mjs` generates from the registry; `--check` fails when it is stale |
| R5   | `probes` is absent before S9-2 (OQ-28)                                                                                                                                                                                                                                                         |
| R6   | `mkdocs build --strict -f mkdocs.pybot.yml` passes (the `::: ` references resolve, links are valid, the nav is complete)                                                                                                                                                                       |

R4 is the single-source guard. Changing a command means changing the registry, the manifest and the stub in
one PR, and the check fails until all three agree. The check cannot prove the prose is right. It can only
prove it is present and that the names match.

Until S7-4 adds the CI job, the check runs locally as `python scripts/pybot/api_contract.py` and in the story's
own tests.

## 5. Build and Pages deployment

### Build

```bash
pip install -r requirements-docs.txt        # Python 3.12, pinned, mkdocs<2
python scripts/pybot/api_contract.py         # R1 to R5
mkdocs build --strict -f mkdocs.pybot.yml   # R6, output dist-pybot-docs/
```

- `dist-pybot-docs/` is new and must be added to `.gitignore` in S3-5, like `dist/` and `storybook-static/`.
- Python is pinned to 3.12, the same version as the golden generator (PB-148).

### Pages layout

GitHub Pages serves one artifact per repository. The deploy workflow assembles it, the same way it already copies
Storybook [IDE.md, Deployment]:

| URL path                             | Source                                                 |
| ------------------------------------ | ------------------------------------------------------ |
| `/space-exploration-pwa/`            | `dist/` (game PWA)                                     |
| `/space-exploration-pwa/storybook/`  | `storybook-static/` copied to `dist/storybook/`        |
| `/space-exploration-pwa/pybot-ide/`  | `dist-pybot-ide/` (Phase 7, S7-1)                      |
| `/space-exploration-pwa/pybot-docs/` | `dist-pybot-docs/` copied to `dist/pybot-docs/` (S7-4) |

The route is `/pybot-docs/`, beside `/pybot-ide/` and not under `/storybook/`. The same route keeps every PyBot
tool at one level, and it keeps the docs out of the Storybook build [PB-154, Proposed].

Workflow step, added to `deploy-pages.yml` and `manual-deploy-pages.yml` in S7-4, placed after the Storybook copy:

```yaml
- name: Build PyBot API docs (strict)
  run: |
    pip install -r requirements-docs.txt
    python scripts/pybot/api_contract.py
    mkdocs build --strict -f mkdocs.pybot.yml
    mkdir -p dist/pybot-docs
    cp -r dist-pybot-docs/. dist/pybot-docs/
```

Plus `actions/setup-python` pinned to 3.12 before it. These are **protected files** (`.github/workflows/**`), so
the step ships only on a `guards/` branch.

### Service worker

The game's navigate fallback serves `index.html` for any in-scope navigation that is not denylisted
([REVIEW.md](REVIEW.md), H12). `/pybot-docs/` needs the same entry in `navigateFallbackDenylist` as
`/pybot-ide/` (PB-098). Without it, the docs URL shows the game. That change is in `src/lib/pwaManifest.ts` on a
`pybot-deploy/` branch, and S7-4 lands it after, or together with, S7-2.

### When it deploys

The docs publish after **G1** (approved 2026-12-21). On 2026-12-21 the owner asked for an early publish of the
existing docs, before the stubs exist; the API reference section is empty until `pybot-stubs/` is committed (PLAN.md, S7-4).
Originally they were to publish after G1, not before. They describe an API that the reference script must prove
[PB-154, Proposed]. The copy step and the denylist entry ship together, as S7-1 and S7-2 do: a copy without the
denylist would show the game at the docs URL.

## 6. Risks and gaps

| Risk                                              | Mitigation                                                                                                    |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Material is in maintenance mode                   | Theme is optional and pinned; Zensical evaluated before S7-4 (OQ-29)                                          |
| MkDocs 2.0 breaks Material                        | `mkdocs<2` in `requirements-docs.txt`; a bump is its own PR                                                   |
| mkdocstrings may not read `.pyi`                  | Stubs are `.py`; S3-5 spike renders one module before the rest is written                                     |
| Stubs and registry drift                          | R4 fails on any mismatch; the manifest is regenerated by a script, never by hand                              |
| Prose promises a rule the engine does not enforce | `[Proposed]` markers in the page; the story that enforces a rule updates its page                             |
| CI gap between S3-5 and S7-4                      | Local run and story tests only; the CI job is part of S7-4, and the owner decides whether it becomes required |
| Docs published before the API is proved           | Publish after G1                                                                                              |
| Service worker shows the game at `/pybot-docs/`   | Denylist entry in S7-4, tested on the deployed path as S7-2 is                                                |
| Python dependency in a JavaScript repo            | Used only in the docs and check, never in the PWA bundle; `requirements-docs.txt` is separate                 |

## 7. Open questions

| ID    | Question                                                                  | Proposal                                                                          |
| ----- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| OQ-28 | API.md lists `probes` in v1 telemetry, while PLAN puts probes in Phase 9. | Remove it from the v1 telemetry table, and add it back in S9-2.                   |
| OQ-29 | Material for MkDocs (maintenance mode) or Zensical for the theme.         | Pin Material for v1. Evaluate Zensical before S7-4 and switch only with a reason. |

## Related

- [DECISIONS.md](DECISIONS.md): PB-152 to PB-155
- [PLAN.md](PLAN.md): S3-5 (Phase 3) and S7-4 (Phase 7)
- [IDE.md](IDE.md#deployment): the sibling `/pybot-ide/` deployment this design copies
- [TESTING.md](TESTING.md#ci-wiring): the CI table gains the contract and strict-build rows
- [ROADMAP.md](ROADMAP.md#documentation-site): deferred docs ideas
