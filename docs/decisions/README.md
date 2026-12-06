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
| 0004 | Curiosity GLB from NASA 3D Resources rendered via React Three Fiber | accepted |
| 0005 | Liquid glass on the sticky header, by user direction | accepted |
| 0006 | Premium reskin with vendored Aceternity primitives, by user direction | accepted |
| 0007 | Horizon hero — space scene rebuilt to a user-supplied reference | accepted |
| 0008 | Armstrong rebrand — typography, categorization, palette | accepted |
| 0009 | ASTRO rebrand — brand package adoption, flat token system, categorized IA | accepted |
| 0010 | Evaluation correctness fixes from the external code review | accepted |

Process: an ADR is immutable once accepted; a reversal or substantial
amendment gets a new ADR that supersedes the old one. Records are prose
only, no emojis, and never contain secrets or machine-specific paths
(examples may use the sandbox path `web/db/custom.db` because it is the
canonical, documented database location).
