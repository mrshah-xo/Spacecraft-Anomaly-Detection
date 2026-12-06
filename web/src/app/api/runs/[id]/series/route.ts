import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { loadChannelValues, readRunSeries } from '@/lib/telemetry/data-source'
import { meanStd } from '@/lib/anomaly/math'
import { logAndMessage } from '@/lib/api-error'
import { getPipelineMode } from '@/lib/snapshot/mode'
import { snapshotRunExists } from '@/lib/snapshot/bundle'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

interface RunSeries {
  offset: number
  predictions: number[]
  errors: number[]
  smoothed: number[]
  threshold: number
  flagged: Array<[number, number]>
  unpruned?: Array<[number, number]>
  trainLoss?: number
  valLoss?: number
  epochsRun?: number
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params

    if ((await getPipelineMode()) === 'snapshot') {
      // series payloads are static assets baked from the real run artifacts
      if (!snapshotRunExists(id)) {
        return NextResponse.json({ error: 'Run not found' }, { status: 404 })
      }
      return NextResponse.redirect(new URL(`/data/runs/${encodeURIComponent(id)}.json`, req.url), 307)
    }

    const run = await db.run.findUnique({
      where: { id },
      include: { channel: { select: { id: true } } },
    })
    if (!run) {
      return NextResponse.json({ error: 'Run not found' }, { status: 404 })
    }

    if (run.model === 'lstm') {
      const series = await readRunSeries<RunSeries>(id)
      if (!series) {
        return NextResponse.json({ error: 'Series not ready' }, { status: 404 })
      }
      return NextResponse.json({ model: 'lstm', ...series })
    }

    // baseline: z-score series computed on the fly (deterministic, cheap)
    const { train, test } = await loadChannelValues(run.channelId)
    const stats = meanStd(train)
    const inv = stats.std > 0 ? 1 / stats.std : 0
    const z: number[] = new Array(test.length)
    for (let i = 0; i < test.length; i++) {
      z[i] = Math.round(Math.abs(test[i] - stats.mean) * inv * 1e4) / 1e4
    }
    let flagged: Array<[number, number]> = []
    if (run.sequences) {
      try {
        const parsed = JSON.parse(run.sequences) as { predicted?: Array<[number, number]> }
        flagged = parsed.predicted ?? []
      } catch {
        flagged = []
      }
    }
    return NextResponse.json({
      model: 'baseline',
      offset: 0,
      z,
      threshold: 3,
      flagged,
    })
  } catch (e) {
    return NextResponse.json(
      { error: logAndMessage('run.series', e, 'Could not load the run series') },
      { status: 500 },
    )
  }
}
