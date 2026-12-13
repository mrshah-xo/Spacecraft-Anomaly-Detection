"use client";

/**
 * Console right pane — the OpenMCT-style "inspector". Metadata and run state
 * for the selected channel, one glance, no scrolling narrative. Everything is
 * read from the same TanStack Query caches the center pane uses, so this pane
 * costs no extra requests and never disagrees with the charts.
 *
 * ASTRO flat style: hairline cards, mono numerals, red reserved for anomalies.
 */

import { Activity, Gauge, Layers, Radar } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { FleetPulse } from "@/components/console/fleet-pulse";
import { cn } from "@/lib/utils";
import { useMissionStore } from "@/lib/store";
import { isRunActive, useChannel, useChannels } from "@/hooks/use-mission-data";
import type { LstmRunSummary } from "@/lib/types";

function fmt(v: number | null | undefined): string {
  return v === null || v === undefined ? "--" : (v * 100).toFixed(1) + "%";
}

function RunStatusDot({ status }: { status: LstmRunSummary["status"] }) {
  const cls =
    isRunActive(status)
      ? "bg-amber-500 motion-safe:animate-pulse"
      : status === "done"
        ? "bg-success/80"
        : status === "error"
          ? "bg-destructive"
          : "bg-muted-foreground/50";
  const label =
    status === "done"
      ? "done"
      : status === "error"
        ? "failed"
        : isRunActive(status)
          ? "in progress"
          : "queued";
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className={cn("h-1.5 w-1.5 rounded-full", cls)} />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function ConsoleInspector() {
  const selectedId = useMissionStore((s) => s.selectedChannelId);
  const selectRun = useMissionStore((s) => s.selectRun);
  const selectedRunId = useMissionStore((s) =>
    selectedId ? (s.selectedRunByChannel[selectedId] ?? null) : null,
  );

  const channelsQuery = useChannels();
  const item = channelsQuery.data?.find((c) => c.id === selectedId) ?? null;
  const detailQuery = useChannel(selectedId);
  const detail = detailQuery.data ?? null;

  if (!selectedId) {
    return (
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
          <Radar className="h-5 w-5 text-muted-foreground" aria-hidden />
          <p className="text-sm text-muted-foreground">
            Select a channel to inspect its metadata, labeled anomalies and
            detection runs.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (detailQuery.isLoading || channelsQuery.isLoading) {
    return (
      <div className="space-y-3" aria-hidden>
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (detailQuery.isError || !detail || !item) {
    return (
      <Card>
        <CardContent className="py-6 text-center text-sm text-muted-foreground">
          Inspector unavailable: {detailQuery.error?.message ?? "channel not found"}
        </CardContent>
      </Card>
    );
  }

  const { channel, anomalies, trainStats, testStats } = detail;
  const baseline = item.baseline;

  return (
    <div className="space-y-4">
      {/* Channel metadata */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Activity className="h-4 w-4 text-muted-foreground" aria-hidden />
            Channel
          </CardTitle>
          <CardDescription className="font-mono text-base font-semibold text-foreground">
            {channel.id}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 pt-0">
          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
            <span className="text-muted-foreground">Spacecraft</span>
            <span className="text-right font-mono tabular-nums">{channel.spacecraft}</span>
            <span className="text-muted-foreground">Features</span>
            <span className="text-right font-mono tabular-nums">{channel.numFeatures}</span>
            <span className="text-muted-foreground">Train steps</span>
            <span className="text-right font-mono tabular-nums">{channel.trainSteps.toLocaleString()}</span>
            <span className="text-muted-foreground">Test steps</span>
            <span className="text-right font-mono tabular-nums">{channel.testSteps.toLocaleString()}</span>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-border pt-2 text-xs">
            <span className="text-muted-foreground">Train mean / std</span>
            <span className="text-right font-mono tabular-nums">
              {trainStats.mean.toFixed(2)} / {trainStats.std.toFixed(2)}
            </span>
            <span className="text-muted-foreground">Test mean / std</span>
            <span className="text-right font-mono tabular-nums">
              {testStats.mean.toFixed(2)} / {testStats.std.toFixed(2)}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Labeled anomalies (ground truth) */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Layers className="h-4 w-4 text-muted-foreground" aria-hidden />
            Labeled anomalies
          </CardTitle>
          <CardDescription>
            Expert ground truth on the test window —{" "}
            {anomalies.length === 0 ? "none" : `${anomalies.length} interval${anomalies.length === 1 ? "" : "s"}`}
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          {anomalies.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              This channel is nominal across the whole test window.
            </p>
          ) : (
            <ul
              className="scroll-slim max-h-44 space-y-1 overflow-y-auto pr-1"
              aria-label="Labeled anomaly intervals"
            >
              {anomalies.map((a, i) => (
                <li
                  key={`${a.start}-${a.end}-${i}`}
                  className="flex items-center gap-2 rounded-md border border-border bg-muted/30 px-2 py-1.5 text-xs"
                >
                  <Badge
                    variant="outline"
                    className={cn(
                      "px-1.5 py-0 font-mono text-[10px]",
                      a.class === "point"
                        ? "border-destructive/40 bg-destructive/10 text-destructive"
                        : "border-border bg-muted/40 text-muted-foreground",
                    )}
                  >
                    {a.class}
                  </Badge>
                  <span className="font-mono tabular-nums text-muted-foreground">
                    [{a.start.toLocaleString()} – {a.end.toLocaleString()}]
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Run state */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Gauge className="h-4 w-4 text-muted-foreground" aria-hidden />
            Detection runs
          </CardTitle>
          <CardDescription>Click a run to load it into the charts</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 pt-0">
          {baseline ? (
            <button
              onClick={() => selectRun(channel.id, baseline.id)}
              className={cn(
                "flex w-full min-h-11 items-center gap-2 rounded-md border px-3 py-2 text-left text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                selectedRunId === baseline.id
                  ? "border-foreground/40 bg-accent"
                  : "border-border hover:bg-accent",
              )}
            >
              <span className="font-mono font-medium">baseline</span>
              <span className="text-muted-foreground">z&gt;3&sigma;</span>
              <span className="ml-auto flex items-center gap-2 font-mono tabular-nums text-muted-foreground">
                P {fmt(baseline.precision)} · R {fmt(baseline.recall)}
              </span>
            </button>
          ) : (
            <p className="text-xs text-muted-foreground">No baseline run yet.</p>
          )}

          {item.lstmRuns.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No LSTM runs on this channel — queue one from the run panel in the
              center pane.
            </p>
          ) : (
            <ul className="space-y-1" aria-label="LSTM runs">
              {item.lstmRuns.map((r) => (
                <li key={r.id}>
                  <button
                    onClick={() => selectRun(channel.id, r.id)}
                    className={cn(
                      "flex w-full min-h-11 items-center gap-2 rounded-md border px-3 py-2 text-left text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                      selectedRunId === r.id
                        ? "border-foreground/40 bg-accent"
                        : "border-border hover:bg-accent",
                    )}
                  >
                    <RunStatusDot status={r.status} />
                    <span className="font-mono font-medium">{r.preset}</span>
                    <span className="truncate font-mono text-[10px] text-muted-foreground">
                      {r.id}
                    </span>
                    <span className="ml-auto whitespace-nowrap font-mono tabular-nums text-muted-foreground">
                      {r.status === "done"
                        ? `P ${fmt(r.precision)} · R ${fmt(r.recall)}`
                        : r.status}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Fleet pulse — whole-mission aggregates and a quick-jump list, the
          DSN-Now-style "network at a glance" under the per-channel tools. */}
      <FleetPulse />
    </div>
  );
}
