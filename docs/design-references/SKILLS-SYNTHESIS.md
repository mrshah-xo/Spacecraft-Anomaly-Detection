# Skills synthesis — how the four repositories govern this project

Date: 2026-12-03 · Owner: Armstrong (Spacecraft Anomaly Detection)

The rebrand combined four skill repositories, applied strictly, plus two
reference PDFs and the brand banner. This file records what each source
contributes and where it is enforced. Nothing from the repositories is
copied into the app; they are method sources.

## 1. heydamir/unslop (CC BY 4.0)

Created by Damir Sokolovsky (@heydamir). License requires this credit in
any copy or adaptation — kept here and in DESIGN.md section 0.

What we take: the working method — audit first, then the direction
(product / character / world / moments / signature), then nine passes in
order (spacing, color, icons, copy, type, layout, details, visuals,
motion), and the final checklist as the review rubric.

Where it is enforced:

- `docs/DESIGN.md` section 1 is the five-line direction written before any
  code changed; section 12 lists the checklist as a quality gate.
- Color pass: one tinted neutral ramp (ink on black/paper), three text
  roles, one accent (the banner red) used rarely; gradients, glows, and
  color blobs deleted from `globals.css`.
- Copy pass: no exclamation marks, no greeting headlines, sentence case,
  no unverified claims; the "monitored, not diagnosed" line stays.
- Type pass: few sizes, weights 300–600, hierarchy from size and color,
  `tabular-nums` for figures.
- Details pass: stat cards are numbers (no filler icons), quiet hairline
  borders, nested radii, signature detail (crosshair + red index) used in
  one place only.
- Motion pass: no looping animation anywhere except the reduced-motion-safe
  star twinkle.

## 2. multica-ai/andrej-karpathy-skills

What we take: coding discipline — small, legible diffs; no cleverness; do
not change behavior while changing presentation.

Where it is enforced: the two section sweeps were executed as mapping-table
edits (exact class-for-class substitutions) with every hook, prop, id,
`aria-*`, and data flow preserved; the chart theme changed values, not
shapes; stale copy was fixed only where the new tokens made it factually
wrong ("Rose/Amber regions" → "Red/Gray regions").

## 3. emilkowalski/skills (Emil Kowalski design engineering)

What we take: the animation decision framework (frequency → purpose →
easing), press/hover state craft, and the review protocol.

Where it is enforced:

- Buttons: `active:scale-[0.97]`, 150 ms ease-out press feedback.
- Entrances: fade-rise 350 ms `ease-out`, once per section heading; hero
  content one stagger on load; nothing bounces, nothing loops.
- Transitions name their properties (`transition-colors`,
  `transition-transform`); never `transition: all`.
- Review format: Before/After/Why tables were used during the sweep
  reviews (subagent reports follow it).

## 4. benjitaylor/skills (stageshow)

What we take: faux-product framing rules — real vocabulary, a budget of
real strings, no stock-AI iconography (no sparkles, no purple, no letter-
in-a-colored-square logos), chrome that reads as the product.

Where it is enforced: the hero callout ("Anomaly detected / Channel P-2 ·
SMAP / Status: anomalous") uses real dataset vocabulary, is clearly an
illustration (aria-hidden, decorative), and the scene's string budget is
five lines; the reticle favicon replaced the glossy letter mark; charts
use real labels ("Telemanom paper recall 80.0%") rather than decoration.

## 5. The Website Blueprint (PDF, Ganesh Debnath)

What we take: the document structure — numbered section eyebrows
("01 · THE PROBLEM"), bold geometric headings, bordered numbered step rows,
table-first data presentation, callout cards, and the sticky-menu rule
(3–5 in-page links, the primary button travels in the bar).

Where it is enforced: DESIGN.md section 5 (the ten-chapter map), the
`SectionHeading` component, the method/guide step rows (`border-l-2` rule
with mono red step numbers), the stat-card/reference presentation, and the
five-link header.

## 6. Branding with Lovart (PDF, Repute Forge)

What we take: brand-building principles — one font for headings and one
for body, a small palette with one accent, consistency across every
surface, recognition over trends, legibility before decoration.

Where it is enforced: the three-family type system with non-overlapping
roles (DESIGN.md section 4), the single-accent palette discipline (3.3),
and the frozen token values in `globals.css`.

## 7. The brand banner (`docs/assets/armstrong-banner.png`)

The visual source of truth: black drawing sheet, white engineering line
art, one red alert accent, italic light display type, dashed orbital rings,
crosshair registration. The hero is its code transposition (DESIGN.md
section 10); the README carries the banner itself.
