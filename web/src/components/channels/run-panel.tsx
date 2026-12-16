"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  ExternalLink,
  Gauge,
  Loader2,
  Play,
  XCircle,
  Zap,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { useMissionStore } from "@/lib/store";
import { isRunActive, useDeployment, useStartRun } from "@/hooks/use-mission-data";
import type { ChannelListItem, LstmPreset, RunDetail } from "@/lib/types";

interface RunPanelProps {
  channelItem: ChannelListItem;
  selectedRun: RunDetail | null | undefined;
}

/* Real pipeline values (src/config.py + src/run_channel.py): every preset
   trains on the same L=250 window — they differ only in the training budget.
   Turbo maps to the CLI's --quick cap (10 epochs), Fast passes --epochs 15,
   Paper uses the MAX_EPOCHS default (25). No wall-clock claims: they vary
   with hardware. */
const PRESETS: Array<{
  value: LstmPreset;
  title: string;
  epochs: number;
  hint: string;
  warn?: string;
}> = [
  {
    value: "turbo",
    title: "Turbo",
    epochs: 10,
    hint: "Quick preset — the fewest epochs, fastest pass.",
  },
  {
    value: "fast",
    title: "Fast",
    epochs: 15,
    hint: "Middle budget — more epochs than Turbo.",
  },
  {
    value: "paper",
    title: "Paper",
    epochs: 25,
    hint: "Paper settings — the full training budget.",
    warn: "The slowest preset.",
  },
];

type PresetDef = (typeof PRESETS)[number];

function PresetCardBody({ p }: { p: PresetDef }) {
  return (
    <>
      <span className="flex items-center justify-between">
        <span className="text-sm font-semibold">{p.title}</span>
        <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
          {p.epochs} epochs
        </span>
      </span>
      <span className="mt-1 block text-[11px] leading-snug text-muted-foreground">
        {p.hint}
      </span>
      {p.warn && (
        <span className="mt-1 flex items-center gap-1 text-[11px] text-primary">
          <AlertTriangle className="h-3 w-3" aria-hidden />
          {p.warn}
        </span>
      )}
    </>
  );
}

/* Factual note shared by both modes: the window claim is per-pipeline, not
   per-preset (run_channel.py always trains on L=250). */
function WindowNote() {
  return (
    <p className="text-[11px] leading-snug text-muted-foreground">
      Every preset trains on the same L=250 sliding window — they differ only
      in training epochs.
    </p>
  );
}

function statusIcon(status: string) {
  if (status === "done") {
    return <CheckCircle2 className="h-4 w-4 shrink-0 text-success/80" aria-hidden />;
  }
  if (status === "error") {
    return <XCircle className="h-4 w-4 shrink-0 text-destructive" aria-hidden />;
  }
  return <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" aria-hidden />;
}

