# ADR-0003: SQLite via Prisma for the prototype; PostgreSQL deferred

- Status: accepted
- Date: 2026-12-01
- Related: SYSTEM-ARCHITECTURE-DOC explicitly does not prescribe a
  database ("it does not prescribe a frontend framework, API framework,
  database, or 3D renderer"), so this is a free choice, not a deviation.

## Context

The dashboard needs durable records for channels, expert labels,
detection runs, detected events, and job queue state. The workload is:

- one writer process (the Next.js server, which seeds labels and runs
  the Python pipeline);
- read-mostly traffic after seeding;
- single-user, single-host deployment;
- no cross-network access to the database.

## Decision

Use SQLite (file: `web/db/custom.db`) accessed through Prisma. The URL
must be an absolute `file:` URL; `web/.env.example` documents why, and
`web/src/lib/db.ts` guards against a stale shell-exported
`DATABASE_URL` (real environment variables override `.env` files, which
otherwise surfaces as Prisma "Error code 14" with no hint of the cause).

## Consequences

Positive:

- zero infrastructure: no server to install, start, or pay for;
- the whole database is one file -- trivial backup, snapshot, and reset
  (delete + `bun run db:push` + reseed);
- the schema is expressed in Prisma, so switching providers later is a
  migration, not a rewrite.

Negative / accepted risks:

- SQLite allows a single writer at a time; concurrent writers would
  serialize (acceptable: there is exactly one writer process);
- no network access, so each deployment host has its own database
  (acceptable: single-host prototype);
- job queue state lives in the same file as results, so a crashed run
  and a corrupted file share a failure domain (mitigated by re-running
  the pipeline, which is deterministic and cached).

Exit / revisit triggers:

- hosted deployment with more than one app instance;
- a second writer process (for example, a standalone scheduler);
- request bursts that turn SQLite write locks into user-visible
  latency.

When a trigger fires, the swap path is: change the Prisma datasource
provider, run `prisma migrate`, keep the same repository/API layer --
no application code change is expected beyond configuration.
