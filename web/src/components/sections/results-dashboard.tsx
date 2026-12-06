"use client";

/**
 * PART III — DETECTION · 04 #results — "Baseline vs LSTM, across the whole
 * fleet". ASTRO flat style: hairline-bordered cards and a scrollable
 * mono telemetry table; FP/FN stay red as anomaly semantics.
 */

import { useMemo } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, BrainCircuit, Copy, Gauge, RefreshCw, Table2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AggregateBars } from "@/components/charts/aggregate-bars";
import { SectionHeading } from "@/components/sections/section-heading";
import { useResults } from "@/hooks/use-mission-data";
import type { Aggregate } from "@/lib/types";

function pct(v: number | null | undefined): string {
  return v === null || v === undefined ? "--" : `${(v * 100).toFixed(1)}%`;
}

function AggregateCard({
  title,
  icon,
  aggregate,
  tone,
  note,
}: {
  title: string;
  icon: React.ReactNode;
  aggregate: Aggregate | null;
  tone: "baseline" | "lstm";
  note?: string;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          {icon}
          {title}
          <Badge
            variant="outline"
            className="ml-auto px-2 py-0 font-mono text-[10px] text-muted-foreground"
          >
            {tone === "lstm" ? "LSTM" : "z > 3σ"}
          </Badge>
        </CardTitle>
        <CardDescription>
          {aggregate
            ? `${aggregate.channelsEvaluated} channel${aggregate.channelsEvaluated === 1 ? "" : "s"} evaluated`
            : (note ?? "No completed runs yet")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {aggregate ? (
          <div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs text-muted-foreground">Precision</p>
                <p className="font-mono text-2xl font-semibold tabular-nums">
                  {pct(aggregate.precision)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Recall</p>
                <p className="font-mono text-2xl font-semibold tabular-nums">
                  {pct(aggregate.recall)}
                </p>
              </div>
            </div>
            <p className="mt-3 font-mono text-xs tabular-nums text-muted-foreground">
              TP <span className="text-foreground">{aggregate.tp}</span> · FP{" "}
              <span className="text-destructive">{aggregate.fp}</span> · FN{" "}
              <span className="text-destructive">{aggregate.fn}</span>
            </p>
          </div>
        ) : (
          <Skeleton className="h-20 w-full" aria-hidden />
        )}
      </CardContent>
    </Card>
  );
}

function buildResumeLine(
  lstm: Aggregate | null,
  baseline: Aggregate | null,
): string {
  const anomaliesEvaluated = (a: Aggregate | null) =>
    a ? a.byClass.point.total + a.byClass.contextual.total : 0;
  const x = lstm ? `${(lstm.precision * 100).toFixed(1)}%` : "--%";
  const y = lstm ? `${(lstm.recall * 100).toFixed(1)}%` : "--%";
  const z = baseline ? `${(baseline.recall * 100).toFixed(1)}%` : "--%";

  if (lstm) {
    const evaluated = anomaliesEvaluated(lstm);
    return `Built an LSTM anomaly detector with dynamic thresholding on real NASA SMAP and Curiosity rover telemetry, reaching ${x} precision and ${y} recall across the ${evaluated} expert-labeled anomalies on the ${lstm.channelsEvaluated} channel${lstm.channelsEvaluated === 1 ? "" : "s"} evaluated so far (versus ${z} recall for a z-score baseline).`;
  }
  if (baseline) {
    const evaluated = anomaliesEvaluated(baseline);
    return `Ran the 3-sigma z-score baseline on real NASA SMAP and Curiosity rover telemetry: ${z} recall across the ${evaluated} expert-labeled anomalies on ${baseline.channelsEvaluated} channel${baseline.channelsEvaluated === 1 ? "" : "s"}. LSTM runs can be queued from the channel explorer.`;
  }
  return "No detection runs completed yet — results appear here after the baseline seeds.";
}

export function ResultsDashboard() {
  const resultsQuery = useResults();
  const results = resultsQuery.data;

  const resumeLine = useMemo(
    () => buildResumeLine(results?.lstm ?? null, results?.baseline ?? null),
    [results],
  );

  const copyResume = async () => {
    try {
      await navigator.clipboard.writeText(resumeLine);
      toast.success("Resume line copied to clipboard");
    } catch {
      toast.error("Copy failed", {
        description: "Your browser blocked clipboard access. Select the text manually.",
      });
    }
  };

  return (
    <section id="results" className="border-y border-border bg-muted/20">
      <div className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
        <SectionHeading
          index="04"
          kicker="Results"
          title="Baseline vs LSTM, across the whole fleet"
          className="mb-6"
          description="Event-level precision and recall aggregated over every evaluated channel — grouped by spacecraft and anomaly class — plus the per-channel breakdown behind the numbers."
        />

        {resultsQuery.isError ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
              <AlertTriangle className="h-5 w-5 text-destructive" aria-hidden />
              <p className="text-sm text-muted-foreground">
                Failed to load results: {resultsQuery.error?.message}
              </p>
              <Button
                variant="outline"
                onClick={() => resultsQuery.refetch()}
              >
                <RefreshCw aria-hidden />
                Retry
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {/* Aggregate cards */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.3, ease: "easeOut" }}
              className="grid gap-4 lg:grid-cols-2"
            >
              <AggregateCard
                title="z-score baseline"
                icon={<Gauge className="h-4 w-4 text-muted-foreground" aria-hidden />}
                aggregate={results?.baseline ?? null}
                tone="baseline"
                note="Loading baseline aggregates…"
              />
              <AggregateCard
                title="LSTM + dynamic threshold"
                icon={<BrainCircuit className="h-4 w-4 text-muted-foreground" aria-hidden />}
                aggregate={results?.lstm ?? null}
                tone="lstm"
                note="Waiting for the first LSTM run to complete…"
              />
            </motion.div>

            {/* Grouped bars */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.3, ease: "easeOut" }}
            >
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">
                    Event-level recall — by spacecraft and anomaly class
                  </CardTitle>
                  <CardDescription>
                    Hover a bar for precision and TP/FP/FN detail. The dashed line marks
                    the Telemanom paper&apos;s 80.0% recall.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <AggregateBars
                    baseline={results?.baseline ?? null}
                    lstm={results?.lstm ?? null}
                  />
                </CardContent>
              </Card>
            </motion.div>

            {/* Per-channel table */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Table2 className="h-4 w-4 text-muted-foreground" aria-hidden />
                  Per-channel results
                  {results && (
                    <span className="ml-auto font-mono text-xs font-normal tabular-nums text-muted-foreground">
                      {results.perChannel.length} completed run
                      {results.perChannel.length === 1 ? "" : "s"}
                    </span>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {!results ? (
                  <div className="space-y-2" aria-hidden>
                    {Array.from({ length: 6 }).map((_, i) => (
                      <Skeleton key={i} className="h-10 w-full" />
                    ))}
                  </div>
                ) : results.perChannel.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    No completed runs yet.
                  </p>
                ) : (
                  <div className="scroll-slim max-h-96 overflow-auto rounded-lg border">
                    <Table>
                      <TableHeader className="sticky top-0 z-10 bg-card">
                        <TableRow>
                          <TableHead className="text-xs">Channel</TableHead>
                          <TableHead className="text-xs">Spacecraft</TableHead>
                          <TableHead className="text-xs">Model</TableHead>
                          <TableHead className="text-xs">Preset</TableHead>
                          <TableHead className="text-right text-xs">TP</TableHead>
                          <TableHead className="text-right text-xs">FP</TableHead>
                          <TableHead className="text-right text-xs">FN</TableHead>
                          <TableHead className="text-right text-xs">Precision</TableHead>
                          <TableHead className="text-right text-xs">Recall</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {results.perChannel.map((row) => (
                          <TableRow key={row.runId}>
                            <TableCell className="font-mono text-sm font-medium tabular-nums">
                              {row.channelId}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className="px-2 py-0 text-[10px] text-muted-foreground"
                              >
                                {row.spacecraft}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className="px-2 py-0 font-mono text-[10px] uppercase text-muted-foreground"
                              >
                                {row.model}
                              </Badge>
                            </TableCell>
                            <TableCell className="font-mono text-xs text-muted-foreground">
                              {row.preset}
                            </TableCell>
                            <TableCell className="text-right font-mono text-sm tabular-nums text-foreground">
                              {row.tp}
                            </TableCell>
                            <TableCell className="text-right font-mono text-sm tabular-nums text-destructive">
                              {row.fp}
                            </TableCell>
                            <TableCell className="text-right font-mono text-sm tabular-nums text-destructive">
                              {row.fn}
                            </TableCell>
                            <TableCell className="text-right font-mono text-sm tabular-nums">
                              {pct(row.precision)}
                            </TableCell>
                            <TableCell className="text-right font-mono text-sm tabular-nums">
                              {pct(row.recall)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Resume line generator */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Resume line</CardTitle>
                <CardDescription>
                  One sentence for your CV or README, filled from the live pipeline
                  numbers.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="rounded-lg border border-border bg-muted/30 p-4 text-sm leading-relaxed">
                  {resumeLine}
                </p>
                <div className="flex items-center gap-3">
                  <Button
                    onClick={copyResume}
                    disabled={!results?.lstm}
                    aria-label="Copy resume line to clipboard"
                  >
                    <Copy aria-hidden />
                    Copy line
                  </Button>
                  {!results?.lstm && (
                    <span className="text-xs text-muted-foreground">
                      LSTM numbers appear once the first run completes.
                    </span>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </section>
  );
}
