"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, BellRing, Radar, RefreshCw, ScanSearch } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAlertFeed } from "@/hooks/use-mission-data";
import { useMissionStore } from "@/lib/store";
import type { AlertSeverity, AlertVerdict, FeedAlert } from "@/lib/types";
import { cn } from "@/lib/utils";

const SEVERITY_DOT: Record<AlertSeverity, string> = {
  critical: "bg-rose-500",
  high: "bg-orange-500",
  medium: "bg-amber-400",
  low: "bg-zinc-400",
};

const VERDICT_BADGE: Record<AlertVerdict, string> = {
  confirmed: "border-emerald-500/40 bg-emerald-500/10 text-emerald-400",
  "false-alarm": "border-rose-500/40 bg-rose-500/10 text-rose-400",
  missed: "border-amber-500/40 bg-amber-500/10 text-amber-400",
};

const VERDICT_LABEL: Record<AlertVerdict, string> = {
  confirmed: "Confirmed",
  "false-alarm": "False alarm",
  missed: "Missed",
};

function fmtSteps(n: number): string {
  return n.toLocaleString("en-US");
}

function SummaryChip({
  label,
  value,
  className,
  onClick,
  active,
}: {
  label: string;
  value: number | string;
  className?: string;
  onClick?: () => void;
  active?: boolean;
}) {
  const Comp = onClick ? "button" : "div";
  return (
    <Comp
      onClick={onClick}
      className={cn(
        "flex min-h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 text-left transition-colors",
        onClick && "hover:border-emerald-500/40 hover:bg-accent",
        active && "border-emerald-500/50 bg-emerald-500/10",
      )}
      aria-label={`${label}: ${value}`}
    >
      <span className="font-mono text-lg font-semibold tabular-nums">{value}</span>
      <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
    </Comp>
  );
}

