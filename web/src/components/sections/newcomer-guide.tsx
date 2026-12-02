"use client";

import Link from "next/link";
import {
  BookOpen,
  FlaskConical,
  LayoutDashboard,
  ListChecks,
  MousePointerClick,
  Satellite,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

/**
 * Newcomer's guide (site mirror of docs/GETTING-STARTED.md):
 * what this project is, why it was made, and how to explore it.
 * Counts are sourced from the seeded dataset -- no invented numbers.
 */

const WHY = [
  {
    icon: FlaskConical,
    title: "A faithful reproduction",
    body: "An end-to-end rebuild of NASA JPL's Telemanom method (Hundman et al., 2018): per-channel LSTMs trained only on normal telemetry, EWMA smoothing, nonparametric dynamic thresholds, false-alarm pruning, and event-level scoring against expert labels.",
  },
  {
    icon: LayoutDashboard,
    title: "A dashboard, not a notebook",
    body: "Every stage is inspectable in the browser: raw telemetry, labeled intervals, live run progress, alert evidence with thresholds, and per-spacecraft results you can filter and re-derive yourself.",
  },
  {
    icon: ListChecks,
    title: "Honest by construction",
    body: "Real NASA telemetry only. The paper's numbers are shown as reference, next to ours. Known dataset quirks (a duplicated label row, a mirror one channel short of the guide's claim) are documented, not hidden.",
  },
];

const STEPS = [
  {
    title: "Skim the hero",
    body: "The dataset at a glance: 81 channels, 104 expert-labeled events, reference results from the paper.",
    anchor: "#overview",
  },
  {
    title: "Scan the Alert Review Board",
    body: "Every detection across the fleet with severity, verdict (confirmed / false alarm / missed) and filters.",
    anchor: "#alerts",
  },
  {
    title: "Pick a channel",
    body: "The Channel Explorer shows raw train/test telemetry and labeled regions. Queue a baseline or LSTM run and watch it progress.",
    anchor: "#channels",
  },
  {
    title: "Compare the results",
    body: "Per-spacecraft precision and recall, computed the way the paper computes them, from the runs you just saw.",
    anchor: "#results",
  },
  {
    title: "Read the method",
    body: "The nine pipeline stages in plain language, with the parameters that matter.",
    anchor: "#method",
  },
];

export function NewcomerGuide() {
  return (
    <section id="guide" className="border-b border-border/60 bg-muted/20">
      <div className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="mb-8 max-w-2xl">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-cyan-400">
            New here?
          </p>
          <h2 className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
            What this project is, and why
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
            A five-minute orientation for newcomers: what the pipeline does,
            why the project exists, and the shortest path through the
            dashboard. The long-form version lives in{" "}
            <Link
              href="https://github.com/mrshah-xo/Spacecraft-Anomaly-Detection/blob/main/docs/GETTING-STARTED.md"
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-1 text-cyan-400 underline-offset-4 hover:underline sm:min-h-0"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden />
              docs/GETTING-STARTED.md
            </Link>
            .
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {WHY.map((item) => (
            <Card key={item.title} className="bg-card/70">
              <CardHeader className="gap-2 pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <item.icon className="h-4 w-4 text-cyan-400" aria-hidden />
                  {item.title}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-[13px] leading-relaxed text-muted-foreground">
                {item.body}
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="mt-8 rounded-lg border border-border bg-card/50 p-4 sm:p-5">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <MousePointerClick className="h-3.5 w-3.5 text-cyan-400" aria-hidden />
            The five-minute tour
          </p>
          <ol className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {STEPS.map((step, i) => (
              <li key={step.title}>
                <a
                  href={step.anchor}
                  className="group flex h-full flex-col gap-1.5 rounded-md border border-border/60 bg-background/40 p-3 transition-colors hover:border-cyan-500/40 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex items-center gap-2">
                    <span
                      className="flex h-5 w-5 items-center justify-center rounded-sm border border-cyan-500/40 bg-cyan-500/10 font-mono text-[10px] font-semibold text-cyan-400"
                      aria-hidden
                    >
                      {i + 1}
                    </span>
                    <span className="text-[13px] font-semibold text-foreground">
                      {step.title}
                    </span>
                  </span>
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    {step.body}
                  </span>
                </a>
              </li>
            ))}
          </ol>
        </div>

        <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Satellite className="h-3 w-3 shrink-0 text-cyan-400/70" aria-hidden />
          One caution before you dive in: an anomaly here is a statistical
          event on a channel, not a diagnosis that a component failed.
        </p>
      </div>
    </section>
  );
}
