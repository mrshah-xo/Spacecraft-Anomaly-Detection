# ADR-0008: Armstrong rebrand — typography, categorization, palette

- Status: Accepted
- Date: 2026-12-03
- Supersedes: visual language of ADR-0005 (liquid-glass header), ADR-0006
  (premium reskin, Direction A tokens), ADR-0007 (horizon hero). Those ADRs
  remain as history; their artifacts are removed or retired in place.

## Context

The project owner rejected the previous interface: "I do not like the whole
typography fonts of this page and all of the things are not categorized."
Direction: redesign using the uploaded Website Blueprint PDF (numbered
sections, tables, step rows) and the Lovart branding PDF (one heading font +
one body font, small palette, consistency); the uploaded banner PNG is the
brand (black sheet, white line art, one red accent, italic light display);
the app is named **Armstrong**; the redesign must strictly apply four skill
repositories (heydamir/unslop, multica-ai/andrej-karpathy-skills,
emilkowalski/skills, benjitaylor/skills) combined; DESIGN.md must be
upgraded, not patched.

## Decision

1. **Name**: the product is "Armstrong" (metadata, header wordmark, footer,
   favicon reticle). The descriptive line "Spacecraft Anomaly Detection"
   stays as the category.
2. **Typography** (three roles, no overlap):
   Poppins 300 italic = display only (banner's face); Poppins 600 =
   headings; IBM Plex Sans = body/interface; IBM Plex Mono = telemetry,
   indexes, figures (tabular). Geist is removed.
3. **Palette**: neutral ink surfaces on near-black (#0A0A0B dark, default)
   or drafting paper (#F3F2EF light); ONE accent — the banner red
   (#D2453B dark / #A9352D light) — reserved for anomaly semantics and the
   chapter index numerals. Cyan/amber roles are gone; chart series are ink
   steps, red marks labeled anomalies and thresholds, flagged regions are
   neutral gray.
4. **Categorization**: the page is a numbered drawing sheet. A shared
   `SectionHeading` renders the signature eyebrow (crosshair tick + red
   index + mono kicker) for ten chapters, 00 Mission → 09 Colophon, in
   newcomer order (dataset → method → results → alerts → channels →
   explorer → guide → appendices). Header nav shrinks to five links plus
   one button (Blueprint menu rule).
5. **Hero**: the banner transposed to code — deterministic starfield,
   crosshair registration lines, dashed orbital rings, red "Anomaly
   detected" callout with leader line and node (aria-hidden illustration),
   Poppins Light Italic headline, ink-inverted primary button, italic
   watermark.
6. **Method**: unslop passes applied in order; Kowalski motion rules
   (no loops, active:scale-[0.97], named transitions); Karpathy discipline
   (hooks/props/ids untouched; sweeps delegated to two subagents with an
   exact mapping table). Aceternity vendored primitives (LiquidGlass,
   MagneticButton) are no longer used; surfaces are solid with hairlines.
7. **Docs**: DESIGN.md rewritten as the Armstrong system (v2); this ADR;
   `docs/design-references/SKILLS-SYNTHESIS.md` records the four-repo
   combination with the required unslop credit. The banner ships as
   `docs/assets/armstrong-banner.png` and is the README banner.

## Consequences

- The `#design` colophon keeps the old direction comparison as process
  evidence, relabeled "retired palette"; its "Selected" banner now names
  the Armstrong system.
- Chart legends and captions changed wording ("Red/Gray regions") to match
  the new chart semantics; ECharts wiring otherwise unchanged.
- `glow-hover`, `page-aurora`, `text-gradient`, `hairline-gradient`,
  `hero-space`, `horizon-grid`, `mission-grid`, `aurora-drift`,
  `hero-spotlight` are deleted from globals.css; no component references
  them anymore.
- The old `.hero-space`/amber-arc and Geist-based type scale cannot return
  without a new ADR. The honesty contract (red = anomaly only; "monitored,
  not diagnosed"; empty mapping registry until verified) carries over
  unchanged and is restated in DESIGN.md sections 3.3 and 11.
- Performance corrections found during browser verification, kept because
  they are craft fixes independent of the rebrand:
  1. The R3F rover canvas rendered continuously (`frameloop` default
     "always") and mounted at page load — under software rendering the
     GPU process sat at ~140% CPU even with the section off-screen. Fixed:
     `frameloop="demand"` plus a latched IntersectionObserver gate
     (`useNearViewport`, 600px margin) so WebGL initializes only as the
     reader approaches `#explorer`. Idle GPU cost now matches the page
     baseline.
  2. `html { scroll-behavior: smooth }` was removed: on software-rendered
     displays the smooth-scroll animation starves and anchor navigation
     silently never lands. Instant jumps also satisfy the Kowalski
     frequency rule (section navigation is high-frequency; no animation).
- Verified: lint, tsc, dev server 200s with live pipeline data, browser
  pass on desktop/mobile in both themes (see DESIGN.md section 12 gates).