export function RunPanel({ channelItem, selectedRun }: RunPanelProps) {
  const [preset, setPreset] = useState<LstmPreset>("turbo");
  const selectRun = useMissionStore((s) => s.selectRun);
  const startRun = useStartRun(channelItem.id);
  const { data: deployment } = useDeployment();
  const isSnapshot = deployment === "snapshot";

  const activeRun =
    selectedRun && isRunActive(selectedRun.status)
      ? selectedRun
      : channelItem.lstmRuns.find((r) => isRunActive(r.status)) ?? null;
  const anyActive = !!activeRun;

  const start = () => {
    startRun.mutate(preset, {
      onSuccess: (data) => {
        selectRun(channelItem.id, data.runId);
        toast.success(`Detection queued — ${preset} preset`, {
          description: data.reused
            ? "An identical run was already queued; reusing it."
            : "The background worker will pick it up within a second.",
        });
      },
      onError: (err) => {
        toast.error("Failed to queue detection run", { description: err.message });
      },
    });
  };

  return (
    <div className="space-y-4">
      {/* Preset selection */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Zap className="h-4 w-4 text-muted-foreground" aria-hidden />
            Run detection
            <span className="ml-auto font-mono text-[11px] font-normal text-muted-foreground">
              one LSTM per channel
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {isSnapshot ? (
            <div className="space-y-3">
              {/* Presets stay visible (disabled) so the panel still shows what
                  the pipeline offers; runs themselves can't be queued here. */}
              <div
                className="grid gap-2 opacity-60 select-none sm:grid-cols-3"
                aria-label="Presets — disabled in this deployment"
              >
                {PRESETS.map((p) => (
                  <div
                    key={p.value}
                    aria-disabled="true"
                    className="min-h-11 rounded-lg border border-border p-3"
                  >
                    <PresetCardBody p={p} />
                  </div>
                ))}
              </div>
              <WindowNote />
              <p className="text-sm leading-relaxed text-muted-foreground">
                This deployment serves precomputed detection runs from the real
                NASA dataset. Training new LSTM runs needs the Python pipeline
                with the dataset on disk — clone the repository and run the
                pipeline locally to queue new runs. The z-score baseline and
                every baked run below stay fully explorable.
              </p>
              <a
                href="https://github.com/mrshah-xo/Spacecraft-Anomaly-Detection#getting-started"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              >
                Run locally
                <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              </a>
            </div>
          ) : (
            <>
          <div
            role="radiogroup"
            aria-label="Preset selection"
            className="grid gap-2 sm:grid-cols-3"
          >
            {PRESETS.map((p) => {
              const selected = p.value === preset;
              return (
                <button
                  key={p.value}
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setPreset(p.value)}
                  className={cn(
                    "min-h-11 rounded-lg border p-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                    selected
                      ? "border-foreground/40 bg-accent"
                      : "border-border hover:bg-accent",
                  )}
                >
                  <PresetCardBody p={p} />
                </button>
              );
            })}
          </div>

          <WindowNote />

          <div className="flex flex-wrap items-center gap-3">
            <Button
              onClick={start}
              disabled={anyActive || startRun.isPending}
              className="flex-1 sm:flex-none sm:px-6"
              aria-label={
                anyActive ? "Detection run in progress" : "Queue LSTM detection run"
              }
            >
              {anyActive ? (
                <>
                  <Loader2 className="animate-spin" aria-hidden />
                  Run in progress&hellip;
                </>
              ) : (
                <>
                  <Play aria-hidden />
                  Run detection
                </>
              )}
            </Button>
            {startRun.isPending && (
              <span className="text-xs text-muted-foreground">Queueing&hellip;</span>
            )}
          </div>

          {/* Active run progress */}
          {activeRun && (
            <div
              className="rounded-lg border border-border bg-muted/30 p-3"
              role="status"
              aria-live="polite"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-2 font-medium text-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" aria-hidden />
                  {activeRun.stage || "Working"}
                  <Badge
                    variant="outline"
                    className="px-2 py-0 font-mono text-[10px] uppercase text-muted-foreground"
                  >
                    {activeRun.preset}
                  </Badge>
                </span>
                <span className="font-mono tabular-nums text-muted-foreground">
                  {Math.round(activeRun.progress * 100)}%
                </span>
              </div>
              <Progress
                value={Math.max(2, activeRun.progress * 100)}
                className="mt-2 h-1.5"
                aria-label={`Detection progress ${Math.round(activeRun.progress * 100)}%`}
              />
            </div>
          )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Baseline summary */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Gauge className="h-4 w-4 text-muted-foreground" aria-hidden />
            z-score baseline
            <span className="ml-auto font-mono text-[11px] font-normal text-muted-foreground">
              |x − μ| &gt; 3σ
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {channelItem.baseline ? (
            <div className="grid grid-cols-5 gap-1 text-center sm:gap-2">
              {(
                [
                  ["P", channelItem.baseline.precision, "text-foreground"],
                  ["R", channelItem.baseline.recall, "text-foreground"],
                  ["TP", channelItem.baseline.tp, "text-foreground"],
                  ["FP", channelItem.baseline.fp, "text-destructive"],
                  ["FN", channelItem.baseline.fn, "text-destructive"],
                ] as Array<[string, number, string]>
              ).map(([label, value, color]) => (
                <div key={label} className="min-w-0 rounded-lg bg-muted/40 px-1 py-2 sm:px-2">
                  <p className="text-[10px] font-medium uppercase text-muted-foreground">
                    {label}
                  </p>
                  <p
                    className={cn(
                      "mt-1 font-mono text-xs font-semibold tabular-nums sm:text-sm",
                      color,
                    )}
                  >
                    {label === "P" || label === "R"
                      ? `${(value * 100).toFixed(1)}%`
                      : value}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Baseline not evaluated yet on this channel.
            </p>
          )}
        </CardContent>
      </Card>

      {/* LSTM runs on this channel */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock3 className="h-4 w-4 text-muted-foreground" aria-hidden />
            LSTM runs
            <span className="ml-auto font-mono text-[11px] font-normal tabular-nums text-muted-foreground">
              {channelItem.lstmRuns.length}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {channelItem.lstmRuns.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No LSTM runs yet on this channel. Pick a preset above and run detection.
            </p>
          ) : (
            <div
              className="scroll-slim max-h-56 space-y-2 overflow-y-auto pr-1"
              aria-label="LSTM run history"
            >
              {channelItem.lstmRuns.map((run) => {
                const selected = run.id === selectedRun?.id;
                return (
                  <button
                    key={run.id}
                    onClick={() => selectRun(channelItem.id, run.id)}
                    className={cn(
                      "flex min-h-11 w-full items-center gap-2 rounded-md border px-3 py-2 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                      selected
                        ? "border-foreground/40 bg-accent"
                        : "border-transparent hover:border-border hover:bg-accent",
                    )}
                    aria-label={`LSTM run ${run.preset}, status ${run.status}`}
                  >
                    {statusIcon(run.status)}
                    <Badge
                      variant="outline"
                      className="px-2 py-0 text-[10px] uppercase text-muted-foreground"
                    >
                      {run.preset}
                    </Badge>
                    <span className="min-w-0 truncate text-xs text-muted-foreground">
                      {isRunActive(run.status)
                        ? `${run.stage || "Working"} · ${Math.round(run.progress * 100)}%`
                        : run.status === "done"
                          ? `P ${((run.precision ?? 0) * 100).toFixed(1)}% · R ${((run.recall ?? 0) * 100).toFixed(1)}%`
                          : "Failed"}
                    </span>
                    {run.status === "done" && run.threshold !== null && (
                      <span className="ml-auto hidden font-mono text-[10px] tabular-nums text-muted-foreground sm:block">
                        thr {run.threshold.toFixed(3)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
