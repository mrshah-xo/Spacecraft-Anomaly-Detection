# 0011 — Dedicated console workspace for analysis

Date: 2026-12-12
Status: Accepted

## Context

The question: should telemetry analysis live inside the narrative single-page
site, or in a separate dashboard? The site already embeds a capable analysis
stack (channel list, telemetry/detection/error charts, run panel, alert
review) as "Part II — Data" in the middle of a long marketing-education
scroll.

## Research

**How NASA itself splits the problem.** NASA Ames built Open MCT ("Open
Mission Control Technologies") as a *standalone mission-control framework*
for visualizing telemetry on desktop and mobile — used for spacecraft data
analysis and rover ops. It is a separate application, never embedded in
public content pages. DSN Now (eyes.nasa.gov/dsn) is likewise a standalone
real-time dashboard: dark full-screen app, top status strip, per-antenna
cards, live signal meters. NASA Eyes is again its own app. The public
narrative pages (mission sites, education) are separate surfaces. Industry
tooling follows the same convention (Grafana, Chronograf): analysis gets a
dedicated app frame.

**What users are familiar with.** The telemetry-operator mental model is
stable across OpenMCT/Grafana/DSN Now: a fixed left object/channel tree, a
central flexible plot area, a right inspector with metadata, and a top
status strip. Building the analysis surface to that shape means near-zero
learning cost for anyone who has touched mission tooling.

**Craft guidance from the three reference repos.**

- `meta/astryx` (Meta's design system): token-driven theming, composable
  open internals, app-frame patterns for product UI — informs the shell
  structure but its React 19/StyleX packages are not adoptable here
  (library policy: Next.js 16 + Tailwind + shadcn/ui stays).
- `heydamir/unslop`: keep the console flat and functional — hairline
  borders, real data, mono numerals; no glows, gradient chips, or decorative
  motion inside an ops surface.
- `emilkowalski/skills`: dashboards want calm, interruptible motion —
  a single ease-out fade on workspace mount, Escape as first-class exit,
  44px touch targets, focus moved into the app frame on open.

## Decision

Keep the narrative page as the newcomer front door (mission, method,
handbook), and add a dedicated **console workspace** for analysis at
`/#console`:

- URL hash `#console` is the source of truth (deep-linkable, reload-safe,
  Back exits the console like returning from an app view).
- Three-pane OpenMCT-style shell: status strip (real pipeline state),
  channels on the left, reused ChannelDetail in the center, inspector on
  the right (metadata, labeled ground-truth intervals, per-run P/R with
  one-click run loading).
- All panes reuse the existing TanStack Query caches — the console adds no
  new API surface and cannot disagree with the narrative sections.
- Below xl the inspector flows under the charts; below xl-left the channel
  list becomes a toggleable drawer, so phones keep full function.

## Consequences

- Analysis no longer requires scrolling past narrative; state (selected
  channel/run) persists across both surfaces via the shared zustand store.
- The single-route constraint of the deployment is respected — the console
  is a mode of `/`, not a new route.
- Escape/Back/Exit-console all leave the app frame; the footer exists only
  on the narrative surface (the console is chrome-less by design).
