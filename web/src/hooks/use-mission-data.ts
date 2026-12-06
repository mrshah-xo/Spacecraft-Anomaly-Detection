"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import type {
  AlertFeedPayload,
  ChannelDetail,
  ChannelListItem,
  ChannelsPayload,
  DeploymentMode,
  LstmPreset,
  MissionStatus,
  NarrateResponse,
  ResultsPayload,
  RunAlertsPayload,
  RunDetail,
  RunSeries,
  StartRunResponse,
} from "@/lib/types";

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body?.error) message = body.error;
    } catch {
      // ignore body parse errors
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export function isRunActive(status: string): boolean {
  return status === "queued" || status === "running";
}

export function countActiveLstmRuns(
  channels: ChannelListItem[] | undefined | null,
): number {
  if (!channels) return 0;
  return channels.reduce(
    (acc, ch) => acc + ch.lstmRuns.filter((r) => isRunActive(r.status)).length,
    0,
  );
}

/** Reference numbers from the NASA JPL Telemanom paper (Hundman et al. 2018). */
const REFERENCE: MissionStatus["reference"] = {
  paperPrecision: 0.875,
  paperRecall: 0.8,
  gaussianPrecision: 0.917,
  gaussianRecall: 0.629,
  smapRecall: 0.855,
  mslRecall: 0.694,
};

/**
 * Derive the MissionStatus contract from the /api/channels payload.
 */
export function deriveStatus(channels: ChannelListItem[]): MissionStatus {
  const spacecraft = { SMAP: 0, MSL: 0 };
  let labeledAnomalies = 0;
  let point = 0;
  let contextual = 0;
  let baselineDone = 0;
  let lstmDone = 0;
  let lstmQueued = 0;
  let lstmRunning = 0;
  let lstmError = 0;
  let lstmTotal = 0;

  for (const ch of channels) {
    if (ch.spacecraft === "MSL") spacecraft.MSL += 1;
    else spacecraft.SMAP += 1;
    labeledAnomalies += ch.anomalies.length;
    point += ch.pointCount;
    contextual += ch.contextualCount;
    if (ch.baseline?.status === "done") baselineDone += 1;
    for (const run of ch.lstmRuns) {
      lstmTotal += 1;
      if (run.status === "done") lstmDone += 1;
      else if (run.status === "queued") lstmQueued += 1;
      else if (run.status === "running") lstmRunning += 1;
      else if (run.status === "error") lstmError += 1;
    }
  }

  return {
    dataSource: "real",
    dataset: {
      channels: channels.length,
      spacecraft,
      labeledAnomalies,
      point,
      contextual,
    },
    reference: REFERENCE,
    jobs: { baselineDone, lstmDone, lstmQueued, lstmRunning, lstmError, lstmTotal },
    pipelineReady: channels.length > 0 && baselineDone === channels.length,
  };
}

/* ------------------------------------------------------------------ */
/* query keys                                                          */
/* ------------------------------------------------------------------ */

export const missionKeys = {
  channels: ["channels"] as const,
  channel: (id: string) => ["channel", id] as const,
  run: (id: string) => ["run", id] as const,
  runSeries: (id: string) => ["run-series", id] as const,
  runAlerts: (id: string) => ["run-alerts", id] as const,
  alertFeed: ["alert-feed"] as const,
  results: ["results"] as const,
};

/* ------------------------------------------------------------------ */
/* hooks                                                               */
/* ------------------------------------------------------------------ */

const fetchChannels = () =>
  fetchJson<ChannelsPayload>("/api/channels");

/**
 * Channel list. Polls every 6s while any LSTM run is queued/running, and
 * every 8s otherwise so the pipeline status pill stays fresh while the
 * background worker finishes queued runs.
 */
export function useChannels(): UseQueryResult<ChannelListItem[], Error> {
  return useQuery<ChannelsPayload, Error, ChannelListItem[]>({
    queryKey: missionKeys.channels,
    queryFn: fetchChannels,
    select: (d) => d.channels,
    refetchInterval: (query) =>
      countActiveLstmRuns(
        (query.state.data as ChannelsPayload | undefined)?.channels,
      ) > 0
        ? 6000
        : 8000,
  });
}

/**
 * Which deployment is serving the page. Shares the /api/channels cache.
 */
export function useDeployment(): UseQueryResult<DeploymentMode, Error> {
  return useQuery<ChannelsPayload, Error, DeploymentMode>({
    queryKey: missionKeys.channels,
    queryFn: fetchChannels,
    select: (d) => d.deployment ?? "pipeline",
  });
}

/**
 * Mission status (see MissionStatus contract). Shares the /api/channels cache
 * with useChannels; `select` derives the status client-side.
 */
export function useStatus(): UseQueryResult<MissionStatus, Error> {
  return useQuery<ChannelsPayload, Error, MissionStatus>({
    queryKey: missionKeys.channels,
    queryFn: fetchChannels,
    select: (d) => deriveStatus(d.channels),
    refetchInterval: (query) =>
      countActiveLstmRuns(
        (query.state.data as ChannelsPayload | undefined)?.channels,
      ) > 0
        ? 6000
        : 8000,
  });
}

/**
 * Full channel detail (~200-400KB). Immutable once loaded.
 *
 * Served as a static asset (public/data/channels/{id}.json) baked from the
 * real dataset — identical payload shape in both deployment modes, CDN-cached
 * on serverless, and consistent between local dev and production.
 */
export function useChannel(id: string | null): UseQueryResult<ChannelDetail, Error> {
  return useQuery<ChannelDetail, Error>({
    queryKey: missionKeys.channel(id ?? ""),
    queryFn: () =>
      fetchJson<ChannelDetail>(
        `/data/channels/${encodeURIComponent(id ?? "")}.json`,
      ),
    enabled: !!id,
    staleTime: Infinity,
    gcTime: 10 * 60 * 1000,
  });
}

/** Run detail; polls every 1.5s while queued/running. */
export function useRun(runId: string | null): UseQueryResult<RunDetail, Error> {
  return useQuery<RunDetail, Error>({
    queryKey: missionKeys.run(runId ?? ""),
    queryFn: () => fetchJson<RunDetail>(`/api/runs/${encodeURIComponent(runId ?? "")}`),
    enabled: !!runId,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status && isRunActive(status) ? 1500 : false;
    },
  });
}

