/**
 * Typed access to the committed snapshot bundle (src/data/bundle + public/data).
 *
 * channels.json and runs.json are statically imported so serverless functions
 * carry them inside the lambda bundle; the heavy payloads (channel detail
 * series, run series) live in public/data and are served as static assets —
 * the API redirects to them, the client fetches them directly.
 *
 * Regenerate with `bun run build:bundle` (web/scripts/build-bundle.ts).
 */

import channelsJson from '@/data/bundle/channels.json'
import runsJson from '@/data/bundle/runs.json'
import type {
  AlertFeedPayload,
  ChannelListItem,
  FeedAlert,
  RunAlertsPayload,
  RunDetail,
  Spacecraft,
} from '@/lib/types'
import type { AlertExplanation, RunMetrics } from '@/lib/types'
import { toFeedAlert } from '@/lib/anomaly/explain'

export interface BundleChannel {
  id: string
  spacecraft: Spacecraft
  numFeatures: number
  trainSteps: number
  testSteps: number
  pointCount: number
  contextualCount: number
  anomalies: Array<{ start: number; end: number; class: 'point' | 'contextual' }>
}

export interface BundleRun {
  id: string
  channelId: string
  spacecraft: Spacecraft
  model: 'baseline' | 'lstm'
  preset: string
  status: 'done'
  stage: string
  progress: number
  config: Record<string, unknown>
  threshold: number | null
  metrics: RunMetrics
  sequences: {
    predicted: Array<[number, number]>
    true: Array<[number, number, 'point' | 'contextual']>
  }
  alerts: AlertExplanation[]
  windowLength: number | null
  createdAt: string
}

interface ChannelsPayload {
  generatedAt: string
  source: string
  channels: BundleChannel[]
}

interface RunsPayload {
  generatedAt: string
  note: string
  runs: BundleRun[]
}

const channels = (channelsJson as unknown as ChannelsPayload).channels
const runs = (runsJson as unknown as RunsPayload).runs

const index = (() => {
  const runsById = new Map(runs.map((r) => [r.id, r]))
  const byChannel = new Map<
    string,
    { channel: BundleChannel; baseline: BundleRun | null; lstm: BundleRun[] }
  >()
  for (const ch of channels) byChannel.set(ch.id, { channel: ch, baseline: null, lstm: [] })
  for (const run of runs) {
    const entry = byChannel.get(run.channelId)
    if (!entry) continue
    if (run.model === 'baseline') entry.baseline = run
    else entry.lstm.push(run)
  }
  return { runsById, byChannel }
})()

export function snapshotChannels(): BundleChannel[] {
  return channels
}

export function snapshotRuns(): BundleRun[] {
  return runs
}

export function snapshotChannelListItems(): ChannelListItem[] {
  const items: ChannelListItem[] = []
  for (const ch of channels) {
    const entry = index.byChannel.get(ch.id)
    const baseline = entry?.baseline ?? null
    items.push({
      id: ch.id,
      spacecraft: ch.spacecraft,
      numFeatures: ch.numFeatures,
      trainSteps: ch.trainSteps,
      testSteps: ch.testSteps,
      anomalies: ch.anomalies,
      pointCount: ch.pointCount,
      contextualCount: ch.contextualCount,
      baseline: baseline
        ? {
            id: baseline.id,
            status: baseline.status,
            precision: baseline.metrics.precision,
            recall: baseline.metrics.recall,
            tp: baseline.metrics.tp,
            fp: baseline.metrics.fp,
            fn: baseline.metrics.fn,
          }
        : null,
      lstmRuns: (entry?.lstm ?? []).map((r) => ({
        id: r.id,
        preset: r.preset,
        status: r.status,
        progress: r.progress,
        stage: r.stage,
        precision: r.metrics.precision,
        recall: r.metrics.recall,
        tp: r.metrics.tp,
        fp: r.metrics.fp,
        fn: r.metrics.fn,
        threshold: r.threshold,
      })),
    })
  }
  return items
}

export function snapshotRunDetail(id: string): RunDetail | null {
  const run = index.runsById.get(id)
  if (!run) return null
  return {
    id: run.id,
    channelId: run.channelId,
    spacecraft: run.spacecraft,
    model: run.model,
    preset: run.preset,
    status: run.status,
    stage: run.stage,
    progress: run.progress,
    config: run.config,
    threshold: run.threshold,
    metrics: run.metrics,
    sequences: run.sequences,
    error: null,
    createdAt: run.createdAt,
  }
}

export function snapshotRunExists(id: string): boolean {
  return index.runsById.has(id)
}

export function snapshotRunAlerts(id: string): RunAlertsPayload | null {
  const run = index.runsById.get(id)
  if (!run) return null
  return {
    runId: run.id,
    channelId: run.channelId,
    spacecraft: run.spacecraft,
    model: run.model,
    preset: run.preset,
    threshold: run.threshold !== null ? Math.round(run.threshold * 1e4) / 1e4 : null,
    windowLength: run.windowLength,
    alerts: run.alerts,
    generatedAt: run.createdAt,
  }
}

export function snapshotAlertFeed(maxAlerts = 400): AlertFeedPayload {
  const summary: AlertFeedPayload['summary'] = {
    total: 0,
    confirmed: 0,
    falseAlarms: 0,
    missed: 0,
    runsIncluded: 0,
    bySpacecraft: {
      SMAP: { total: 0, confirmed: 0, falseAlarms: 0, missed: 0 },
      MSL: { total: 0, confirmed: 0, falseAlarms: 0, missed: 0 },
    },
  }
  const feed: FeedAlert[] = []
  // newest-generation runs first; within a payload the order is chronological
  for (const run of runs) {
    summary.runsIncluded += 1
    for (const a of run.alerts) {
      summary.total += 1
      if (a.verdict === 'confirmed') summary.confirmed += 1
      else if (a.verdict === 'false-alarm') summary.falseAlarms += 1
      else summary.missed += 1
      const bySc = summary.bySpacecraft[run.spacecraft]
      bySc.total += 1
      if (a.verdict === 'confirmed') bySc.confirmed += 1
      else if (a.verdict === 'false-alarm') bySc.falseAlarms += 1
      else bySc.missed += 1
      feed.push(
        toFeedAlert(a, {
          runId: run.id,
          channelId: run.channelId,
          spacecraft: run.spacecraft,
          model: run.model,
          preset: run.preset,
        }),
      )
    }
  }
  feed.sort((a, b) => b.severityScore - a.severityScore || a.start - b.start)
  return { alerts: feed.slice(0, maxAlerts), summary }
}
