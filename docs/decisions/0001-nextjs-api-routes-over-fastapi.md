# ADR-0001: Next.js API route handlers replace the documented FastAPI service

- Status: accepted
- Date: 2026-12-01
- Supersedes: SYSTEM-ARCHITECTURE-DOC section 4 data-flow wording
  ("... -> FastAPI -> Next.js dashboard") for the prototype phase

## Context

The architecture document's canonical data flow ends with a FastAPI
application feeding the Next.js dashboard, and section 10 reserves
`apps/api/` for it. The prototype, however:

- serves a single user from a single host and a single port;
- exposes a small, read-mostly API surface (channels, channel detail,
  run creation/status, run series, run alerts, alert narration, global
  status/results) backed almost entirely by Prisma queries;
- must spawn the Python pipeline (`src/run_channel.py`) as a local
  subprocess anyway, which the Node server process already does.

Running a second service (uvicorn) alongside Next.js would double the
deployment surface, add cross-origin and port-forwarding concerns, and
require a process manager -- without adding a capability the prototype
needs.

## Decision

Implement the HTTP API as Next.js App Router route handlers under
`web/src/app/api/` (TypeScript, same process as the dashboard). The
Python pipeline stays a spawned subprocess managed by
`web/src/lib/anomaly/python-runner.ts`, with run progress persisted to
the database and polled by the UI.

## Consequences

Positive:

- one process, one port, one deployable; no CORS, no reverse proxy;
- shared TypeScript types between API handlers and UI;
- run state lives in the database, not in FastAPI memory, which keeps
  the API stateless.

Negative / accepted risks:

- Node never hosts the model in-process; inference stays in the Python
  subprocess (which is how the pipeline works regardless);
- long-lived streams are replaced by database polling (a deliberate,
  documented simplification).

Exit / revisit triggers:

- multi-user authentication or authorization;
- heavy bidirectional streaming or push requirements;
- scheduling or batching needs better served from a Python service.

If any trigger fires, the endpoint contract (`/api/channels`,
`/api/channels/[id]/run`, `/api/runs/[id]`, `/api/runs/[id]/series`,
`/api/runs/[id]/alerts`, `/api/alerts`, `/api/status`, `/api/results`)
is the seam: a FastAPI service can take it over without UI changes.