export function AlertFeed() {
  const feedQuery = useAlertFeed();
  const [spacecraftFilter, setSpacecraftFilter] = useState<"all" | "SMAP" | "MSL">("all");
  const [modelFilter, setModelFilter] = useState<"all" | "lstm" | "baseline">("all");
  const [verdictFilter, setVerdictFilter] = useState<"all" | AlertVerdict>("all");
  const [natureFilter, setNatureFilter] = useState<"all" | "point" | "contextual">("all");

  const selectChannelAndRun = useMissionStore((s) => s.selectChannelAndRun);
  const setDetectionView = useMissionStore((s) => s.setDetectionView);

  const data = feedQuery.data ?? null;

  const filtered = useMemo(() => {
    if (!data) return [];
    return data.alerts.filter(
      (a) =>
        (spacecraftFilter === "all" || a.spacecraft === spacecraftFilter) &&
        (modelFilter === "all" || a.model === modelFilter) &&
        (verdictFilter === "all" || a.verdict === verdictFilter) &&
        (natureFilter === "all" || a.nature === natureFilter),
    );
  }, [data, spacecraftFilter, modelFilter, verdictFilter, natureFilter]);

  const inspect = (a: FeedAlert) => {
    if (a.model === "lstm") {
      selectChannelAndRun(a.channelId, a.runId);
    } else {
      selectChannelAndRun(a.channelId);
      setDetectionView("baseline");
    }
    requestAnimationFrame(() => {
      document.getElementById("channels")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const summary = data?.summary ?? null;

  return (
    <section id="alerts" className="scroll-mt-16">
      <div className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="mb-6 max-w-2xl">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-emerald-400">
            Alert Review Board
          </p>
          <h2 className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
            Every detection, explained and reviewable
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            A live feed of alerts across the whole fleet — each with its evidence
            (signal ratio, raw deviation, command context), a verdict against expert
            labels, and severity ranking. Click any row to inspect the channel.
          </p>
        </div>

        {feedQuery.isError ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
              <AlertTriangle className="h-5 w-5 text-rose-500" aria-hidden />
              <p className="text-sm text-muted-foreground">
                Failed to load the alert feed: {feedQuery.error?.message}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => feedQuery.refetch()}
                className="min-h-11"
              >
                <RefreshCw className="mr-2 h-4 w-4" aria-hidden />
                Retry
              </Button>
            </CardContent>
          </Card>
        ) : !data ? (
          <div className="space-y-3" aria-hidden>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
            <Skeleton className="h-72 w-full" />
          </div>
        ) : (
          <div className="space-y-4">
            {/* Summary chips */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="flex flex-wrap gap-3"
            >
              <SummaryChip label="alerts" value={summary?.total ?? 0} />
              <SummaryChip
                label="confirmed"
                value={summary?.confirmed ?? 0}
                className="border-emerald-500/30"
                onClick={() =>
                  setVerdictFilter((v) => (v === "confirmed" ? "all" : "confirmed"))
                }
                active={verdictFilter === "confirmed"}
              />
              <SummaryChip
                label="false alarms"
                value={summary?.falseAlarms ?? 0}
                className="border-rose-500/30"
                onClick={() =>
                  setVerdictFilter((v) => (v === "false-alarm" ? "all" : "false-alarm"))
                }
                active={verdictFilter === "false-alarm"}
              />
              <SummaryChip
                label="missed"
                value={summary?.missed ?? 0}
                className="border-amber-500/30"
                onClick={() => setVerdictFilter((v) => (v === "missed" ? "all" : "missed"))}
                active={verdictFilter === "missed"}
              />
              <SummaryChip label="runs scanned" value={summary?.runsIncluded ?? 0} />
              <SummaryChip
                label="SMAP"
                value={`${summary?.bySpacecraft.SMAP.total ?? 0}`}
              />
              <SummaryChip label="MSL" value={`${summary?.bySpacecraft.MSL.total ?? 0}`} />
            </motion.div>

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-2">
              <Radar className="h-4 w-4 text-muted-foreground" aria-hidden />
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                {filtered.length} of {data.alerts.length} alerts
              </span>
              <span className="ml-auto flex flex-wrap items-center gap-2">
                <Select
                  value={spacecraftFilter}
                  onValueChange={(v) => setSpacecraftFilter(v as "all" | "SMAP" | "MSL")}
                >
                  <SelectTrigger className="h-9 w-[120px] text-xs" aria-label="Filter by spacecraft">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All craft</SelectItem>
                    <SelectItem value="SMAP">SMAP</SelectItem>
                    <SelectItem value="MSL">MSL</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={modelFilter}
                  onValueChange={(v) => setModelFilter(v as "all" | "lstm" | "baseline")}
                >
                  <SelectTrigger className="h-9 w-[130px] text-xs" aria-label="Filter by model">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All models</SelectItem>
                    <SelectItem value="lstm">LSTM</SelectItem>
                    <SelectItem value="baseline">Baseline</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={verdictFilter}
                  onValueChange={(v) => setVerdictFilter(v as "all" | AlertVerdict)}
                >
                  <SelectTrigger className="h-9 w-[140px] text-xs" aria-label="Filter by verdict">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All verdicts</SelectItem>
                    <SelectItem value="confirmed">Confirmed</SelectItem>
                    <SelectItem value="false-alarm">False alarms</SelectItem>
                    <SelectItem value="missed">Missed</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={natureFilter}
                  onValueChange={(v) => setNatureFilter(v as "all" | "point" | "contextual")}
                >
                  <SelectTrigger className="h-9 w-[140px] text-xs" aria-label="Filter by nature">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All natures</SelectItem>
                    <SelectItem value="point">Point</SelectItem>
                    <SelectItem value="contextual">Contextual</SelectItem>
                  </SelectContent>
                </Select>
              </span>
            </div>

            {/* Feed table */}
            <Card>
              <CardContent className="px-0 pb-0 pt-0">
                {data.alerts.length === 0 ? (
                  <p className="px-6 py-10 text-center text-sm text-muted-foreground">
                    No alerts yet — run detection on a channel and the feed will fill in
                    here.
                  </p>
                ) : filtered.length === 0 ? (
                  <p className="px-6 py-10 text-center text-sm text-muted-foreground">
                    No alerts match the current filters.
                  </p>
                ) : (
                  <div className="scroll-slim max-h-[480px] overflow-auto rounded-lg">
                    <Table>
                      <TableHeader className="sticky top-0 z-10 bg-card">
                        <TableRow>
                          <TableHead className="text-xs">Severity</TableHead>
                          <TableHead className="text-xs">Channel</TableHead>
                          <TableHead className="text-xs">Craft</TableHead>
                          <TableHead className="text-xs">Model</TableHead>
                          <TableHead className="text-xs">Steps</TableHead>
                          <TableHead className="text-xs">Nature</TableHead>
                          <TableHead className="text-xs">Shape</TableHead>
                          <TableHead className="text-right text-xs">Ratio</TableHead>
                          <TableHead className="text-xs">Verdict</TableHead>
                          <TableHead className="text-right text-xs">
                            <span className="sr-only">Inspect</span>
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filtered.map((a) => (
                          <TableRow
                            key={`${a.runId}:${a.index}`}
                            className="cursor-pointer"
                            onClick={() => inspect(a)}
                            aria-label={`Inspect alert on ${a.channelId} at steps ${a.start} to ${a.end}`}
                          >
                            <TableCell>
                              <span className="flex items-center gap-2">
                                <span
                                  className={cn(
                                    "h-2 w-2 shrink-0 rounded-full",
                                    SEVERITY_DOT[a.severity],
                                  )}
                                  aria-label={`Severity ${a.severity}`}
                                />
                                <span
                                  className="h-1.5 w-10 overflow-hidden rounded-full bg-muted"
                                  aria-hidden
                                >
                                  <span
                                    className={cn(
                                      "block h-full rounded-full",
                                      SEVERITY_DOT[a.severity],
                                    )}
                                    style={{ width: `${a.severityScore}%` }}
                                  />
                                </span>
                                <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                                  {a.severityScore}
                                </span>
                              </span>
                            </TableCell>
                            <TableCell className="font-mono text-sm font-medium tabular-nums">
                              {a.channelId}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={cn(
                                  "px-1.5 py-0 text-[10px]",
                                  a.spacecraft === "SMAP"
                                    ? "border-emerald-500/40 text-emerald-400"
                                    : "border-amber-500/40 text-amber-400",
                                )}
                              >
                                {a.spacecraft}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={cn(
                                  "px-1.5 py-0 text-[10px] uppercase",
                                  a.model === "lstm"
                                    ? "border-emerald-500/40 text-emerald-400"
                                    : "border-zinc-500/40 text-zinc-400",
                                )}
                              >
                                {a.model}
                              </Badge>
                            </TableCell>
                            <TableCell className="font-mono text-xs tabular-nums text-muted-foreground">
                              {fmtSteps(a.start)}–{fmtSteps(a.end)}
                              <span className="ml-1 hidden text-[10px] md:inline">
                                ({a.duration} st)
                              </span>
                            </TableCell>
                            <TableCell>
                              <span
                                className={cn(
                                  "text-xs",
                                  a.nature === "contextual"
                                    ? "text-violet-400"
                                    : "text-sky-400",
                                )}
                              >
                                {a.nature}
                              </span>
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {a.shape}
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs tabular-nums">
                              {a.signalRatio !== null ? `${a.signalRatio.toFixed(1)}×` : "--"}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={cn("px-1.5 py-0 text-[10px]", VERDICT_BADGE[a.verdict])}
                              >
                                {VERDICT_LABEL[a.verdict]}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                size="sm"
                                variant="ghost"
                                className="min-h-9 px-2"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  inspect(a);
                                }}
                                aria-label={`Open alert on ${a.channelId} in the channel explorer`}
                              >
                                <ScanSearch className="h-3.5 w-3.5" aria-hidden />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>

            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <BellRing className="h-3.5 w-3.5 text-emerald-400" aria-hidden />
              Feed covers every completed run — LSTM and z-score baseline — ranked by a
              composite severity score (signal ratio, duration, raw deviation, verdict).
              Alerts are cached per run, so review boards stay reproducible.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

export default AlertFeed;
