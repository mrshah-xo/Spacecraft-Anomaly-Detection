"use client";

import { useEffect } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  BrainCircuit,
  Gauge,
  LineChart,
  Radar,
  RefreshCw,
  Satellite,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TelemetryChart } from "@/components/charts/telemetry-chart";
import { DetectionChart } from "@/components/charts/detection-chart";
import { ErrorChart } from "@/components/charts/error-chart";
import { AlertReview } from "@/components/channels/alert-review";
import { MetricsCards } from "@/components/channels/metrics-cards";
import { RunPanel } from "@/components/channels/run-panel";
import { cn } from "@/lib/utils";
import { useMissionStore, type DetectionView } from "@/lib/store";
import { isRunActive, useChannel, useChannels, useRun, useRunSeries } from "@/hooks/use-mission-data";
import type { RunDetail } from "@/lib/types";

function Chip({ label, value }: { label: string; value: string }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-md border border-border bg-muted/30 px-2 py-1 font-mono text-[11px] tabular-nums text-muted-foreground">
      {label}
      <span className="font-semibold text-foreground">{value}</span>
    </span>
  );
}

function DetectionSkeleton() {
  return (
    <div className="space-y-3" aria-hidden>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-20 w-full" />
        ))}
      </div>
      <Skeleton className="h-72 w-full" />
      <Skeleton className="h-52 w-full" />
    </div>
  );
}

function EmptyDetection({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-10 text-center">
      <BrainCircuit className="h-5 w-5 text-muted-foreground" aria-hidden />
      <p className="max-w-sm text-sm text-muted-foreground">{message}</p>
    </div>
  );
}

function RunErrorAlert({ run }: { run: RunDetail }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4"
    >
      <AlertTriangle className="mt-1 h-4 w-4 shrink-0 text-destructive" aria-hidden />
      <div>
        <p className="text-sm font-medium text-foreground">Detection run failed</p>
        <p className="mt-1 font-mono text-xs text-muted-foreground">
          {run.error ?? "Unknown error"}
        </p>
      </div>
    </div>
  );
}

