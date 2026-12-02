# ADR-0005: Liquid glass on the sticky header, by user direction

- Status: accepted
- Date: 2026-12-02
- Scope: site header visual treatment; DESIGN.md revision 2026-12-02
  (section 11)

## Context

DESIGN.md (Direction A, frozen 2026-12-01) banned glassmorphism; the sticky
header nonetheless used the generic `bg-background/85 backdrop-blur`
treatment — translucent blur, no refraction. On 2026-12-02 the project owner
directed: install the real liquid glass instead of glassmorphism, via the
shadcn registry item `@aceternity/liquid-glass-demo`. DESIGN-DOC section 4
requires avoiding *excessive* glassmorphism and DESIGN.md's own header allows
revision through a decision record, so this change is recorded rather than
silently mixed in.

## Decision

1. Vendor the Aceternity primitive via the shadcn CLI as
   `web/src/components/ui/liquid-glass.tsx` (shadcn code-ownership model; no
   runtime dependency added — the primitive uses only React DOM APIs and the
   project's `cn` util).
2. Delete the accompanying `liquid-glass-demo.tsx` block (it hotlinks an
   external screenshot and drags in a `motion` package) and remove the
   `motion` dependency it introduced. Unused dependencies are forbidden by
   SYSTEM-ARCHITECTURE-DOC section 12.
3. Apply the primitive as the sticky header's background surface with
   restrained parameters (radius 0, bevelDepth 10, scale 22, aberration 1.5,
   frost 1.0, tint 0.06) plus a `bg-background/75` tone layer, which keeps
   the bar on the design token and preserves header text contrast while
   page content refracts beneath it: a rectangular instrument bezel, not an
   effect showpiece. The generic `backdrop-blur` classes are removed. Header
   semantics (`<header>`), hairline border, and z-order are preserved; the
   glass layer is `pointer-events-none` and `aria-hidden`.
4. Scope is header-only. All other surfaces stay flat per DESIGN.md section 4;
   DESIGN.md section 8 anti-pattern 4 remains in force outside the header.

## Consequences

- Chromium renders true Snell's-law refraction of the content scrolling
  behind the bar. Safari/Firefox get a frosted fallback; users with
  `prefers-reduced-transparency` get an opaque surface. The primitive's
  authored fallback tones are accessibility fallbacks, not new tokens.
- The displacement map rebuilds on header resize (ResizeObserver + blob URL
  regeneration). Cost is one small canvas encode per resize; there is no
  per-frame cost beyond the single `backdrop-filter` composite.
- One vendored file now carries upstream fixes; updates are deliberate
  re-vendorings, not automatic.
- Lint: the vendored code needed one mechanical change (capability detection
  moved into a rAF callback to satisfy `react-hooks/set-state-in-effect`);
  behavior is unchanged apart from a one-frame deferral.

## Exit-triggers

Revert this decision (and DESIGN.md section 11) if: header navigation
legibility degrades over busy telemetry scroll on any supported browser;
profiling shows compositor jank attributable to the header filter on
low-end devices; or the project owner changes direction.
