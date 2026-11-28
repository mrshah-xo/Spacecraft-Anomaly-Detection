import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { ensureSeeded } from '@/lib/seed'
import { ensureWorker } from '@/lib/jobs'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const PRESETS = ['turbo', 'fast', 'paper'] as const

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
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
      { error: e instanceof Error ? e.message : 'run creation failed' },
      { status: 500 },
    )
  }
}
