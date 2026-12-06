import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { ensureSeeded } from '@/lib/seed'
import { loadChannelValues } from '@/lib/telemetry/data-source'
import { meanStd } from '@/lib/anomaly/math'
import { logAndMessage } from '@/lib/api-error'
import { getPipelineMode } from '@/lib/snapshot/mode'
import { snapshotChannelListItems } from '@/lib/snapshot/bundle'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params

    if ((await getPipelineMode()) === 'snapshot') {
      // channel detail payloads are static assets baked from the real dataset
      const item = snapshotChannelListItems().find((c) => c.id === id)
      if (!item) {
        return NextResponse.json({ error: 'Channel not found' }, { status: 404 })
      }
      return NextResponse.redirect(new URL(`/data/channels/${encodeURIComponent(id)}.json`, req.url), 307)
    }

    await ensureSeeded()

    const channel = await db.channel.findUnique({
      where: { id },
      include: { anomalies: { orderBy: { start: 'asc' } } },
    })
    if (!channel) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 })
    }

    const { train, test, commandActivity } = await loadChannelValues(id)
    const trainStats = meanStd(train)
    const testStats = meanStd(test)

    // command activity, thinned to <=1500 points for transport
    const stride = Math.max(1, Math.floor(commandActivity.length / 1500))
    const cmdThinned: number[] = []
    for (let i = 0; i < commandActivity.length; i += stride) {
      cmdThinned.push(Math.round(commandActivity[i] * 1e4) / 1e4)
    }

    return NextResponse.json({
      channel: {
        id: channel.id,
        spacecraft: channel.spacecraft,
        numFeatures: channel.numFeatures,
        trainSteps: channel.trainSteps,
        testSteps: channel.testSteps,
        pointCount: channel.pointCount,
        contextualCount: channel.contextualCount,
      },
      anomalies: channel.anomalies.map((a) => ({
        start: a.start,
        end: a.end,
        class: a.kind === 'point' ? ('point' as const) : ('contextual' as const),
      })),
      train: { values: Array.from(train, (v) => Math.round(v * 1e4) / 1e4) },
      test: { values: Array.from(test, (v) => Math.round(v * 1e4) / 1e4) },
      commandActivity: { values: cmdThinned, stride },
      trainStats,
      testStats,
    })
  } catch (e) {
    return NextResponse.json(
      { error: logAndMessage('channel.detail', e, 'Could not load the channel') },
      { status: 500 },
    )
  }
}
