import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { ensureSeeded } from '@/lib/seed'
import { ensureWorker } from '@/lib/jobs'
import { logAndMessage } from '@/lib/api-error'
import { getPipelineMode } from '@/lib/snapshot/mode'
import { snapshotChannelListItems } from '@/lib/snapshot/bundle'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET() {
  try {
    if ((await getPipelineMode()) === 'snapshot') {
      const items = snapshotChannelListItems()
      const dataset = { SMAP: 0, MSL: 0 }
      let labeledAnomalies = 0
      let point = 0
      let contextual = 0
      let baselineDone = 0
      let lstmDone = 0
      for (const ch of items) {
        if (ch.spacecraft === 'MSL') dataset.MSL += 1
        else dataset.SMAP += 1
        labeledAnomalies += ch.anomalies.length
        point += ch.pointCount
        contextual += ch.contextualCount
        if (ch.baseline?.status === 'done') baselineDone += 1
        for (const r of ch.lstmRuns) if (r.status === 'done') lstmDone += 1
      }
      return NextResponse.json({
        dataSource: 'real',
        deployment: 'snapshot',
        dataset: {
          channels: items.length,
          spacecraft: dataset,
          labeledAnomalies,
          point,
          contextual,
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
          lstmQueued: 0,
          lstmRunning: 0,
          lstmError: 0,
          lstmTotal: lstmDone,
        },
        pipelineReady: baselineDone === items.length && items.length > 0,
      })
    }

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
      deployment: 'pipeline',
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
