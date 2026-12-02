# DESIGN.md — Armstrong visual system

- Status: frozen
- Date: 2026-12-03
- Supersedes: all previous revisions of this file (Direction A "Mission
  Console", sections 1–13, 2026-12-01/03). The comparison evidence remains
  on the page (`#design`) as process history, relabeled "retired palette".
- Governing sources: the four skill repositories and two reference PDFs
  named in section 0, and the brand banner (`docs/assets/armstrong-banner.png`).
- Decision record: `docs/decisions/0008-armstrong-rebrand.md`.
- Method summary: `docs/design-references/SKILLS-SYNTHESIS.md`.

## 0. Method — what this system is built from

The Armstrong system is the combination, applied strictly, of:

1. **unslop** (github.com/heydamir/unslop, CC BY 4.0 — credit kept). The
   working method: audit, direction first, then nine passes in order
   (spacing → color → icons → copy → type → layout → details → visuals →
   motion). Its checklist is the review gate.
2. **Karpathy coding guidelines** (github.com/multica-ai/
   andrej-karpathy-skills). Small diffs, no cleverness, code that a reader
   can follow; every edit keeps hooks/props/ids identical.
3. **Emil Kowalski design-engineering skills** (github.com/emilkowalski/
   skills). Motion decision framework (frequency → purpose → easing),
   press/hover state craft, `scale(0.97)` active states, exits faster than
   entrances.
4. **Benji Taylor stageshow** (github.com/benjitaylor/skills). Faux-product
   framing rules used by the hero callout and scene: real vocabulary,
   restrained strings, no stock-AI iconography.
5. **The Website Blueprint** (uploaded PDF, Ganesh Debnath). The numbered
   chapter system (`01 · THE PROBLEM` eyebrows), bold geometric headings,
   bordered step rows, table-first data presentation, and the sticky-menu
   rule (3–5 in-page links, the button travels with the visitor).
6. **Branding with Lovart** (uploaded PDF). Branding principles: one font
   for headings and one for body, a small palette with one accent,
   consistency over trends, recognition not novelty.
7. **The brand banner** (`docs/assets/armstrong-banner.png`). The visual
   source of truth: black drawing sheet, white engineering line art, one
   red alert accent, italic light display type.

## 1. Direction (unslop five lines)

- **Product.** Armstrong — per-channel LSTM anomaly detection on NASA
  SMAP/MSL telemetry, for mission-operations engineers who review every
  flagged event.
- **Character.** Instrumented, precise, mission-calm.
- **World.** Apollo-era mission control and engineering drawings: black
  sheets, white line work, mono labels, plotting lattices, a single red
  master-alarm lamp.
- **Moments.** (1) The hero scene — the banner transposed: crosshair
  registration, dashed orbital rings, the red ANOMALY DETECTED callout.
  (2) The live telemetry charts and the 3D rover — the product itself.
- **Signature.** The crosshair mark and the numbered chapter index
  (`01 · DATASET`) — they appear in section headings and nowhere else;
  red appears only for anomalies and the index numerals.

## 2. Brand

- Name: **Armstrong** (the Apollo 11 LM commander; the banner draws the
  lunar module). Page title, header wordmark, footer, metadata all carry it.
- Wordmark: Poppins 600 for the header; the banner's Poppins Light Italic
  is reserved for display moments (hero headline, watermark).
- The banner image ships as `docs/assets/armstrong-banner.png` and is the
  README banner. It is the palette and composition reference, not an in-page
  asset (the hero is rebuilt in code, not screenshotted).

## 3. Color tokens

Values are authoritative; they live in `web/src/app/globals.css`. Both
modes share one rule: **surfaces and text are neutral; the only hue is the
banner red, and it means anomaly.**

### 3.1 Dark mode (default) — "Mission Console"

| Token | Hex | Role |
| --- | --- | --- |
| `background` | `#0A0A0B` | page canvas (near-black, banner black) |
| `card` | `#131314` | panels, tiles |
| `popover` | `#171718` | dropdowns, tooltips |
| `border` | `rgba(237,235,232,0.10)` | hairlines |
| `foreground` | `#EDEBE8` | body text, engineering-white ink |
| `muted-foreground` | `#999690` | labels, captions |
| `primary` | `#EDEBE8` | primary buttons (ink fill, dark text) |
| `destructive` | `#D2453B` | THE accent — anomalies, section indexes |
| `healthy` | toned `emerald-500/80` | healthy/done/positive states only |

### 3.2 Light mode — "Flight Drawing"

| Token | Hex | Role |
| --- | --- | --- |
| `background` | `#F3F2EF` | warm drafting paper |
| `card` | `#FFFFFF` | panels |
| `border` | `#DDDAD4` | hairlines |
| `foreground` | `#141312` | near-black ink |
| `muted-foreground` | `#6E6B66` | labels |
| `primary` | `#141312` | primary buttons (ink fill, paper text) |
| `destructive` | `#A9352D` | THE accent — anomalies, section indexes |

### 3.3 Color discipline (non-negotiable)

1. Red (`destructive`) appears only where an anomaly is meant — severity
   chips, event bands, error markers, destructive actions — plus the chapter
   index numerals and the hero callout illustration. Never decoration,
   never neutral chart data, never focus rings.
2. Green (toned emerald) appears only for healthy/done/positive states.
3. No second accent exists. Old cyan/amber roles are gone; what was cyan is
   ink (`foreground`/`muted-foreground`), what was amber caution is either
   red (anomaly semantics) or neutral.
4. Every alert state communicates with icon/shape AND text AND color —
   no state relies on hue alone (WCAG 2.2 AA).
5. Chart series sit in ink steps (see section 7); red marks labeled
   anomalies and thresholds only.

## 4. Typography

Three families, three roles, no overlap (Lovart principle: one heading
font, one body font; unslop addition: a mono for figures and meta):

| Role | Family | Weight | Notes |
| --- | --- | --- | --- |
| Display (hero, watermark) | Poppins | 300 italic | the banner's face; large sizes only |
| Headings (h1–h3, card titles) | Poppins | 600 | `font-display font-semibold`, tracking -0.01em |
| Body + interface | IBM Plex Sans | 400–500 | 0.875–0.9375rem, `leading-relaxed` |
| Telemetry, indexes, figures | IBM Plex Mono | 400–600 | `tabular-nums` mandatory on all numerals |
| Chapter eyebrow | IBM Plex Mono | 500, 11px | uppercase `tracking-[0.16em]`; index numeral in red |

Rules: weights stay within 300–600; hierarchy comes from size and color,
not heavier weights. Sentence case everywhere except the chapter eyebrows
and mono technical tags (the banner's "ANOMALY DETECTED" voice). No
italic for emphasis outside the display role. No gradient text.

## 5. Numbered chapter system (the categorization fix)

The page reads as a numbered drawing sheet; each section is one chapter
rendered through the shared `SectionHeading` (`web/src/components/sections/
section-heading.tsx`):

| # | id | Kicker | Content |
| --- | --- | --- | --- |
| 00 | — | Mission | Hero scene |
| 01 | `#overview` | Dataset | Stat cards + Hundman reference strip |
| 02 | `#method` | Method | Pipeline steps (numbered rows, left rule) |
| 03 | `#results` | Results | Aggregate chart + per-channel table |
| 04 | `#alerts` | Alerts | Live alert feed |
| 05 | `#channels` | Channels | Channel browser + detection charts |
| 06 | `#explorer` | Explorer | 3D Curiosity rover |
| 07 | `#guide` | Guide | Newcomer guide (numbered steps) |
| 08 | `#readme` | Handoff | README generator (appendix) |
| 09 | `#design` | Colophon | Design-system record (appendix) |

- The eyebrow is the signature: crosshair tick + red index + mono kicker.
  Nothing else on the page repeats that pattern.
- Step lists (method, guide) are numbered rows with a thin left rule
  (`border-l-2 border-l-foreground/20`); the single key step (thresholds
  picked without labels) carries `border-l-destructive`.
- Stat cards are numbers: label, big mono figure, sub-line. No icons
  filling space.
- Header nav carries five links only (Dataset, Method, Results, Explorer,
  Guide) plus the "Live alerts" button — Blueprint rule: every extra link
  is an exit.

## 6. Chrome

- **Header**: sticky, opaque `bg-background`, hairline bottom border.
  Reticle mark (crosshair ring, red center lamp), Poppins wordmark, five
  nav links, pipeline pill (real pipeline state), theme toggle, one button.
  No glassmorphism (the Aceternity liquid-glass header was removed with
  the premium reskin it belonged to).
- **Footer**: hairline top border; wordmark + dataset attribution left,
  live UTC clock + credit right; `mt-auto` sticky-footer behavior and the
  safe-area inset unchanged.
- **Cards**: solid `bg-card`, hairline border, no glow, no blur, no hover
  on non-interactive cards. Elevation is a surface-tone step, never a
  shadow. `--radius: 0.375rem`.
- **Focus**: `ring-ring` 2px, always visible; ring is neutral ink, not red.

## 7. Charts

- Chart chrome via `getChartTokens()` (`chart-theme.ts`) matches the page
  tokens exactly (axis, splitline, text, tooltip).
- Series are ink steps: bright ink = primary series (test telemetry, LSTM
  bars), dim ink = baseline/secondary, mid gray = prediction and smoothed
  error.
- Red (`#c23a32` fixed) marks expert-labeled regions (14% fill) and
  threshold/reference lines only. Detector-flagged regions are neutral
  gray fill + outline. The legend copy says "Red regions"/"Gray regions".
- One emphasis per chart; no rainbow series, no glowing bars.

## 8. Motion

Kowalski framework: frequency → purpose → easing.

- Animate only `transform` and `opacity`; named transitions, never
  `transition: all`; 150–250 ms; `ease-out` for entrances; exits faster.
- Press feedback: `active:scale-[0.97]` on buttons (150 ms ease-out).
- Entrances: one fade-rise per section heading (whileInView, once,
  350 ms) and one on the hero. No loops: the star-twinkle keyframe and the
  old breathing logo were the exceptions and are reduced-motion-safe /
  removed respectively.
- No pulsing, pinging, or magnetic-pointer gimmicks (the vendored
  MagneticButton was removed with the reskin).
- `prefers-reduced-motion: reduce` keeps opacity/color transitions, drops
  movement; `disableTransitionOnChange` stays on the theme provider.

## 9. Responsive + accessibility

- Mobile-first; breakpoints `sm 640 / md 768 / lg 1024 / xl 1280`;
  max width `max-w-6xl` (hero, header, footer) with `px-4 sm:px-6`.
- Dense two-pane explorers stack below `lg`; the channel list becomes a
  full-width list above the detail panel.
- Interactive targets ≥ 44px; micro-labels never below 10px.
- Hero scene layers and the callout illustration are `aria-hidden` and
  pointer-inert; the callout is decorative (it duplicates the real alert
  feed) and carries illustrative dataset vocabulary (Channel P-2), not a
  live claim.
- Semantic landmarks (`header`/`main`/`footer`/`section` + `aria-labelledby`)
  unchanged from the previous system.

## 10. Hero scene

The banner transposed to code (`web/src/components/sections/hero.tsx`):

1. Near-black gradient sheet (`#050506 → #0A0A0B`), theme-independent —
   space is always dark; sections below keep theme surfaces.
2. Deterministic starfield: module-level seeded PRNG (seed 19690720) so
   server and client render identical stars — no hydration mismatch.
3. Crosshair registration lines (vertical + horizontal, 5% white) with a
   ringed center node — the drawing-sheet signature.
4. Two dashed orbital rings, right of center, partially clipped.
5. The red callout: bordered box, mono uppercase "Anomaly detected",
   leader line, node dot — the only red in the scene plus its dot.
6. Poppins Light Italic display headline, mono facts line, ink-inverted
   primary button (white on dark, black on light — token-driven) + one
   secondary ghost button, honesty microcopy, guide link.
7. "Armstrong" watermark, italic light, bleeding off the bottom edge.

## 11. Anti-patterns (bad → good)

1. BAD: gradient text, aurora washes, glow hovers, glass panels. GOOD:
   quiet neutral chrome; richness lives in the charts and the scene.
2. BAD: red for neutral telemetry. GOOD: ink series; red only on labeled
   bands and thresholds.
3. BAD: pulsing "live" dots. GOOD: static dot + text state.
4. BAD: icons and emoji filling stat cards. GOOD: label, figure, sub-line.
5. BAD: uppercase tracked UI labels everywhere. GOOD: sentence case, mono
   uppercase reserved for the eyebrow and technical tags.
6. BAD: invented component names. GOOD: channel ID + "mapping unavailable"
   until a verified mapping exists (honesty registry, unchanged).
7. BAD: ten nav links. GOOD: five in-page links + one button.

## 12. Quality gates

- Worst-case data pass per screen: empty datasets, missing values, one-
  letter and very long channel IDs, NaN gaps, huge numbers, zero-anomaly
  channels, slow networks, WebGL failure, audio disabled.
- Desktop (1440), tablet (768), mobile (390) screenshot review before the
  redesign checkpoint is accepted; both themes.
- Final subtraction pass: remove decorative lines, boxes, labels, and
  motion that do not improve understanding.
- unslop checklist as the review rubric (spacing on the 4px grid, one
  ramp + one accent, no emoji, no looping motion, signature detail used
  once, template check).

## 13. Attribution

Third-party assets require an attribution note here and beside the
component (stageshow NOTICE pattern; `docs/design-references/
REFERENCE-REVIEW.md`). Nothing from the reference repositories is copied
into the app; the four skill packs are cited in section 0, and the unslop
CC BY 4.0 credit is preserved.

Recorded asset: Curiosity Rover (MSL) "(Clean)" by NASA/JPL-Caltech, from
NASA 3D Resources (github.com/nasa/NASA-3D-Resources @ 11ebb4e), whose README
states the collection is "free and without copyright" (usage guidelines:
https://www.nasa.gov/nasa-brand-center/images-and-media). Shipped as
`web/public/models/curiosity.glb` (SHA256 cf7c415062bab103f9debd63586664ae8ac2af393cbef4f41c5a7013fe9dfb50).
Full provenance and processing record: `assets/3d/ATTRIBUTION.md`;
in-app note rendered under the explorer viewport; component-directory note in
`web/src/components/3d/ATTRIBUTION.md`.

Brand banner: `docs/assets/armstrong-banner.png` (project owner's asset,
2026-12-03) — used as the README banner and the visual source of truth.

## 14. Revision history

- **2026-12-03 — Armstrong rebrand (current).** Full system replacement at
  user direction: new typography (Poppins / IBM Plex Sans / IBM Plex Mono),
  black-white-red palette from the brand banner, numbered chapter system
  from the Blueprint PDF, quiet chrome per unslop/pro-ui. Direction A
  (teal/amber "Mission Console"), the premium reskin (sections 11–12:
  liquid glass, aurora, gradient text, glow hovers, magnetic button), and
  the horizon hero (section 13) are superseded. Decision record:
  `docs/decisions/0008-armstrong-rebrand.md`.
- **2026-12-01 → 2026-12-03 — Direction A era (retired).** Mission Console
  tokens, liquid-glass header, premium reskin, horizon hero. Process
  evidence kept on `#design` with swatches labeled "retired palette".
