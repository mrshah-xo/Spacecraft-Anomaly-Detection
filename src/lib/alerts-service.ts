/**
 * Server-side alert service: loads a completed run + its channel telemetry,
 * computes (or reads from the sidecar cache) the explainable alert list.
 * Shared by GET /api/runs/[id]/alerts, GET /api/alerts and the narrate route.
 */

import { db } from '@/lib/db'
import type { RunAlertsPayload } from '@/lib/types'
import {
  loadChannelValues,
  readAlertsCache,
  readRunSeries,
  writeAlertsCache,
} from '@/lib/telemetry/data-source'
import { meanStd } from '@/lib/anomaly/math'
import { explainRun } from '@/lib/anomaly/explain'
import type { LabeledInterval } from '@/lib/anomaly/explain'

interface LstmSeriesJson {
  offset: number
  smoothed: number[]
  flagged: Array<[number, number]>
  threshold: number
  windowLength?: number
}

type CachedAlerts = RunAlertsPayload

export class AlertServiceError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

/** Compute alerts for a run that is done; cached on disk per run id. */
export async function getRunAlerts(runId: string): Promise<CachedAlerts> {
  const run = await db.run.findUnique({
    where: { id: runId },
    include: { channel: { select: { id: true, spacecraft: true } } },
  })
  if (!run) throw new AlertServiceError('Run not found', 404)
  if (run.status !== 'done') {
    throw new AlertServiceError('Run is not finished yet', 409)
  }

  const cached = await readAlertsCache<CachedAlerts>(runId)
  if (cached && cached.channelId === run.channelId && cached.model === run.model) {
    return cached
  }

  const anomalies = await db.anomaly.findMany({
    where: { channelId: run.channelId },
    orderBy: { start: 'asc' },
  })
  const labeled: LabeledInterval[] = anomalies.map((a) => ({
    start: a.start,
    end: a.end,
    kind: a.kind === 'point' ? 'point' : 'contextual',
  }))

  const { train, test, commandActivity } = await loadChannelValues(run.channelId)
  const { mean: trainMean, std: trainStd } = meanStd(train)

  let flagged: Array<[number, number]> = []
  let signal: ArrayLike<number> | null = null
  let signalOffset = 0
  let threshold: number | null = run.threshold
  let windowLength: number | null = null

  if (run.model === 'lstm') {
    const series = await readRunSeries<LstmSeriesJson>(runId)
    if (!series) throw new AlertServiceError('Run series not available', 404)
    flagged = series.flagged ?? []
    signal = series.smoothed ?? null
    signalOffset = series.offset ?? 0
    threshold = series.threshold ?? run.threshold
    windowLength = series.windowLength ?? null
    if (windowLength === null) {
      try {
        const cfg = JSON.parse(run.config ?? '{}') as { windowLength?: number }
        windowLength = cfg.windowLength ?? null
      } catch {
        windowLength = null
      }
    }
  } else {
    // baseline: recompute the deterministic z-score series (cheap)
    const inv = trainStd > 0 ? 1 / trainStd : 0
    const z = new Float64Array(test.length)
    for (let i = 0; i < test.length; i++) {
      z[i] = Math.abs(test[i] - trainMean) * inv
    }
    signal = z
    signalOffset = 0
    threshold = 3
    if (run.sequences) {
      try {
        const parsed = JSON.parse(run.sequences) as { predicted?: Array<[number, number]> }
        flagged = parsed.predicted ?? []
      } catch {
        flagged = []
      }
    }
  }

  const alerts = explainRun({
    channelId: run.channelId,
    spacecraft: run.channel.spacecraft === 'MSL' ? 'MSL' : 'SMAP',
    model: run.model === 'lstm' ? 'lstm' : 'baseline',
    preset: run.preset,
    test,
    train,
    commandActivity,
    flagged,
    signal,
    signalOffset,
    threshold,
    windowLength,
    labeled,
  })

  const payload: CachedAlerts = {
    runId,
    channelId: run.channelId,
    spacecraft: run.channel.spacecraft === 'MSL' ? 'MSL' : 'SMAP',
    model: run.model === 'lstm' ? 'lstm' : 'baseline',
    preset: run.preset,
    threshold: threshold !== null ? Math.round(threshold * 1e4) / 1e4 : null,
    windowLength,
    alerts,
    generatedAt: new Date().toISOString(),
  }

  await writeAlertsCache(runId, payload).catch(() => undefined)
  return payload
}
