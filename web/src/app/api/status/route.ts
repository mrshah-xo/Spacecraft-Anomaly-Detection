import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { ensureSeeded } from '@/lib/seed'
import { ensureWorker } from '@/lib/jobs'
import { logAndMessage } from '@/lib/api-error'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET() {
  try {
    await ensureSeeded()
    ensureWorker()

    const [smap, msl, anomalyCount, pointTotal, contextualTotal] = await Promise.all([
      db.channel.count({ where: { spacecraft: 'SMAP' } }),
      db.channel.count({ where: { spacecraft: 'MSL' } }),
      db.anomaly.count(),
      db.anomaly.count({ where: { kind: 'point' } }),
      db.anomaly.count({ where: { kind: 'contextual' } }),
    ])

    const lstmRuns = await db.run.findMany({
      where: { model: 'lstm' },
      select: { status: true },
    })
    const baselineDone = await db.run.count({ where: { model: 'baseline', status: 'done' } })

    const lstmDone = lstmRuns.filter((r) => r.status === 'done').length
    const lstmQueued = lstmRuns.filter((r) => r.status === 'queued').length
    const lstmRunning = lstmRuns.filter((r) => r.status === 'running').length
    const lstmError = lstmRuns.filter((r) => r.status === 'error').length

    return NextResponse.json({
      dataSource: 'real',
      dataset: {
        channels: smap + msl,
        spacecraft: { SMAP: smap, MSL: msl },
        labeledAnomalies: anomalyCount,
        point: pointTotal,
        contextual: contextualTotal,
      },
      reference: {
        paperPrecision: 0.875,
        paperRecall: 0.8,
        gaussianPrecision: 0.917,
        gaussianRecall: 0.629,
        smapRecall: 0.855,
        mslRecall: 0.694,
      },
      jobs: {
        baselineDone,
        lstmDone,
        lstmQueued,
        lstmRunning,
        lstmError,
        lstmTotal: lstmRuns.length,
      },
      pipelineReady: true,
    })
  } catch (e) {
    return NextResponse.json(
      { error: logAndMessage('status', e, 'Could not load status') },
      { status: 500 },
    )
  }
}
