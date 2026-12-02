# DESIGN.md — SpaceGuard visual system (Direction A: Mission Console)

- Status: frozen
- Date: 2026-12-01
- Selection evidence: the three-direction comparison on the dashboard
  (`#design` section, source:
  `web/src/components/sections/design-directions.tsx`); decision recorded
  by the user in chat on 2026-12-01.
- Process authority: DESIGN-DOC sections 3, 4, 7, 8, 9. After this freeze,
  concepts are not mixed: no paper-editorial patterns from Direction B and
  no soft-card patterns from Direction C unless this document is revised
  through a new decision record.

## 1. Concept

A dark flight-control room. Deep navy surfaces, hairline instrument
panels, monospaced numerals. Every pixel is instrumentation. The product
promise (calm, credible mission-operations visualization) is expressed
through density, restraint, and strict color discipline -- not through
decoration.

## 2. Color tokens

Values are authoritative; do not invent ad-hoc shades. Semantic tokens
live in `web/src/app/globals.css`; the raw roles below are the source of
truth for both modes.

### 2.1 Dark mode (default)

| Token | Hex | Role |
| --- | --- | --- |
| `background` | `#0B131E` | page surface |
| `card` | `#101B2A` | panels, tiles |
| `popover` | `#0E1826` | dropdowns, tooltips |
| `border` | `rgba(148,163,184,0.14)` | hairline panel borders |
| `foreground` | `#D6DEE8` | body text (AA on all surfaces) |
| `bright` | `#EAF0F6` | headings, key numerals |
| `muted-foreground` | `#8CA0B3` | labels, captions (AA at 11px+ on navy) |
| `primary` / nav | `#4CC9D4` | navigation, active states, neutral telemetry, model accents |
| `caution` | `#D9A03F` | amber caution states, flagged-region outlines |
| `anomaly` | `#E35D5D` | red, reserved exclusively for anomaly states |
| `healthy` | `#34D399` | green, reserved exclusively for healthy/done states |
| `neutral series` | `#94A3B8`, `#64748B` | secondary chart series |

### 2.2 Light mode ("daylight console")

| Token | Hex | Role |
| --- | --- | --- |
| `background` | `#F2F4F6` | page surface |
| `card` | `#FFFFFF` | panels |
| `border` | `#DCE1E6` | hairlines |
| `foreground` | `#1F2937` | body text |
| `muted-foreground` | `#5B6670` | labels (AA on white) |
| `primary` / nav | `#0E7C8C` | navigation, active states (AA for text on white) |
| `caution` | `#96650D` | amber caution text (AA on white); fills may use `#D9A03F` |
| `anomaly` | `#C0362C` | red anomaly states |
| `healthy` | `#2E7D32` | green healthy states |

### 2.3 Color discipline (non-negotiable)

1. Red (`anomaly`) appears only where an anomaly is meant: severity chips,
   event bands, error markers, destructive actions. Never for decoration,
   charts of neutral data, or focus rings.
2. Green (`healthy`) appears only for healthy/done/positive states.
3. Cyan (`primary`) is the only large-area accent: nav, selection,
   telemetry/model curves, links, eyebrows.
4. Amber (`caution`) marks warning and unreviewed states.
5. Every alert state communicates with icon/shape AND text AND color, so
   no state relies on hue alone (WCAG 2.2 AA, DESIGN-DOC section 8).

## 3. Typography

| Role | Family | Size / weight | Notes |
| --- | --- | --- | --- |
| Page title | sans (Geist Sans) | 1.5–1.875rem, 600 | `tracking-tight` |
| Section title | sans | 1.125–1.5rem, 600 | |
| Eyebrow / micro-label | mono (Geist Mono) | 11px, uppercase, `tracking-[0.2em]` | cyan |
| Body | sans | 0.875rem, 400 | `leading-relaxed` |
| Metric value | mono | 1.5–2rem, 600 | `tabular-nums` mandatory |
| Dense telemetry metadata | mono | 10–11px | `tabular-nums` |

Rules: numerals are always monospaced tabular. Micro-labels are always
uppercase mono with wide tracking. No serif anywhere (that was Direction
B). Sans carries prose; mono carries machine data.

## 4. Layout and shape

- Max width `max-w-7xl`, gutters `px-4 sm:px-6`; section rhythm
  `py-16 sm:py-20`.
- Panels are rectangles with 2px-base radii (`--radius: 0.25rem`):
  `rounded-sm` for inner elements, `rounded-md` maximum for chips/buttons.
  No pill-shaped large containers, no soft card shadows (Direction C).
- Hairline `border` everywhere; elevation is expressed by surface tone
  steps (`background` -> `card` -> `popover`), never by glow or blur.
  No glassmorphism.
- Charts sit inside `card` panels with mono 8–9px axis text via
  `getChartTokens()` chrome.

## 5. Component states

- **Buttons**: primary = cyan fill with navy text; secondary = hairline
  border, card surface; destructive = anomaly red. Hover: surface-tone
  shift, 150 ms; focus: `ring-ring` 2px, always visible.
