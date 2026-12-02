# ADR-0007: Horizon hero — space scene rebuilt to a user-supplied reference

- Status: accepted
- Date: 2026-12-03
- Scope: hero section, live-status band, `globals.css` scene utilities;
  DESIGN.md revision 2026-12-03 (section 13)

## Context

On 2026-12-03 the project owner supplied a reference screenshot (the
Aceternity "planet horizon" landing hero: near-black canvas, starfield,
faint grid, an amber atmosphere arc over a dark planet body, left-aligned
display heading with a right-hand paragraph and amber-chip CTA, and a giant
watermark bleeding off the bottom edge) and asked for the website hero to
match it. The previous hero (ADR-0006) was a split text/image layout with
stat cards inside it.

The reference aesthetic is unusually natural for this project: a glowing
planetary horizon is literally the domain (NASA spacecraft telemetry). The
amber glow maps onto the existing Direction A caution token #d9a03f; no
new hues are needed.

## Decision

1. Rebuild `sections/hero.tsx` as a pure scene, theme-independent:
   - Canvas gradient `#030507 → #05080d → #0b131e`, landing exactly on the
     dark-mode `--background` token so the scene meets the dark canvas
     seamlessly; light mode keeps the scene dark by design (space is always
     dark) while every section below keeps theme surfaces.
   - Starfield from a module-level seeded PRNG (LCG, fixed seed) so server
     and client render the identical list — no hydration mismatch. A subset
     twinkles via a keyframe disabled under `prefers-reduced-motion`.
   - Planet arc: one huge circle (3600px) whose top edge is the only visible
     part, carrying a layered box-shadow atmosphere — tight warm rim, three
     amber glow layers, plus a radial sky wash and a hotspot at the apex.
     All glow colors are alpha tints of #d9a03f.
   - Giant "ANOMALY" watermark at `text-[21vw]`, 6% white, translated 30%
     past the bottom edge and clipped — as in the reference.
   - Content follows the reference layout: badge pill, three-line display
     heading ("Watch the spacecraft. / Catch the anomaly. / Protect the
     mission."), right column with a short paragraph, the magnetic-button
     primary CTA as an amber-chip link, and the standing microcopy
     "Monitored, not diagnosed — thresholds picked without labels".
2. Move the dataset stat cards and the Hundman reference strip out of the
   hero into a new `sections/mission-overview.tsx` band directly below.
   The `#overview` anchor moves with the numbers; the hero stays a clean
   scene. No data or hook changes — the same `useStatus` feed renders.
3. Extend the scene behind the sticky liquid-glass header via a -3.5rem
   pull-up on the hero, so the glass bar refracts the starfield. The header
   itself is unchanged.
4. New `globals.css` utilities: `.hero-space` (canvas gradient),
   `.horizon-grid` (masked lattice), `.star-twinkle` (reduced-motion-safe).
   All decorative layers are `aria-hidden` and pointer-inert; nothing
   telemetry-bearing is decorated (honesty constraint of sections 10–12
   stands).

## Consequences

- The hero image `/hero.jpg` and the hero caption liquid-glass instance from
  ADR-0006 are no longer used by the hero; the asset stays for other
  surfaces. Liquid-glass instances remain: sticky header and the 3D explorer
  hover readout.
- The scene is fixed-height (min 94svh) and clipped; on short viewports the
  content padding keeps the arc below the text. Verified at 1440x900 and
  390x844, in both themes, plus CTA anchor navigation into the 3D explorer.
- Turbopack's persistent dev cache served a stale `globals.css` transform
  after the edit (TSX recompiled, CSS did not). Clearing `web/.next` and
  restarting the dev server resolved it; noted here because it will recur
  for any CSS-only edit on this setup.
