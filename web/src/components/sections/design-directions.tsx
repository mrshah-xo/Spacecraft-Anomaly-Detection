"use client";

import { Check, Minus, Scale } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  ConsoleDesktop,
  ConsoleMobile,
  ReportDesktop,
  ReportMobile,
  WorkspaceDesktop,
  WorkspaceMobile,
} from "@/components/design/design-previews";

/**
 * DESIGN-DOC §3 step 2-3: three clearly different design directions, each
 * changing at least two of layout, typography, color system, and composition,
 * compared with desktop and mobile previews plus strengths / weaknesses /
 * trade-offs. The final selection freezes docs/DESIGN.md; concepts are not
 * mixed after that point.
 */

type Direction = {
  key: "A" | "B" | "C";
  name: string;
  tagline: string;
  changes: string[];
  strengths: string[];
  weaknesses: string[];
  tradeoffs: string[];
  swatches: { hex: string; name: string }[];
  typeChip: string;
  desktop: React.ReactNode;
  mobile: React.ReactNode;
};

const DIRECTIONS: Direction[] = [
  {
    key: "A",
    name: "Mission Console",
    tagline:
      "A dark flight-control room: deep navy surfaces, hairline instrument panels, monospaced numerals. Every pixel is instrumentation.",
    changes: [
      "Layout: left navigation rail + dense panel grid, 2px radii, hairline borders",
      "Typography: monospace-led labels and tabular numerals, uppercase micro-labels",
      "Color: dark navy/graphite only; cyan for navigation and neutral telemetry, amber caution, red reserved for anomalies",
    ],
    strengths: [
      "Strongest fit to the mission-control product promise; reads as operations, not marketing",
      "Dark surfaces make dense charts and long monitoring sessions comfortable",
      "Strict color discipline (red only for anomalies) maps directly to the alert-severity language",
    ],
    weaknesses: [
      "Dark-only default needs a carefully checked light variant for daylight/outdoor use",
      "Monospace-heavy type can feel austere to non-specialist stakeholders",
      "Dense grids demand the most responsive-design effort on tablet widths",
    ],
    tradeoffs: [
      "Best when the primary user is an operator reviewing telemetry for long stretches",
      "Highest fidelity risk: hairline borders and 8-9 px micro-labels must respect minimum sizes on mobile",
    ],
    swatches: [
      { hex: "#0B131E", name: "Surface" },
      { hex: "#4CC9D4", name: "Nav / telemetry" },
      { hex: "#D9A03F", name: "Caution" },
      { hex: "#E35D5D", name: "Anomaly" },
    ],
    typeChip: "Mono-led, uppercase micro-labels",
    desktop: <ConsoleDesktop />,
    mobile: <ConsoleMobile />,
  },
  {
    key: "B",
    name: "Technical Report",
    tagline:
      "The dashboard as a living research report: warm paper, serif headings, numbered figures with captions. Rules and whitespace replace boxes.",
    changes: [
      "Layout: single editorial column with numbered sections, figures and footnotes; no cards",
      "Typography: serif display + humanist sans body, italic figure captions",
      "Color: warm paper and ink; a single muted red appears only in anomaly marks",
    ],
    strengths: [
      "Best narrative explanations: captions and prose make anomalies understandable to non-specialists (§6.3)",
      "Light-on-paper is the most print-friendly and accessible direction; contrast is trivially AA",
      "Most distinctive: no peer dashboard looks like a technical report, so it never reads as generic AI output",
    ],
    weaknesses: [
      "Editorial single column shows less data at once; operators scanning 81 channels need extra navigation",
      "Serif display type is unusual for operations tooling and needs careful sizing at dashboard densities",
      "Least aligned with the 'live mission room' mental model some stakeholders expect",
    ],
    tradeoffs: [
      "Best when the audience is reviewers, analysts and stakeholders reading findings",
      "Requires the strongest writing discipline: every figure needs an accurate caption",
    ],
    swatches: [
      { hex: "#FAF9F5", name: "Paper" },
      { hex: "#1F2226", name: "Ink" },
      { hex: "#55595E", name: "Figure graphite" },
      { hex: "#B3362C", name: "Anomaly red" },
    ],
    typeChip: "Serif display + sans body",
    desktop: <ReportDesktop />,
    mobile: <ReportMobile />,
  },
  {
    key: "C",
    name: "Ops Workspace",
    tagline:
      "A calm modern ops tool: light slate workspace, white soft-shadow cards, list-detail workflow. Approachable and familiar.",
    changes: [
      "Layout: top bar + two-pane list/detail (channel list left, investigation right)",
      "Typography: single geometric sans; hierarchy from weight and size only",
      "Color: light slate surfaces with deep teal primary; amber and red as status chips only",
    ],
    strengths: [
      "Most approachable for cross-functional teams; zero learning cost",
      "List-detail layout matches the actual workflow: scan channels, drill into one investigation",
      "Soft cards scale naturally to mobile stacking; least responsive-design risk",
    ],
    weaknesses: [
      "Closest to contemporary SaaS conventions, so it carries the highest 'generic dashboard' risk",
      "Soft shadows and larger radii spend space on affordances rather than data density",
      "Light backgrounds need deliberate chart palette work so error traces stay legible",
    ],
    tradeoffs: [
      "Best when demos, teaching and stakeholder reviews matter as much as operator monitoring",
      "Needs a strict anti-pattern list (no purple gradients, no glow, no glassmorphism) to stay credible",
    ],
    swatches: [
      { hex: "#F2F4F6", name: "Workspace" },
      { hex: "#FFFFFF", name: "Card" },
      { hex: "#0E7C6B", name: "Primary teal" },
      { hex: "#C0362C", name: "Anomaly red" },
    ],
    typeChip: "Single geometric sans, weight-driven",
    desktop: <WorkspaceDesktop />,
    mobile: <WorkspaceMobile />,
  },
];

