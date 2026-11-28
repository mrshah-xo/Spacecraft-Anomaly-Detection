import { db } from '@/lib/db'
import { writeRunSeries } from './telemetry/data-source'
import {
  runBaselineForChannel,
  TrueSequence,
} from './anomaly/pipeline'
import { runLstmInWorker } from './anomaly/worker-entry'

const g = globalThis as unknown as { __anomalyWorker?: boolean }

/** Start the in-process background worker (idempotent across dev hot reloads). */
export function ensureWorker(): void {
  if (g.__anomalyWorker) return
  g.__anomalyWorker = true

  // recover runs stuck in "running" from a previous process
  void db.run
    .updateMany({ where: { status: 'running' }, data: { status: 'queued', stage: 'Requeued' } })
    .catch(() => undefined)

  let busy = false
  const tick = async () => {
    if (busy) return
    busy = true
    try {
      await processNextRun()
    } catch {
      // swallow — next tick retries
    } finally {
      busy = false
    }
  }
  const timer = setInterval(() => void tick(), 1200)
  if (typeof timer.unref === 'function') timer.unref()
  void tick()
}

async function processNextRun(): Promise<void> {
  const candidate = await db.run.findFirst({
    where: { status: 'queued' },
    orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
  })
  if (!candidate) return
  const claimed = await db.run.updateMany({
    where: { id: candidate.id, status: 'queued' },
    data: { status: 'running', stage: 'Starting', progress: 0.01 },
  })
  if (claimed.count !== 1) return
  try {
    await executeRun(candidate.id)
  } catch (e) {
    await db.run
      .update({
        where: { id: candidate.id },
        data: {
          status: 'error',
          error: e instanceof Error ? e.message.slice(0, 500) : String(e).slice(0, 500),
          stage: 'Failed',
        },
      })
      .catch(() => undefined)
  }
}

async function executeRun(runId: string): Promise<void> {
  const run = await db.run.findUnique({ where: { id: runId }, include: { channel: true } })
  if (!run) return
  const anomalies = await db.anomaly.findMany({ where: { channelId: run.channelId } })
  const trueSeqs: TrueSequence[] = anomalies.map((a) => ({
    start: a.start,
    end: a.end,
    kind: a.kind === 'point' ? 'point' : 'contextual',
  }))

  let lastUpdate = 0
  const onProgress = (stage: string, progress: number) => {
    const now = Date.now()
    if (now - lastUpdate < 700 && progress < 1) return
    lastUpdate = now
    void db.run
      .update({ where: { id: runId }, data: { stage, progress } })
      .catch(() => undefined)
  }

  if (run.model === 'baseline') {
    const out = await runBaselineForChannel(run.channelId, trueSeqs)
    await db.run.update({
      where: { id: runId },
      data: {
        status: 'done',
        stage: 'Complete',
        progress: 1,
        threshold: out.threshold,
        metrics: JSON.stringify(out.metrics),
        sequences: JSON.stringify({
          predicted: out.sequences,
          true: trueSeqs.map((t) => [t.start, t.end, t.kind]),
        }),
      },
    })
    return
  }

  const preset = (run.preset as 'turbo' | 'fast' | 'paper') in PRESET_KEYS ? (run.preset as 'turbo' | 'fast' | 'paper') : 'turbo'

  // CPU-heavy LSTM training runs inside a worker thread so the Next.js
  // event loop stays responsive; progress streams back via messages.
  const result = await runLstmInWorker(run.channelId, preset, trueSeqs, onProgress)
  const config = result.config

  // persist full-resolution series for charts (raw-scale predictions)
  await writeRunSeries(runId, result.series)

  await db.run.update({
    where: { id: runId },
    data: {
      status: 'done',
      stage: 'Complete',
      progress: 1,
      config: JSON.stringify(config),
      threshold: result.threshold,
      metrics: JSON.stringify(result.metrics),
      sequences: JSON.stringify(result.sequences),
    },
  })
}

const PRESET_KEYS = { turbo: true, fast: true, paper: true } as const
