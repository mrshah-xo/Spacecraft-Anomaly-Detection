"use client";

import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  BrainCircuit,
  Database,
  ExternalLink,
  Gauge,
  LayoutGrid,
  LineChart,
  ShieldAlert,
  SlidersHorizontal,
  Target,
  Waves,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const STEPS: Array<{ icon: React.ReactNode; title: string; body: string }> = [
  {
    icon: <Waves className="h-4 w-4 text-emerald-400" aria-hidden />,
    title: "Load & plot",
    body: "Read each channel's .npy train and test files and plot the raw telemetry — 81 channels with 25+ feature columns each.",
  },
  {
    icon: <LayoutGrid className="h-4 w-4 text-emerald-400" aria-hidden />,
    title: "Sliding windows, L steps",
    body: "Chunk each channel into windows of the last L steps across every feature column (L=250 in the paper).",
  },
  {
    icon: <Gauge className="h-4 w-4 text-zinc-400" aria-hidden />,
    title: "z-score baseline",
    body: "Flag any raw value more than 3 standard deviations from the train mean — the simple bar the LSTM must beat.",
  },
  {
    icon: <BrainCircuit className="h-4 w-4 text-emerald-400" aria-hidden />,
    title: "One LSTM per channel",
    body: "A small 2-layer LSTM (80 units, dropout 0.3), trained only on normal telemetry, predicts the next value of the channel.",
  },
  {
    icon: <Activity className="h-4 w-4 text-violet-400" aria-hidden />,
    title: "Smooth the errors",
    body: "EWMA smoothing (span 30) over |prediction − actual| so a single noisy step cannot trigger an alarm.",
  },
  {
    icon: <SlidersHorizontal className="h-4 w-4 text-emerald-400" aria-hidden />,
    title: "Dynamic threshold, no labels",
    body: "Scan z ∈ [2.5, 10] for the threshold that maximizes dropped sequences — picked without ever seeing test labels.",
  },
  {
    icon: <ShieldAlert className="h-4 w-4 text-amber-400" aria-hidden />,
    title: "Prune false alarms",
    body: "Drop flagged sequences whose peak drops more than 13% from the smoothed error — this kills most false positives.",
  },
  {
    icon: <Target className="h-4 w-4 text-emerald-400" aria-hidden />,
    title: "Event-level evaluation",
    body: "A labeled anomaly counts as found if ANY flagged sequence overlaps it. Precision and recall are computed per event, not per point.",
  },
  {
    icon: <LineChart className="h-4 w-4 text-amber-400" aria-hidden />,
    title: "Visualize",
    body: "Overlay predictions, errors, the threshold and flagged regions on the raw telemetry to eyeball every detection.",
  },
];

const MISTAKES: Array<{ title: string; body: string }> = [
  {
    title: "Window offset +L",
    body: "Predictions and errors start L steps into the test file — align charts and metrics accordingly or everything is shifted.",
  },
  {
    title: "Don't tune on test labels",
    body: "The dynamic threshold must be picked without labels. Tuning it on labeled test anomalies is leakage.",
  },
  {
    title: "Score by event, not point",
    body: "Pointwise scores wildly overstate performance — one long anomaly inflates thousands of correct points.",
  },
  {
    title: "Fit scaling on train only",
    body: "Normalize with train statistics only. Fitting the scaler on test data leaks information into the detector.",
  },
];

const DATASET_LINKS = [
  {
    label: "Kaggle dataset — NASA anomaly detection (SMAP + MSL)",
    href: "https://www.kaggle.com/datasets/patrickfleith/nasa-anomaly-detection-dataset",
  },
  {
    label: "labeled_anomalies.csv — Telemanom repo (Hundman et al.)",
    href: "https://github.com/khundman/telemanom/blob/master/labeled_anomalies.csv",
  },
];

const LIMITATIONS = [
  "Two missions only (SMAP satellite + MSL Curiosity rover) — channels do not generalize to other spacecraft.",
  "One model per channel: 81 separate LSTMs, no cross-channel or cross-mission transfer.",
  "Turbo and fast presets use smaller windows (L=80/100) and fewer epochs than the paper config (L=250, U=80).",
  "Event-level scoring credits any overlap — flagged sequences can be far larger than the true anomaly interval.",
];

export function MethodSection() {
  return (
    <section id="method" className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
      <div className="mb-6 max-w-2xl">
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-emerald-400">
          Method
        </p>
        <h2 className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
          The detection pipeline, step by step
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Nine stages, straight from the Telemanom approach (Hundman et al.,
          KDD 2018) — every stage is implemented in this pipeline and each run you
          trigger walks through them live.
        </p>
      </div>

      <motion.ol
        initial={{ opacity: 0, y: 8 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-60px" }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
      >
        {STEPS.map((step, i) => (
          <li key={step.title} className="list-none">
            <Card className="h-full bg-card/70 transition-colors hover:border-emerald-500/30">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2.5 text-sm">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-muted/40 font-mono text-xs tabular-nums text-muted-foreground">
                    {i + 1}
                  </span>
                  {step.icon}
                  <span className="font-semibold">{step.title}</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <p className="text-xs leading-relaxed text-muted-foreground">{step.body}</p>
              </CardContent>
            </Card>
          </li>
        ))}
      </motion.ol>

      <div className="mt-8 grid gap-4 lg:grid-cols-[1fr_360px]">
        {/* Common mistakes */}
        <Card className="border-amber-500/30">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-amber-400" aria-hidden />
              Common mistakes to avoid
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {MISTAKES.map((m) => (
              <div
                key={m.title}
                className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-3.5"
              >
                <p className="text-sm font-semibold">{m.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{m.body}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Dataset card */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Database className="h-4 w-4 text-emerald-400" aria-hidden />
              Dataset & references
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="space-y-2">
              {DATASET_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-11 items-center gap-1.5 rounded-md px-1 text-sm text-emerald-400 underline-offset-4 hover:underline"
                  >
                    {link.label}
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
            <div>
              <Badge
                variant="outline"
                className="mb-2 border-border font-mono text-[10px] uppercase tracking-wider text-muted-foreground"
              >
                Honest limitations
              </Badge>
              <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-muted-foreground">
                {LIMITATIONS.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