function ComparisonList({
  title,
  icon,
  items,
}: {
  title: string;
  icon: React.ReactNode;
  items: string[];
}) {
  return (
    <div>
      <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {icon}
        {title}
      </h4>
      <ul className="mt-2 space-y-1.5">
        {items.map((item) => (
          <li
            key={item}
            className="text-[13px] leading-relaxed text-muted-foreground"
          >
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DesignDirections() {
  return (
    <section id="design" className="border-t border-border bg-muted/30">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
          Design process — DESIGN-DOC §3
        </p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
          Three directions, one decision
        </h2>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
          Before any design token is frozen, the DESIGN-DOC requires three
          clearly different visual directions, compared with desktop and mobile
          previews and an honest account of strengths, weaknesses, and
          trade-offs. All frames below are illustrative mocks of the same
          canonical content — they are not live telemetry. Once a direction is
          selected, its tokens are committed to{" "}
          <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[12px]">
            docs/DESIGN.md
          </code>{" "}
          and concepts are not mixed.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card px-4 py-3">
          <Badge
            variant="outline"
            className="border-cyan-500/40 bg-cyan-500/10 font-mono text-[10px] uppercase tracking-wider text-cyan-400"
          >
            <Check className="mr-1 h-3 w-3" aria-hidden />
            Selected: A — Mission Console
          </Badge>
          <p className="text-sm text-muted-foreground">
            Decision made 2026-12-01; tokens frozen in{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[12px]">
              docs/DESIGN.md
            </code>
            . The comparison below is kept as process evidence; concepts are
            not mixed.
          </p>
        </div>

        <div className="mt-10 space-y-10">
          {DIRECTIONS.map((d) => (
            <article
              key={d.key}
              className="overflow-hidden rounded-xl border border-border bg-card"
            >
              <div className="flex flex-wrap items-center gap-3 border-b border-border px-5 py-4 sm:px-6">
                <span
                  className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-muted font-mono text-lg font-semibold"
                  aria-hidden
                >
                  {d.key}
                </span>
                <div className="min-w-0">
                  <h3 className="text-lg font-semibold tracking-tight">
                    {d.name}
                  </h3>
                  <p className="text-xs text-muted-foreground">{d.typeChip}</p>
                </div>
                <div
                  className="ml-auto flex items-center gap-2"
                  aria-label={`Color swatches for ${d.name}`}
                >
                  {d.swatches.map((s) => (
                    <span
                      key={s.hex}
                      title={`${s.name} ${s.hex}`}
                      className="h-6 w-6 rounded-md border border-black/10 dark:border-white/10"
                      style={{ backgroundColor: s.hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="grid gap-5 px-5 py-5 sm:px-6 lg:grid-cols-[1fr_260px]">
                <div className="min-w-0">{d.desktop}</div>
                <div className="flex justify-center lg:justify-end">
                  {d.mobile}
                </div>
              </div>

              <div className="grid gap-6 border-t border-border px-5 py-5 sm:px-6 md:grid-cols-3">
                <ComparisonList
                  title="Strengths"
                  icon={<Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden />}
                  items={d.strengths}
                />
                <ComparisonList
                  title="Weaknesses"
                  icon={<Minus className="h-3.5 w-3.5 text-red-500" aria-hidden />}
                  items={d.weaknesses}
                />
                <ComparisonList
                  title="Trade-offs and best fit"
                  icon={<Scale className="h-3.5 w-3.5 text-amber-500" aria-hidden />}
                  items={d.tradeoffs}
                />
              </div>

              <div className="border-t border-border px-5 py-4 sm:px-6">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  What changes in this direction
                </h4>
                <ul className="mt-2 space-y-1">
                  {d.changes.map((c) => (
                    <li
                      key={c}
                      className="text-[13px] leading-relaxed text-muted-foreground"
                    >
                      {c}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-[13px] leading-relaxed text-foreground/80">
                  {d.tagline}
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
