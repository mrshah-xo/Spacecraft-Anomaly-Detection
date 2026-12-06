import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { ensureSeeded } from '@/lib/seed'
import { ensureWorker } from '@/lib/jobs'
import { logAndMessage } from '@/lib/api-error'
import { getPipelineMode } from '@/lib/snapshot/mode'
import { snapshotChannelListItems } from '@/lib/snapshot/bundle'
import { SNAPSHOT_QUEUE_MESSAGE } from '@/lib/snapshot/responses'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const PRESETS = ['turbo', 'fast', 'paper'] as const
// the worker trains one run at a time; the cap stops a visitor from
// scheduling the whole 81-channel grid and hogging the CPU for hours
const MAX_QUEUED_RUNS = 20

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params

    if ((await getPipelineMode()) === 'snapshot') {
      const known = snapshotChannelListItems().some((c) => c.id === id)
      if (!known) {
        return NextResponse.json({ error: 'Channel not found' }, { status: 404 })
      }
      return NextResponse.json(
        { error: SNAPSHOT_QUEUE_MESSAGE },
        { status: 503 },
      )
    }

    await ensureSeeded()
    ensureWorker()

    const channel = await db.channel.findUnique({ where: { id } })
    if (!channel) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 })
    }

    const body = (await req.json().catch(() => ({}))) as {
      model?: string
      preset?: string
    }
    const model = body.model === 'baseline' ? 'baseline' : 'lstm'
    const preset =
      model === 'baseline'
        ? 'default'
        : PRESETS.includes((body.preset ?? 'turbo') as (typeof PRESETS)[number])
          ? (body.preset ?? 'turbo')
          : 'turbo'

    // reuse an identical active run instead of duplicating work
    const active = await db.run.findFirst({
      where: { channelId: id, model, preset, status: { in: ['queued', 'running'] } },
    })
    if (active) {
      return NextResponse.json({ runId: active.id, reused: true })
    }

    const queued = await db.run.count({ where: { status: 'queued' } })
    if (queued >= MAX_QUEUED_RUNS) {
      return NextResponse.json(
        { error: 'Run queue is full — wait for current runs to finish' },
        { status: 429 },
      )
    }

    const run = await db.run.create({
      data: {
        channelId: id,
        model,
        preset,
        priority: 1,
        status: 'queued',
        stage: 'Queued',
        config: '{}',
      },
    })
    ensureWorker()
    return NextResponse.json({ runId: run.id, reused: false })
  } catch (e) {
    return NextResponse.json(
      { error: logAndMessage('run.create', e, 'Could not queue the run') },
      { status: 500 },
    )
  }
}
