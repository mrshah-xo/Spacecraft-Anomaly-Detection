# ADR-0006: Premium reskin with vendored Aceternity primitives, by user direction

- Status: accepted
- Date: 2026-12-02
- Scope: whole-page visual treatment (depth, hero, section headers, cards,
  footer, explorer overlays); DESIGN.md revision 2026-12-02 (section 12)

## Context

On 2026-12-02 the project owner directed two further registry installs and a
full-interface finish upgrade:

1. `npx shadcn@latest add @aceternity/magnetic-button-demo` — installed
   cleanly as `web/src/components/ui/magnetic-button.tsx`.
2. `npx shadcn@latest add @aceternity/ai-visibility-landing-page` — refused
   by the registry: "You are not authorized to access the item". This is a
   licensed Aceternity product requiring an API token or sign-in. The
   fallback version suggested by the CLI (`shadcn@4.22.0`) hits the same
   wall. No bypass was attempted; the premium redesign was built instead
   from the two installed primitives plus hand-authored CSS depth utilities
   in the project's own tokens.
3. "Redesign the entire interface to make it premium."

DESIGN.md section 11 had scoped liquid glass to the header only; this
direction supersedes that scope (recorded as DESIGN.md section 12).

## Decision

1. Adapt the vendored magnetic button (`components/ui/magnetic-button.tsx`):
   `className`/`contentClassName` passthrough with tailwind-merge, an
   optional hover field (demo affordance off for the hero CTA), and the
   field color bound to `--primary` instead of the demo's hardcoded blue.
   Spring physics unchanged. Attribution comment retained in the file.
2. Use the magnetic button once — the hero primary CTA — with the field
   disabled. Pointer-driven motion only; nothing animates autonomously.
3. Extend liquid glass (existing vendored primitive, restrained parameters)
   to two caption/readout bars: the hero image caption and the 3D explorer
   hover readout. Both refract imagery behind crisp text.
4. Add CSS depth utilities to `globals.css` (all alpha tints of palette
   colors): `.page-aurora` fixed backdrop (plus a reduced-motion-safe drift
   sheet), `.hero-spotlight`, `.text-gradient` with per-theme CSS-variable
   stops, `.glow-hover` card feedback, `.hairline-gradient` edge accents.
5. Unify all section headers in a shared `SectionHeading` component
   (hairline tick, mono kicker, tracking-tight title, whileInView reveal).
6. Footer: gradient hairline top edge + frosted tone; `mt-auto` sticky
   behavior unchanged.
7. Reinstate the `motion` runtime dependency: the magnetic button imports
   `motion/react` (package `motion` 14.x installed by the shadcn CLI).
   ADR-0005 removed `motion` when it was unused; it is now used by a
   shipped primitive, satisfying SYSTEM-ARCHITECTURE-DOC section 12's
   no-unused-dependency rule.
8. Header fit: nav spacing tightened (`gap-0.5`, `px-1.5`), brand block
   compacted (13px title, "Mission Control" sub-label), badge and LSTM pill
   promoted to `xl:` visibility with `whitespace-nowrap`, so the full brand
   title fits without truncation at 1280–1536px viewports.
9. Delete the magnetic-button demo file (hardcoded blue styling, unused).

## Consequences

+ The page reads as one designed system: cinematic hero, consistent section
  rhythm, depth without new hues, and two genuine liquid-glass surfaces.
+ All additions are tints/transparency of existing Direction A tokens; both
  themes verified in-browser (desktop 1440, mobile 390, dark and light).
+ Honesty contract untouched: no glow on telemetry, verdicts, or rover
  geometry; explorer readout wording unchanged; registry still zero-mapped.
− Three LiquidGlass SVG-filter instances + a WebGL canvas + aurora layers
  raise paint cost; verified acceptable in-browser, but a low-end device
  with all sections visible may spend noticeably more frame budget.
− `motion` (~60 kB gzipped) returns to the client bundle as the price of the
  magnetic interaction; used by exactly one hero CTA today.
− The licensed landing-page template could not be evaluated; its patterns
  were only used as general design inspiration (public preview imagery),
  with nothing copied.

## Exit-triggers

- If the magnetic effect or aurora drift is judged gimmicky in practice,
  each is isolated (one wrapper element / one CSS class) and can be removed
  without touching tokens or data views.
- If frame budget regresses on mid-range hardware, drop `.aurora-drift`
  first, then the two non-header LiquidGlass instances; the header glass is
  the last surface to lose (it is the ADR-0005 commitment).
- If a verified channel-to-component mapping ever lands, the explorer hover
  bar gains semantic content — re-review whether a refracting surface is
  still appropriate for evidentiary text.