export function ChannelDetail({
  /** Console-only: pin the channel header card to the top of its scroll pane. */
  stickyHeader = false,
}: {
  stickyHeader?: boolean;
} = {}) {
  const selectedId = useMissionStore((s) => s.selectedChannelId);
  const detectionView = useMissionStore((s) => s.detectionView);
  const setDetectionView = useMissionStore((s) => s.setDetectionView);
  const selectRun = useMissionStore((s) => s.selectRun);

  const channelsQuery = useChannels();
  const channelItem = channelsQuery.data?.find((c) => c.id === selectedId) ?? null;

  const detailQuery = useChannel(selectedId);
  const detail = detailQuery.data ?? null;

  const selectedRunId = useMissionStore((s) =>
    s.selectedChannelId ? (s.selectedRunByChannel[s.selectedChannelId] ?? null) : null,
  );
  const runQuery = useRun(selectedRunId);
  const run = runQuery.data ?? null;
  const runDone = run?.status === "done";

  const lstmSeriesQuery = useRunSeries(selectedRunId, runDone);
  const baselineId = channelItem?.baseline?.id ?? null;
  const baselineSeriesQuery = useRunSeries(baselineId, detectionView === "baseline");

  // auto-select the most recent LSTM run when a channel is opened
  useEffect(() => {
    if (!selectedId || !channelItem) return;
    const state = useMissionStore.getState();
    const current = state.selectedRunByChannel[selectedId];
    if (!current && channelItem.lstmRuns.length > 0) {
      state.selectRun(selectedId, channelItem.lstmRuns[0].id);
    }
  }, [selectedId, channelItem]);

  // switch channels -> back to LSTM view
  useEffect(() => {
    setDetectionView("lstm");
  }, [selectedId, setDetectionView]);

  /* ---------------- empty / loading / error shells ---------------- */

  if (!selectedId) {
    return (
      <Card className="flex min-h-[420px] items-center justify-center">
        <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-border bg-muted/40">
            <Radar className="h-5 w-5 text-muted-foreground" aria-hidden />
          </span>
          <p className="text-base font-medium">Select a channel to explore</p>
          <p className="max-w-xs text-sm text-muted-foreground">
            81 real telemetry channels from SMAP and the MSL Curiosity rover are
            loaded — pick one on the left to inspect its raw signal, labeled
            anomalies and detection runs.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (detailQuery.isLoading) {
    return (
      <div className="space-y-4" aria-hidden>
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-[380px] w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (detailQuery.isError || !detail) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <AlertTriangle className="h-5 w-5 text-destructive" aria-hidden />
          <p className="text-sm text-muted-foreground">
            Failed to load channel {selectedId}:{" "}
            {detailQuery.error?.message ?? "not found"}
          </p>
          <Button
            variant="outline"
            onClick={() => detailQuery.refetch()}
          >
            <RefreshCw aria-hidden />
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  const { channel, anomalies } = detail;
  const runConfig = (run?.config ?? {}) as { windowLength?: number; epochs?: number };
  const lstmSeries =
    runDone && lstmSeriesQuery.data?.model === "lstm" ? lstmSeriesQuery.data : null;
  const baselineSeries =
    detectionView === "baseline" && baselineSeriesQuery.data?.model === "baseline"
      ? baselineSeriesQuery.data
      : null;

  /* ---------------- detection body by view ---------------- */

  let detectionBody: React.ReactNode;
  if (detectionView === "lstm") {
    if (run && isRunActive(run.status)) {
      detectionBody = (
        <div className="space-y-3">
          <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
            <BrainCircuit className="h-4 w-4 text-muted-foreground" aria-hidden />
            {run.stage || "Training"} — {Math.round(run.progress * 100)}%. Charts load
            automatically when the run completes.
          </p>
          <DetectionSkeleton />
        </div>
      );
    } else if (run?.status === "error") {
      detectionBody = <RunErrorAlert run={run} />;
    } else if (runDone && lstmSeries) {
      detectionBody = (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="space-y-4"
        >
          <MetricsCards
            metrics={run?.metrics ?? null}
            threshold={run?.threshold ?? lstmSeries.threshold}
            variant="lstm"
            windowLength={runConfig.windowLength ?? null}
            epochsRun={lstmSeries.epochsRun ?? null}
            valLoss={lstmSeries.valLoss ?? null}
            baseline={channelItem?.baseline ?? null}
          />
          <div>
            <p className="mb-2 flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <LineChart className="h-4 w-4 text-muted-foreground" aria-hidden />
              Detection overlay — test telemetry vs LSTM prediction
            </p>
            <DetectionChart detail={detail} series={lstmSeries} />
            <p className="mt-2 text-xs text-muted-foreground">
              Red regions: expert-labeled anomalies. Gray regions: sequences the
              detector flagged (thresholded, pruned).
            </p>
          </div>
          <div>
            <p className="mb-2 flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Activity className="h-4 w-4 text-muted-foreground" aria-hidden />
              Smoothed error vs dynamic threshold
            </p>
            <ErrorChart detail={detail} series={lstmSeries} />
          </div>
          <AlertReview
            runId={run.id}
            model="lstm"
            testValues={detail.test.values}
            testSteps={channel.testSteps}
          />
        </motion.div>
      );
    } else if (runDone) {
      detectionBody = <DetectionSkeleton />;
    } else if (selectedRunId) {
      detectionBody = (
        <EmptyDetection message="Waiting for run details. If it was just queued it will start automatically — see the run list below." />
      );
    } else {
      detectionBody = (
        <EmptyDetection
          message={
            channelItem && channelItem.lstmRuns.length > 0
              ? "Select an LSTM run from the list to load its detection into the charts."
              : "No LSTM runs on this channel yet. Pick a preset below and run detection, or switch to the baseline view."
          }
        />
      );
    }
  } else {
    // baseline view
    if (channelItem && !channelItem.baseline) {
      detectionBody = (
        <EmptyDetection message="The z-score baseline has not been evaluated on this channel yet." />
      );
    } else if (baselineSeries) {
      detectionBody = (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="space-y-4"
        >
          <MetricsCards
            metrics={channelItem?.baseline ?? null}
            threshold={baselineSeries.threshold}
            variant="baseline"
          />
          <div>
            <p className="mb-2 flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Gauge className="h-4 w-4 text-muted-foreground" aria-hidden />
              Baseline detection overlay — flag |x − μ| &gt; 3σ
            </p>
            <DetectionChart detail={detail} series={baselineSeries} />
          </div>
          <div>
            <p className="mb-2 flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Activity className="h-4 w-4 text-muted-foreground" aria-hidden />
              z-score signal vs fixed threshold
            </p>
            <ErrorChart detail={detail} series={baselineSeries} />
          </div>
          <AlertReview
            runId={channelItem?.baseline?.id ?? ""}
            model="baseline"
            testValues={detail.test.values}
            testSteps={channel.testSteps}
          />
        </motion.div>
      );
    } else if (baselineSeriesQuery.isError) {
      detectionBody = (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <AlertTriangle className="h-5 w-5 text-destructive" aria-hidden />
          <p className="text-sm text-muted-foreground">
            Failed to load baseline series: {baselineSeriesQuery.error?.message}
          </p>
          <Button
            variant="outline"
            onClick={() => baselineSeriesQuery.refetch()}
          >
            Retry
          </Button>
        </div>
      );
    } else {
      detectionBody = <DetectionSkeleton />;
    }
  }

  /* ---------------- main render ---------------- */

  return (
    <div className="space-y-4">
      {/* Channel header — in the console it sticks under the pane edge so the
          channel identity (id, spacecraft, anomaly badges) stays visible while
          the operator scrolls long telemetry and detection charts. The
          narrative page keeps it in flow (the site header already sticks). */}
      <Card
        className={cn(
          stickyHeader &&
            "sticky top-0 z-20 bg-card/85 shadow-sm backdrop-blur-md",
        )}
      >
        <CardContent className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-4">
          <span className="flex items-center gap-2">
            <Satellite className="h-4 w-4 text-muted-foreground" aria-hidden />
            <span className="font-mono text-lg font-semibold tracking-tight">
              {channel.id}
            </span>
          </span>
          <Badge
            variant="outline"
            className="border-border bg-muted/40 text-muted-foreground"
          >
            {channel.spacecraft}
          </Badge>
          <span className="flex flex-wrap items-center gap-2">
            <Chip label="train" value={`${channel.trainSteps.toLocaleString()} steps`} />
            <Chip label="test" value={`${channel.testSteps.toLocaleString()} steps`} />
            <Chip label="features" value={String(channel.numFeatures)} />
            {channel.pointCount > 0 && (
              <Badge
                variant="outline"
                className="border-destructive/40 bg-destructive/10 text-destructive"
              >
                {channel.pointCount} point anomal{channel.pointCount === 1 ? "y" : "ies"}
              </Badge>
            )}
            {channel.contextualCount > 0 && (
              <Badge
                variant="outline"
                className="border-border bg-muted/40 text-muted-foreground"
              >
                {channel.contextualCount} contextual
              </Badge>
            )}
            {anomalies.length === 0 && (
              <span className="text-xs text-muted-foreground">no labeled anomalies</span>
            )}
          </span>
        </CardContent>
      </Card>

      {/* Telemetry */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Activity className="h-4 w-4 text-muted-foreground" aria-hidden />
            Raw telemetry
          </CardTitle>
        </CardHeader>
        <CardContent>
          <TelemetryChart detail={detail} />
          <p className="mt-2 text-xs text-muted-foreground">
            Train window (dim) used to fit scaling and the LSTM; test window (bright)
            holds the evaluation data. Red regions mark expert-labeled anomalies.
          </p>
        </CardContent>
      </Card>

      {/* Run panel */}
      {channelItem ? (
        <RunPanel channelItem={channelItem} selectedRun={run} />
      ) : (
        <Skeleton className="h-64 w-full" aria-hidden />
      )}

      {/* Detection results */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex flex-wrap items-center gap-3 text-base">
            <BrainCircuit className="h-4 w-4 text-muted-foreground" aria-hidden />
            Detection results
            <Tabs
              value={detectionView}
              onValueChange={(v) => setDetectionView(v as DetectionView)}
            >
              <TabsList aria-label="Detection view">
                <TabsTrigger value="lstm" className="min-h-10 px-3">
                  LSTM
                </TabsTrigger>
                <TabsTrigger
                  value="baseline"
                  className="min-h-10 px-3"
                  disabled={!channelItem?.baseline}
                >
                  Baseline
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </CardTitle>
        </CardHeader>
        <CardContent>{detectionBody}</CardContent>
      </Card>
    </div>
  );
}
