# ADR-0009: ASTRO rebrand — brand package adoption, flat token system, categorized IA

- Status: Accepted
- Date: 2026-12-06
- Supersedes: ADR-0008 (Armstrong ink-and-red system), and by extension the
  visual languages of ADR-0005/0006/0007. Those ADRs remain as history.

## Context

The owner supplied an ASTRO brand design package (MrDesign.md output:
`docs/brand/tokens.json`, `docs/brand/design-package.md`) plus three logo
assets and declared a full redesign of the whole app:

- "Bold Astro Orbit Star Logo.png" is the favicon.
- "Futuristic ASTRO Orbital Logo (2).png" (white artwork) and
  "Futuristic ASTRO Orbital Logo (3).png" (black artwork) are the dark-mode
  and light-mode wordmarks.
- The package sets hard style flags: glass=false, glow=false,
  gradientHero=false, softAmbient=false — i.e. the flat Deep Space system
  replaces the ink-and-red drawing-sheet identity.
- The four skill repositories (unslop, karpathy-skills, emilkowalski/skills,
  benjitaylor/skills) remain governing method sources (SKILLS-SYNTHESIS.md).
- DESIGN.md must be upgraded, not patched.

## Decision

1. **Name**: the product is "ASTRO" (metadata, header wordmark, footer,
   favicon, README). "Spacecraft Anomaly Detection" stays as the category
   line.
2. **Tokens** (`globals.css` rewritten 1:1 from the package):
   dark/default = Deep Space `#181616`, ink `#E7E7E7`, panels `#2A2A2A`,
   hairlines `#3A3A3A`; light = Sky Mist `#F5F9FF` with white cards and
   Deep Azure `#111827` ink. Sky Blue `#4A90E2` is the single interactive
   accent with Deep Azure `#111827` text on it (package contrast 5.39:1);
   Electric Teal `#00D9FF` is reserved for alert highlights
   (`--color-info`); package success `#4CAF50` is bound as
   `--color-success` (dark) with an AA-darkened `#2E7D32` (light);
   destructive stays `#F44336` (dark) / `#D3382E` (light).
3. **Typography**: Space Grotesk 600/700 (headings, −0.02em) + Inter
   400–600 (body, lh 1.6) + JetBrains Mono 400/500 (the package's declared
   code/data substitute: telemetry, indexes, figures, tabular-nums).
   Poppins/IBM Plex are removed.
4. **Radius**: `--radius: 6px` so shadcn sm/md/lg/xl compile to the
   package's 4/6/8/10 ladder; card interiors stop at `rounded-lg`.
5. **Elevation**: flat. Hairlines and surface steps separate; shadows only
   at the floating level. All glass/aurora/glow artifacts removed — the
   vendored `magnetic-button.tsx` and the retired
   `design-directions.tsx`/`design-previews.tsx` are deleted; `logo.svg`
   is replaced by the App-Router `icon.png`/`apple-icon.png`.
6. **Hero**: flat Deep Space sheet — plotting lattice, deterministic
   starfield (seeded PRNG, unchanged technique), one dashed orbital ring
   quoting the logo's orbit, a package-spec alert-card illustration (4px
   danger bar, hairline, real dataset vocabulary, aria-hidden), Space
   Grotesk headline from the package's preview copy ("Detect spacecraft
   anomalies before they become critical."), Sky Blue primary CTA, and a
   three-item spec strip. The amber atmosphere arc, giant watermark,
   crosshair registration and italic display treatment are retired with
   ADR-0008's banner.
7. **IA categorization**: five named parts (MISSION / DATA / DETECTION /
   TOOLS / HANDBOOK) announced by a new `PartDivider` hairline component;
   chapters renumbered 01 overview · 02 channels · 03 method · 04 results
   · 05 alerts · 06 explorer · 07 guide · 08 readme. Section order changed
   (data now precedes detection). Header nav: Overview, Channels, Method,
   Results, Guide + "Live alerts" button. The SectionHeading signature is
   a four-point star (echoing the favicon) with the index in Sky Blue —
   red indexes are gone because red now means anomaly only.
8. **Charts**: `chart-theme.ts` values re-tuned to the new neutrals (ink
   ladder unchanged conceptually); `SERIES_COLORS.rose` → `#dc3b31`,
   greens re-bound to the package success; every ad-hoc hex in chart files
   routed through tokens; all `emerald-*` utilities replaced by
   `text-success`/`bg-success`/`border-success`.
9. **Docs**: DESIGN.md rewritten as v3 (the ASTRO system, sections 0–13
   including the unslop credit and the anti-slop checklist);
   `docs/design-references/SKILLS-SYNTHESIS.md` updated with the package
   as a fifth source; the package files are archived under `docs/brand/`;
   the README banner is the composed `docs/assets/astro-banner.png`
   (Deep Space, white wordmark, Sky Blue rule, mono taglines).

## Consequences

- ADR-0008's red-index accent rule is inverted: indexes are Sky Blue; red
  is anomaly/danger only. All sweep tasks applied this mapping
  (method/guide step numbers, run-panel caution, key-step border).
- The honesty contract carries over unchanged: "monitored, not
  diagnosed", empty mapping registry until verified (verified = 0), mesh
  names are not component claims, SMAP shows the mission notice, no
  thresholds tuned on labels.
- The hero remains theme-independent (space is dark) while every section
  below honors both themes; light mode is a first-class Sky Mist surface.
- Performance guards from ADR-0008 are preserved verbatim:
  `frameloop="demand"` + latched IntersectionObserver for the WebGL scene,
  instant anchor jumps.
- `docs/assets/armstrong-banner.png` is retired (deleted); the README
  carries `astro-banner.png`.
- Turbopack note (ADR-0007) still applies: token-only CSS edits can serve
  stale CSS until `web/.next` is cleared.
