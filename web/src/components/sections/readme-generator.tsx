"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, Copy, Download, FileText, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useResults, useStatus } from "@/hooks/use-mission-data";

function fmtPct(v: number | null | undefined): string {
  return v === null || v === undefined ? "--" : `${(v * 100).toFixed(1)}%`;
}

function buildReadme(
  results: {
    baseline: {
      channelsEvaluated: number;
      tp: number;
      fp: number;
      fn: number;
      precision: number;
      recall: number;
      bySpacecraft: Record<string, { precision: number; recall: number }>;
      byClass: Record<string, { precision: number; recall: number }>;
    } | null;
    lstm: {
      channelsEvaluated: number;
      tp: number;
      fp: number;
      fn: number;
      precision: number;
      recall: number;
      bySpacecraft: Record<string, { precision: number; recall: number }>;
      byClass: Record<string, { precision: number; recall: number }>;
    } | null;
  } | null,
  dataset: { channels: number; labeledAnomalies: number; point: number; contextual: number; spacecraft: { SMAP: number; MSL: number } } | null,
): string {
  const b = results?.baseline ?? null;
  const l = results?.lstm ?? null;
  const chans = dataset?.channels ?? 81;
  const labeled = dataset?.labeledAnomalies ?? "--";
  const point = dataset?.point ?? "--";
  const ctx = dataset?.contextual ?? "--";
  const smap = dataset?.spacecraft.SMAP ?? "--";
  const msl = dataset?.spacecraft.MSL ?? "--";

  const row = (
    name: string,
    a: { channelsEvaluated: number; tp: number; fp: number; fn: number; precision: number; recall: number } | null,
  ) =>
    a
      ? `| ${name} | ${a.channelsEvaluated} | ${a.tp} | ${a.fp} | ${a.fn} | ${fmtPct(a.precision)} | ${fmtPct(a.recall)} |`
      : `| ${name} | -- | -- | -- | -- | -- | -- |`;

  const cell = (a: { recall: number } | null) => (a ? fmtPct(a.recall) : "--");

  return `# Spacecraft Anomaly Detection — Mission Control

LSTM anomaly detection (Telemanom-style) on real NASA telemetry: ${chans} channels from the SMAP satellite (${smap}) and the MSL Curiosity rover (${msl}), scored event-level against ${labeled} expert-labeled anomalies (${point} point, ${ctx} contextual).

Each channel gets its own LSTM trained only on **normal** telemetry. The model predicts the next value; |prediction − actual| is smoothed (EWMA span 30), a nonparametric dynamic threshold is picked **without labels** (z-scan over [2.5, 10]), and flagged sequences are pruned with the 13% peak-drop rule before event-level scoring.

## Results

| Model | Channels | TP | FP | FN | Precision | Recall |
|---|---:|---:|---:|---:|---:|---:|
${row("z-score baseline (|x − μ| > 3σ)", b)}
${row("LSTM + dynamic threshold", l)}

### Recall by spacecraft

| Spacecraft | z-score baseline | LSTM |
|---|---:|---:|
| SMAP | ${cell(b?.bySpacecraft.SMAP ?? null)} | ${cell(l?.bySpacecraft.SMAP ?? null)} |
| MSL | ${cell(b?.bySpacecraft.MSL ?? null)} | ${cell(l?.bySpacecraft.MSL ?? null)} |

### Recall by anomaly class

| Class | z-score baseline | LSTM |
|---|---:|---:|
| Point (${point}) | ${cell(b?.byClass.point ?? null)} | ${cell(l?.byClass.point ?? null)} |
| Contextual (${ctx}) | ${cell(b?.byClass.contextual ?? null)} | ${cell(l?.byClass.contextual ?? null)} |

Reference (Hundman et al. 2018, NASA JPL): LSTM ${fmtPct(0.875)} precision / ${fmtPct(0.8)} recall; Gaussian threshold ${fmtPct(0.917)} precision / ${fmtPct(0.629)} recall; recall ${fmtPct(0.855)} on SMAP vs ${fmtPct(0.694)} on MSL.

## Method

1. **Load & plot** — raw .npy train/test telemetry per channel.
2. **Sliding windows** — last L steps across every feature column (L=250 in the paper; turbo/fast use L=80/100).
3. **z-score baseline** — flag raw values > 3 train-standard-deviations from the train mean.
4. **One LSTM per channel** — 2 layers x 80 units, dropout 0.3, trained on normal telemetry to predict the next value.
5. **Smooth errors** — EWMA (span 30) so single noisy steps don't alarm.
6. **Dynamic threshold without labels** — nonparametric z-scan, maximizing sequence drops.
7. **Prune false alarms** — 13% peak-drop rule on flagged sequences.
8. **Event-level evaluation** — an anomaly is found if any flagged sequence overlaps it.
9. **Visualize** — predictions, errors, threshold and flagged regions overlaid on raw telemetry.

## Limitations

- Two missions only — models do not transfer to other spacecraft.
- One model per channel: ${chans} separate LSTMs, no cross-channel transfer.
- Turbo/fast presets trade window size and epochs for speed vs the paper config.
- Event-level scoring credits any overlap; flagged intervals can exceed the true anomaly span.

## Data

- Kaggle: https://www.kaggle.com/datasets/patrickfleith/nasa-anomaly-detection-dataset
- labeled_anomalies.csv: https://github.com/khundman/telemanom/blob/master/labeled_anomalies.csv

---
*Generated from live pipeline results on ${new Date().toISOString().slice(0, 10)}.*
`;
}