- **Chips/badges**: hairline border + 8–10% tinted fill + colored text;
  always include an icon or shape for severity.
- **Alert rows**: severity square (red point / amber contextual) +
  mono channel ID + sample index + z score; anomaly rows never rely on
  color alone (the square is a shape, text carries the kind).
- **Selection**: cyan left bar or cyan hairline border + 8% tint.
- **Charts**: neutral telemetry in slate/cyan, expert-labeled regions
  red 12–14% fill, detector-flagged regions amber 10% fill with amber
  hairline; threshold dashed hairline.

## 6. Motion

- Animate only `transform` and `opacity`; 150–250 ms; ease-out.
- No pulsing, blinking, or pinging elements (DESIGN-DOC section 8; the
  old `animate-ping` pipeline dot is replaced by a static dot whose color
  carries state).
- Every animated element must have a static equivalent under
  `prefers-reduced-motion: reduce`; `disableTransitionOnChange` stays on
  the theme provider.
- Page transitions: none (instant section jumps; anchor scrolling is
  browser-native smooth with `scroll-margin-top` for the sticky header).

## 7. Responsive rules

- Mobile-first; breakpoints `sm 640 / md 768 / lg 1024 / xl 1280`.
- Dense two-pane explorers collapse to stacked panels below `lg`; the
  channel list becomes a full-width list above the detail panel.
- Micro-labels never render below 10px on mobile.
- Interactive targets >= 44px (`min-h-11` on rows/buttons).
- The future 3D viewport becomes a deliberate full-width panel on
  narrow screens, never squeezed beside dense data (DESIGN-DOC section 8).

## 8. Anti-patterns (bad -> good teaching pairs)

1. BAD: purple gradient hero text. GOOD: cyan accent words on navy.
2. BAD: red chart line for neutral telemetry. GOOD: slate/cyan series;
   red only on the event band.
3. BAD: pulsing glow dot for "live". GOOD: static dot + text state
   ("running" / "done"), shape carries meaning.
4. BAD: glassmorphism panels over a starfield. GOOD: flat panels with
   hairline borders on stepped surfaces.
5. BAD: invented component names ("reactor wheel RPM"). GOOD: channel ID
   + "component mapping unavailable" until a verified mapping exists.
6. BAD: metric gauges with made-up percentages. GOOD: real dataset
   counts and paper-reference metrics with explicit provenance.

## 9. Quality gates (from DESIGN-DOC section 3 step 8 and section 8)

- Worst-case data pass per screen: empty datasets, missing values,
  one-letter and very long channel IDs, NaN gaps, huge numbers,
  zero-anomaly channels, slow networks, WebGL failure (when the 3D
  explorer ships), audio disabled.
- Desktop / tablet (768px) / mobile (390px) screenshot review before a
  reskin checkpoint is accepted.
- Final subtraction pass: remove decorative lines, boxes, labels, and
  motion that do not improve understanding.

## 10. Attribution

Third-party assets (for example the Curiosity GLB planned for the 3D
explorer) require an attribution note in this file and in the component's
directory, mirroring the stageshow NOTICE pattern
(`docs/design-references/REFERENCE-REVIEW.md` section 1). Nothing from
the reference repositories is copied into the app.

