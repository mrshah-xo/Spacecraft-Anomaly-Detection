# Reference repository review — mandatory pre-design research

Per DESIGN-DOC section 2: before designing screens, all four reference
repositories must be cloned and inspected in a temporary research directory
(outside this repository), with commit hash, branch, date, and license
recorded. Principles are extracted; no code, assets, or branded design
elements are copied.

- Review date: 2026-12-01
- Research directory: `/home/z/research-refs/` (outside the SpaceGuard repo)
- Clone mode: shallow (`--depth 1`); default-branch HEAD reviewed
- Nothing from these repositories is installed or vendored into SpaceGuard

## 1. benjitaylor/skills (Stageshow) — reviewed

| Item | Value |
| --- | --- |
| Clone | success |
| Commit | `299140fafd08df55a9c234e610c3f64af3f45531` |
| Branch | `main` (default) |
| Latest commit date | 2026-11-04 |
| License | MIT, (c) 2026 Benji Taylor (repo root has no LICENSE; `stageshow/LICENSE` does; `stageshow/NOTICE.md` adds trademark/attribution terms) |

Contents reviewed: `README.md`, `AGENTS.md`, `CLAUDE.md`, `stageshow/SKILL.md`,
`stageshow/NOTICE.md`, `stageshow/README.md`, skill/kit directory layout.

What it is: a skill plus a small React kit for product illustrations, cursor
stories, and motion design, with gold examples, bad/good teaching pairs, an
isolated clock (frame-accurate replay, pause, slow-down), phone-width preview,
and per-scene reduced-motion stills.

Contribution adopted for SpaceGuard:

- Product visuals must depict real product states, never invented ones; use
  explanatory/demo storytelling only where clearly labeled (DESIGN-DOC
  section 2 already mandates "avoid fake product states").
- The bad/good teaching-pair pattern: when we document the dashboard's visual
  language, include anti-examples (chart junk, misleading axes) alongside the
  accepted pattern.
- Reduced-motion stills for every animated scene: each animated dashboard
  element must have a static equivalent (matches DESIGN-DOC section 8).
- NOTICE discipline: third-party marks and model assets need explicit
  attribution notes; the Curiosity GLB must get the same treatment.

## 2. emilkowalski/skills — reviewed

| Item | Value |
| --- | --- |
| Clone | success |
| Commit | `cdc447ac47ade70daa931b5134a56f9ba0b26e95` |
| Branch | `main` (default) |
| Latest commit date | 2026-11-29 |
| License | MIT, (c) 2026 Emil Kowalski (repo root `LICENSE`) |

Contents reviewed: `README.md`, `ui-cheatsheet.md`, `performance-cheatsheet.md`,
and `SKILL.md` front matter plus bodies for: `animation-vocabulary`,
`animation-performance`, `review-animations`, `break-ui`, `mobile-native`,
`animate`, `choreograph`, `gestures`, `pick-ui-library`.

What it is: 19 design-engineering skills covering motion vocabulary, animation
quality review ("default to flagging; approval is earned"), composite-only
animation performance, worst-case-data UI stress testing, and mobile-native
behavior (100vh bug, sticky hover, tap highlight, notch, input zoom).

Contribution adopted for SpaceGuard:

- Motion budget: animate only `transform`/`opacity`; keep runs short; respect
  `prefers-reduced-motion` (DESIGN-DOC section 4 motion row).
- Review bar: visual changes are flagged by default; approval requires
  justifying every added line, shadow, and animation (final subtraction pass,
  DESIGN-DOC section 3 step 8).
- Worst-case data pass before accepting any screen: empty datasets, missing
  values, one-letter and very long channel ids, NaN gaps, huge numbers,
  non-Latin text, zero-anomaly channels (maps directly to DESIGN-DOC
  section 8 and SYSTEM-ARCHITECTURE-DOC section 14).
- Mobile-native checklist for the responsive dashboard (no sticky hover,
  no 100vh, no tap highlight flashes, inputs must not zoom the page).

## 3. multica-ai/andrej-karpathy-skills — reviewed

| Item | Value |
| --- | --- |
| Clone | success |
| Commit | `2c606141936f1eeef17fa3043a72095b4765b9c2` |
| Branch | `main` (default) |
| Latest commit date | 2026-04-20 |
| License | no repo-root LICENSE file; `skills/karpathy-guidelines/SKILL.md` declares `license: MIT` in front matter; attribution: derived from Andrej Karpathy's public post on LLM coding pitfalls, packaged by Multica (Jiayuan) |

Contents reviewed: `README.md`, `CLAUDE.md`, `CURSOR.md`, `EXAMPLES.md`,
`skills/karpathy-guidelines/SKILL.md`.

What it is: behavioral guidelines for coding agents in four principles:
think before coding (surface assumptions and tradeoffs), simplicity first,
surgical changes, verifiable success criteria.

Contribution adopted for SpaceGuard:

- These principles largely restate SYSTEM-ARCHITECTURE-DOC section 12, which
  confirms our engineering standards are consistent with the reference
  material rather than introducing a competing rule set.
- One addition to carry into code review: every commit states its
  verifiable success criterion (command run and observed result), which we
  have been practicing via the checkpoint log.

## 4. oil-oil/ui-ui — NOT AVAILABLE

| Item | Value |
| --- | --- |
| Clone | FAILED |
| Exact failure | `git clone https://github.com/oil-oil/ui-ui.git` terminates with `could not read Username for 'https://github.com'` (anonymous); retry with credentials returns `repository 'https://github.com/oil-oil/ui-ui.git/' not found` |
| API probe | unauthenticated GitHub API listed `oil-oil`'s public repos; `ui-ui` was not present before the rate limit cut off paging |

Per DESIGN-DOC section 2: the exact failure is recorded, only verifiable
public documentation may be used, and it is NOT claimed as reviewed. The
DESIGN-DOC's expected contribution for this repository (design-direction
exploration producing three distinct concepts and a comparison page) is
still binding as a process requirement; we fulfill it from the DESIGN-DOC's
own instructions rather than from the unavailable repository. If the user
can point at the correct repo location (renamed, private, or forked),
re-run this review before the DESIGN.md token freeze.

## Inputs carried into DESIGN.md (to be produced after the three-direction comparison)

1. Dark, layered, low-chroma workspace: deep navy/graphite surfaces, restrained
   blue/cyan for navigation and neutral telemetry, amber caution, red reserved
   for high-severity anomaly states, green only for healthy states.
2. Motion rules: composite-only properties, 150-250 ms, ease-out, reduced-motion
   stills for every animated element, no pulsing alert effects.
3. Tabular numerals and a fixed type scale for page title, section title,
   metric, label, dense telemetry metadata.
4. Bad/good teaching pairs documenting the dashboard's chart and alert language.
5. Worst-case data review gate before any screen is accepted.
6. Attribution file for the Curiosity GLB and any adapted example assets,
   mirroring stageshow's NOTICE pattern.

No source code, assets, screenshots, or branded design elements were copied
from any reference repository.