export function ReadmeGenerator() {
  const resultsQuery = useResults();
  const statusQuery = useStatus();
  const [copied, setCopied] = useState(false);

  const readme = useMemo(
    () => buildReadme(resultsQuery.data ?? null, statusQuery.data?.dataset ?? null),
    [resultsQuery.data, statusQuery.data],
  );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(readme);
      setCopied(true);
      toast.success("README copied to clipboard");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Copy failed", {
        description: "Your browser blocked clipboard access. Select the text manually.",
      });
    }
  };

  const download = () => {
    try {
      const blob = new Blob([readme], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "README.md";
      a.click();
      URL.revokeObjectURL(url);
      toast.success("README.md downloaded");
    } catch {
      toast.error("Download failed");
    }
  };

  return (
    <section id="readme" className="mx-auto w-full max-w-7xl px-4 pb-16 pt-12 sm:px-6 sm:pb-20 sm:pt-16">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-60px" }}
        transition={{ duration: 0.3, ease: "easeOut" }}
      >
        <div className="mb-6 max-w-2xl">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-emerald-400">
            README Generator
          </p>
          <h2 className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
            Ship the write-up with your project
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            A markdown README assembled from the live pipeline results — summary,
            results tables, method notes and honest limitations. Copy it or download
            the .md file.
          </p>
        </div>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex flex-wrap items-center gap-2 text-base">
              <FileText className="h-4 w-4 text-emerald-400" aria-hidden />
              README.md
              <span className="ml-auto flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={copy}
                  className="min-h-11"
                  aria-label="Copy README markdown"
                >
                  <Copy className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                  {copied ? "Copied" : "Copy"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={download}
                  className="min-h-11"
                  aria-label="Download README as markdown file"
                >
                  <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                  Download .md
                </Button>
              </span>
            </CardTitle>
            <CardDescription>
              Rebuilt automatically from /api/results — the tables update as runs
              complete.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {resultsQuery.isError ? (
              <div className="flex flex-col items-center gap-3 py-8 text-center">
                <AlertTriangle className="h-5 w-5 text-rose-500" aria-hidden />
                <p className="text-sm text-muted-foreground">
                  Failed to load results: {resultsQuery.error?.message}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => resultsQuery.refetch()}
                  className="min-h-11"
                >
                  <RefreshCw className="mr-2 h-4 w-4" aria-hidden />
                  Retry
                </Button>
              </div>
            ) : !resultsQuery.data ? (
              <div className="space-y-2" aria-hidden>
                {Array.from({ length: 10 }).map((_, i) => (
                  <Skeleton key={i} className="h-4 w-full" />
                ))}
              </div>
            ) : (
              <pre className="scroll-slim max-h-96 overflow-y-auto rounded-lg border border-border bg-muted/30 p-4 font-mono text-xs leading-relaxed text-foreground/90">
                {readme}
              </pre>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </section>
  );
}
