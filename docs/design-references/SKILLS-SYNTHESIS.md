# Skills synthesis — how the sources govern this project

Date: 2026-12-06 · Owner: ASTRO (Spacecraft Anomaly Detection)

The ASTRO rebrand combined four skill repositories, applied strictly, plus
the ASTRO brand design package. This file records what each source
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

- `docs/DESIGN.md` section 1 is the five-line direction; section 12 is the
  ten-point anti-slop checklist and the final quality gate.
- Color pass: flat Deep Space / Sky Mist neutrals from the package, three
  text roles, one interactive accent (Sky Blue); red is anomaly semantics
  only; gradients, glows, glass and aurora are deleted.
- Copy pass: no exclamation marks, no greeting headlines, sentence case,
  no unverified claims; "monitored, not diagnosed" stays.
- Type pass: two families + mono substitute, declared weights only,
  `tabular-nums` for figures.
- Details pass: stat cards are numbers (no filler icons), quiet hairline
  borders, nested radii, signature detail (the four-point favicon star)
  used in chapter headings only.
- Motion pass: no looping animation anywhere except the reduced-motion-safe
  star twinkle.

## 2. multica-ai/andrej-karpathy-skills

What we take: coding discipline — small, legible diffs; no cleverness; do
not change behavior while changing presentation.

Where it is enforced: the ASTRO sweep was executed as three parallel
mapping-table passes (mission/handbook, method/results/alerts, channels +
charts) with every hook, prop, id, `aria-*`, and data flow preserved; the
chart theme changed values, not shapes; stale copy was fixed only where
the new tokens made it factually wrong ("amber/rose regions" → "neutral
gray / danger red").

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
five lines; the orbit-star favicon is the real uploaded mark, not an
invented one; the spec strip and charts use real labels and real counts
rather than decoration.

## 5. The ASTRO brand package (`docs/brand/`)

The token and copy source of truth (MrDesign.md): Sky Blue `#4A90E2` as
the single accent on Deep Space `#181616` / ink `#E7E7E7`; Space Grotesk +
Inter typography with the JetBrains Mono code substitution; radius ladder
4/6/8/pill; flat elevation (glass=false, glow=false, gradientHero=false,
softAmbient=false); trust patterns (FP/FN rates visible, architecture
documented, peer-reviewed baseline, live pipeline status, alert
explanations); preview copy adapted honestly for the console ("Detect
spacecraft anomalies before they become critical.", "Run an analysis",
"Read the method"). Enforced 1:1 in `globals.css` and recorded in
DESIGN.md v3 sections 2–4, 7–8, 10.

## 6. Carried-over references

The Website Blueprint PDF structure (numbered chapter eyebrows, bordered
step rows, table-first data, sticky-menu rule of 3–5 in-page links) and
the Lovart branding principles (one heading font + one body font, small
palette, consistency) both survive inside the package-derived system and
the PartDivider/SectionHeading implementation; see docs history
(ADR-0008) for the original reading.
