import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { logAndMessage } from '@/lib/api-error'
import { getPipelineMode } from '@/lib/snapshot/mode'
import { snapshotRunDetail } from '@/lib/snapshot/bundle'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params

    if ((await getPipelineMode()) === 'snapshot') {
      const run = snapshotRunDetail(id)
      if (!run) {
        return NextResponse.json({ error: 'Run not found' }, { status: 404 })
      }
      return NextResponse.json(run)
    }

    const run = await db.run.findUnique({
      where: { id },
      include: { channel: { select: { id: true, spacecraft: true } } },
    })
    if (!run) {
      return NextResponse.json({ error: 'Run not found' }, { status: 404 })
    }

    let metrics: unknown = null
    if (run.metrics) {
      try {
        metrics = JSON.parse(run.metrics)
      } catch {
        metrics = null
      }
    }
    let sequences: unknown = null
    if (run.sequences) {
      try {
        sequences = JSON.parse(run.sequences)
      } catch {
        sequences = null
      }
    }
    let config: unknown = {}
    if (run.config) {
      try {
        config = JSON.parse(run.config)
      } catch {
        config = {}
      }
    }

    return NextResponse.json({
      id: run.id,
      channelId: run.channelId,
      spacecraft: run.channel.spacecraft,
      model: run.model,
      preset: run.preset,
      status: run.status,
      stage: run.stage,
      progress: run.progress,
      config,
      threshold: run.threshold,
      metrics,
      sequences,
      error: run.error,
      createdAt: run.createdAt,
    })
  } catch (e) {
    return NextResponse.json(
      { error: logAndMessage('run.detail', e, 'Could not load the run') },
      { status: 500 },
    )
  }
}
