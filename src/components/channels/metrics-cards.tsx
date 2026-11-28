"use client";

import { ArrowDownRight, ArrowUpRight, Crosshair } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { BaselineSummary, RunMetrics } from "@/lib/types";

export interface MetricsCardsProps {
  /** LSTM run metrics (with per-type detail) or the baseline summary for a channel. */
  metrics: RunMetrics | BaselineSummary | null;
  threshold: number | null;
  variant: "lstm" | "baseline";
  windowLength?: number | null;
  epochsRun?: number | null;
  valLoss?: number | null;
  /** z-score baseline on the same channel, for the comparison row */
  baseline?: BaselineSummary | null;
}

function pct(v: number | null | undefined): string {
  return v === null || v === undefined ? "--" : `${(v * 100).toFixed(1)}%`;
}

function Delta({ value }: { value: number }) {
  const points = value * 100;
  const up = points >= 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 font-mono text-[11px] tabular-nums",
        up ? "text-emerald-400" : "text-rose-400",
      )}
    >
      {up ? (
        <ArrowUpRight className="h-3 w-3" aria-hidden />
      ) : (
        <ArrowDownRight className="h-3 w-3" aria-hidden />
      )}
      {up ? "+" : ""}
      {points.toFixed(1)} pts vs baseline
    </span>
  );
}

function MetricCard({
  label,
  value,
  sub,
  valueClass,
  ariaLabel,
}: {
  label: string;
  value: string;
  sub?: React.ReactNode;
  valueClass?: string;
  ariaLabel?: string;
}) {
  return (
    <Card className="bg-card/60">
      <CardContent className="px-4 py-3">
        <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          {label}
        </p>
        <p
          className={cn("mt-1 font-mono text-xl font-semibold tabular-nums", valueClass)}
          aria-label={ariaLabel}
        >
          {value}
        </p>
        {sub != null && <div className="mt-0.5">{sub}</div>}
      </CardContent>
    </Card>
  );
}

/** Event-level metrics for a detection run, with optional baseline comparison. */
export function MetricsCards({
  metrics,
  threshold,
  variant,
  windowLength,
  epochsRun,
  valLoss,
  baseline,
}: MetricsCardsProps) {
  const baselineSub = (metric: "precision" | "recall") => {
    if (!baseline) return null;
    const delta = (metrics?.[metric] ?? 0) - baseline[metric];
    return (
      <span className="flex items-center gap-1.5">
        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
          baseline {pct(baseline[metric])}
        </span>
        {metrics && <Delta value={delta} />}
      </span>
    );
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard
          label="Precision"
          value={pct(metrics?.precision ?? null)}
          valueClass="text-emerald-400"
          sub={baselineSub("precision")}
          ariaLabel={`Event-level precision ${pct(metrics?.precision ?? null)}`}
        />
        <MetricCard
          label="Recall"
          value={pct(metrics?.recall ?? null)}
          valueClass="text-emerald-400"
          sub={baselineSub("recall")}
          ariaLabel={`Event-level recall ${pct(metrics?.recall ?? null)}`}
        />
        <MetricCard
          label="TP / FP / FN"
          value={
            metrics ? `${metrics.tp} / ${metrics.fp} / ${metrics.fn}` : "-- / -- / --"
          }
          sub={
            <span className="text-[11px] text-muted-foreground">
              <span className="text-emerald-400">found</span> ·{" "}
              <span className="text-rose-400">false alarms</span> ·{" "}
              <span className="text-amber-400">missed</span>
            </span>
          }
          ariaLabel={
            metrics
              ? `True positives ${metrics.tp}, false positives ${metrics.fp}, false negatives ${metrics.fn}`
              : "Event counts unavailable"
          }
        />
        <MetricCard
          label="Threshold"
          value={threshold === null || threshold === undefined ? "--" : threshold.toFixed(3)}
          sub={
            <span className="text-[11px] text-muted-foreground">
              {variant === "lstm"
                ? "dynamic, picked without labels"
                : "fixed 3-sigma rule"}
            </span>
          }
          ariaLabel={`Detection threshold ${threshold}`}
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-lg border border-border bg-muted/30 px-4 py-2.5 font-mono text-xs tabular-nums text-muted-foreground">
        {windowLength != null && (
          <span>
            window L=<span className="text-foreground">{windowLength}</span>
          </span>
        )}
        {epochsRun != null && (
          <span>
            epochs trained=<span className="text-foreground">{epochsRun}</span>
          </span>
        )}
        {valLoss != null && (
          <span>
            val loss=<span className="text-foreground">{valLoss.toExponential(3)}</span>
          </span>
        )}
        {metrics && "totalAnomalies" in metrics && (
          <span className="inline-flex items-center gap-1">
            <Crosshair className="h-3.5 w-3.5" aria-hidden />
            labeled events=<span className="text-foreground">{metrics.totalAnomalies}</span>
          </span>
        )}
      </div>
    </div>
  );
}