Recorded asset: Curiosity Rover (MSL) "(Clean)" by NASA/JPL-Caltech, from
NASA 3D Resources (github.com/nasa/NASA-3D-Resources @ 11ebb4e), whose README
states the collection is "free and without copyright" (usage guidelines:
https://www.nasa.gov/nasa-brand-center/images-and-media). Shipped as
`web/public/models/curiosity.glb` (SHA256 cf7c415062bab103f9debd63586664ae8ac2af393cbef4f41c5a7013fe9dfb50).
Full provenance and processing record: `assets/3d/ATTRIBUTION.md`;
in-app note rendered under the explorer viewport; component-directory note in
`web/src/components/3d/ATTRIBUTION.md`.

## 11. Revision 2026-12-02 — liquid glass header (user direction)

The project owner directed replacing the generic `backdrop-blur`
glassmorphism on the sticky header with the real liquid-glass material:
the Aceternity primitive from the shadcn registry
(`@aceternity/liquid-glass-demo`), vendored as
`web/src/components/ui/liquid-glass.tsx` (code ownership, shadcn model).
Decision record: `docs/decisions/0005-liquid-glass-header.md`.

Scope of the revision: the sticky header surface only. Everything else in
section 4 stands unchanged — panels, cards, charts, and the 3D explorer
viewport remain flat hairline instruments; anti-pattern 4 continues to ban
glassmorphism on all non-header surfaces.

Constraints carried over unchanged:

1. Color discipline (section 2.3): the glass is a neutral material; no red,
   green, or amber decoration; tokens unchanged.
2. Legibility: refraction bends only what scrolls behind the bar; text on
   the bar stays crisp; the hairline border is retained.
3. Motion (section 6): the effect is static refraction. No autonomous
   animation, no pulsing; the primitive animates nothing on its own.
4. Accessibility: the primitive falls back to frosted glass where
   `backdrop-filter: url(#…)` is unsupported (Safari, Firefox) and to an
   opaque surface under `prefers-reduced-transparency: reduce`. Its authored
   fallback tones (white/70, neutral-900/60) serve those accessibility paths
   only and are not new design tokens.
5. Header parameters are restrained (scale 22, aberration 1.5, bevel 10,
   frost 1.0, tint 0.06, radius 0) plus a `bg-background/75` tone layer so
   the bar keeps token-true contrast on both themes while content refracts
   beneath it: an instrument bezel, not an effect show.

## 12. Revision 2026-12-02 — premium reskin (user direction)

The project owner directed installing the Aceternity magnetic button
(`@aceternity/magnetic-button-demo` via the shadcn registry) and redesigning
the entire interface to a premium finish. The `ai-visibility-landing-page`
template was requested in the same instruction but is a licensed Aceternity
product behind registry authentication; it was not installed and no attempt
was made to bypass the license. Decision record:
`docs/decisions/0006-premium-reskin-aceternity-primitives.md`.

This revision supersedes the "header-only" scope of section 11 and extends
the restrained depth language to the whole page, without touching any token
in section 2:

1. Depth layer (page backdrop): a fixed `.page-aurora` wash — teal aurora
   above the fold, faint amber ember right, soft teal wash at the bottom —
   plus a slow-drifting second sheet that is disabled under
   `prefers-reduced-motion`. Both are alpha tints of the existing palette
   (cyan #4cc9d4, amber #d9a03f); no new hues.
2. Gradient headline: `.text-gradient` (teal core warming to amber) on the
   hero span, with light-mode stops (`#0e7c8c → #a56d13`) and dark-mode
   stops (`#a5f3fc → #e0b25c`) defined as CSS variables so the gradient is
   a tint system, not a new color.
3. Glow-on-hover: `.glow-hover` adds a cyan edge plus a soft outer shadow on
   instrument cards (guide, method, explorer rails, README). Elevation is
   feedback on interaction, not resting decoration — anti-pattern 3 stands.
4. Liquid glass instances (vendored primitive, restrained parameters):
   sticky header (unchanged), hero image caption bar, 3D explorer hover
   readout. Both new instances are caption/readout bars whose refraction
   bends imagery or the WebGL scene behind them; text on them stays crisp.
5. Magnetic button: vendored Aceternity primitive, adapted (className
   passthrough, optional hover field, token color). Used once — the hero
   primary CTA — with the demo's dashed hover field disabled; motion is
   pointer-driven (spring 150/25/0.1), never autonomous.
6. Section rhythm: every section header now uses one shared `SectionHeading`
   (hairline tick + mono kicker + tracking-tight title, whileInView reveal).
7. Footer: flat top border replaced by a gradient hairline; frosted tone
   layer. Sticky-footer behavior (mt-auto) unchanged.
8. The `motion` package returns as a runtime dependency: the magnetic
   button primitive imports `motion/react`. ADR-0005 step 2 removed it for
   the liquid-glass demo; ADR-0006 reinstates it with a used-by justification
   (SYSTEM-ARCHITECTURE-DOC section 12).

Honesty constraints unchanged: gradient text, aurora washes, and glow
hovers decorate chrome only — never telemetry, verdicts, or the 3D rover.
No part of the model glows; the hover readout content and mapping-registry
language are byte-identical to section 10's contract.

## 13. Horizon hero (revision at user direction, 2026-12-03)

The hero was rebuilt to match a user-supplied reference (Aceternity
"planet horizon" landing): a near-black space scene with a starfield, a
faint console lattice, an amber atmosphere arc over a dark planet body,
and a giant watermark bleeding off the bottom edge. Replaces the split
text/image hero of section 12. Decision record:
`docs/decisions/0007-horizon-hero-space-scene.md`.

1. Palette discipline: the arc glow is alpha tints of the Direction A
   amber token #d9a03f (rim highlight, three glow layers, sky wash); the
   canvas gradient lands on the dark token #0b131e so dark mode is
   seamless and the scene is theme-independent — space is always dark;
   every section below keeps the theme surfaces. No new hues.
2. Deterministic starfield: a module-level seeded PRNG renders the
   identical star list on server and client (no hydration mismatch);
   a few stars twinkle via a reduced-motion-safe keyframe. Stars, grid,
   windows, watermark, and the planet arc are aria-hidden decorative
   chrome — nothing telemetry-bearing is decorated.
3. Content layout follows the reference: badge pill (NASA SMAP · MSL |
   per-channel LSTM), a three-line display heading, and a right column
   with a short paragraph plus the primary CTA — the vendored magnetic
   button wrapped around an amber-chip link (the only amber-fill element,
   echoing the reference's accent chip). "Monitored, not diagnosed"
   remains the visible microcopy.
4. The dataset stat cards and reference-results strip moved out of the
   hero into a new `MissionOverview` band directly below (the `#overview`
   anchor now lands on the numbers). The hero keeps the scene clean.
5. The scene extends behind the sticky liquid-glass header via a -3.5rem
   pull-up, so the bar refracts the starfield as in the reference.