/** Full-resolution detection series; only fetched once the run is done. */
export function useRunSeries(
  runId: string | null,
  enabled: boolean,
): UseQueryResult<RunSeries, Error> {
  return useQuery<RunSeries, Error>({
    queryKey: missionKeys.runSeries(runId ?? ""),
    queryFn: () => fetchJson<RunSeries>(`/api/runs/${encodeURIComponent(runId ?? "")}/series`),
    enabled: !!runId && enabled,
    staleTime: Infinity,
    gcTime: 10 * 60 * 1000,
  });
}

/** Aggregate results; refreshes faster while the worker is producing runs. */
export function useResults(): UseQueryResult<ResultsPayload, Error> {
  const channels = useChannels();
  const busy = countActiveLstmRuns(channels.data) > 0;
  return useQuery<ResultsPayload, Error>({
    queryKey: missionKeys.results,
    queryFn: () => fetchJson<ResultsPayload>("/api/results"),
    refetchInterval: busy ? 8000 : false,
  });
}

/** Kick off an LSTM detection run for a channel. */
export function useStartRun(channelId: string | null) {
  const queryClient = useQueryClient();
  return useMutation<StartRunResponse, Error, LstmPreset>({
    mutationFn: (preset) =>
      fetchJson<StartRunResponse>(`/api/channels/${encodeURIComponent(channelId ?? "")}/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "lstm", preset }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: missionKeys.channels });
      void queryClient.invalidateQueries({ queryKey: missionKeys.results });
    },
  });
}

/**
 * Explainable alerts for one completed run. Alerts are immutable once the
 * run is done (server caches them on disk), so cache aggressively.
 */
export function useRunAlerts(
  runId: string | null,
  enabled: boolean,
): UseQueryResult<RunAlertsPayload, Error> {
  return useQuery<RunAlertsPayload, Error>({
    queryKey: missionKeys.runAlerts(runId ?? ""),
    queryFn: () =>
      fetchJson<RunAlertsPayload>(`/api/runs/${encodeURIComponent(runId ?? "")}/alerts`),
    enabled: !!runId && enabled,
    staleTime: Infinity,
    gcTime: 10 * 60 * 1000,
  });
}

/** Cross-channel alert feed (most severe first). Refreshes while runs are active. */
export function useAlertFeed(): UseQueryResult<AlertFeedPayload, Error> {
  const channels = useChannels();
  const busy = countActiveLstmRuns(channels.data) > 0;
  return useQuery<AlertFeedPayload, Error>({
    queryKey: missionKeys.alertFeed,
    queryFn: () => fetchJson<AlertFeedPayload>("/api/alerts"),
    refetchInterval: busy ? 15000 : false,
    staleTime: busy ? 0 : 60 * 1000,
  });
}

/** Generate (or fetch cached) LLM narrative for one alert or the whole run log. */
export function useNarrate(runId: string | null) {
  const queryClient = useQueryClient();
  return useMutation<NarrateResponse, Error, { index?: number; mode?: "alert" | "log" }>({
    mutationFn: (body) =>
      fetchJson<NarrateResponse>(`/api/runs/${encodeURIComponent(runId ?? "")}/narrate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      // new narratives may change the feed summaries
      void queryClient.invalidateQueries({ queryKey: missionKeys.alertFeed });
    },
  });
}
