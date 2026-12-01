# ADR-0002: Keep root-level `src/` + `web/` layout instead of `apps/*` + `ml/`

- Status: accepted
- Date: 2026-12-01
- Supersedes: SYSTEM-ARCHITECTURE-DOC section 10 (repository layout) for
  this repository

## Context

Section 10 of the architecture document proposes:

```
spaceguard/
  apps/
    web/     # Next.js + TypeScript frontend
    api/     # FastAPI application
  ml/
    notebooks/
    src/
```

The repository had already converged on a different, working shape:

```
src/         # Python package (imported as src.* per the project guides)
scripts/     # dataset download and README tooling
notebooks/   # exploration only
results/     # committed figures, metrics, summary
docs/        # audits, reference review, decisions
web/         # self-contained Next.js app (own package.json)
```

Renaming `src/` to `ml/src/` and moving `web/` under `apps/` would break
module import paths (`python -m src.run_all`), the README's documented
commands, figure-regeneration scripts, and every checkpoint commit's
verified paths -- churn with no functional gain for a single-product
repository. `apps/api/` has no counterpart at all (see ADR-0001).

## Decision

Keep the current layout. The mapping to the architecture document is:

| Architecture doc | This repository |
| --- | --- |
| `apps/web/` | `web/` |
| `apps/api/` | (none -- ADR-0001) |
| `ml/src/` | `src/` |
| `ml/notebooks/` | `notebooks/` |

`web/` carries its own `package.json` and lockfile, so it already
behaves like a workspace member; the root `package.json` delegates every
web command (`dev`, `lint`, `db:push`) into it.

## Consequences

Positive:

- no import-path, command, or documentation churn;
- the Python side keeps the exact package layout the project guides
  specify (`src/` at the root of the Python project).

Negative / accepted risks:

- readers of the architecture document must apply the table above;
- a future second frontend or extracted API service would be the
  trigger to introduce a real workspace split.

Exit / revisit triggers:

- a second deployable frontend appears;
- the API moves out of Next.js (ADR-0001 trigger fires);
- CI grows per-area jobs that would benefit from hard workspace
  boundaries.
