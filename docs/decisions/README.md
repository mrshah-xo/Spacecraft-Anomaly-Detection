# Architecture decision records

Short-lived documents recording load-bearing technical choices that the
SYSTEM-ARCHITECTURE-DOC leaves open or that this repository had to take
differently. Each record states its context, decision, consequences, and
the triggers that would reopen it.

| ADR | Title | Status |
| --- | --- | --- |
| 0001 | Next.js API route handlers replace the documented FastAPI service | accepted |
| 0002 | Keep root-level `src/` + `web/` layout instead of `apps/*` + `ml/` | accepted |
| 0003 | SQLite via Prisma for the prototype; PostgreSQL deferred | accepted |

Process: an ADR is immutable once accepted; a reversal or substantial
amendment gets a new ADR that supersedes the old one. Records are prose
only, no emojis, and never contain secrets or machine-specific paths
(examples may use the sandbox path `web/db/custom.db` because it is the
canonical, documented database location).
