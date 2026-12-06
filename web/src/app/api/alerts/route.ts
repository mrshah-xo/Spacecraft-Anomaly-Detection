import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { ensureSeeded } from '@/lib/seed'
import { getRunAlerts, AlertServiceError } from '@/lib/alerts-service'
import { toFeedAlert } from '@/lib/anomaly/explain'
import { logAndMessage } from '@/lib/api-error'
import { getPipelineMode } from '@/lib/snapshot/mode'
import { snapshotAlertFeed } from '@/lib/snapshot/bundle'
import type { AlertFeedPayload, FeedAlert, Spacecraft } from '@/lib/types'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const MAX_FEED_ALERTS = 400

/**
 * GET /api/alerts — cross-channel alert feed.
 * Aggregates explainable alerts from every completed run (LSTM + baseline),
 * most severe first. Per-run alert lists are cached on disk, so steady-state
 * cost is a directory scan plus JSON reads.
 */
export async function GET() {
  try {
    if ((await getPipelineMode()) === 'snapshot') {
      // alerts are precomputed in the bundle (same explainRun math as live mode)
      return NextResponse.json(snapshotAlertFeed(MAX_FEED_ALERTS))
    }

    await ensureSeeded()

    const runs = await db.run.findMany({
      where: { status: 'done' },
      select: {
        id: true,
        channelId: true,
        model: true,
        preset: true,
        createdAt: true,
        channel: { select: { spacecraft: true } },
      },
      orderBy: { createdAt: 'desc' },
    })

    const feed: FeedAlert[] = []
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

    for (const run of runs) {
      let payload
      try {
        payload = await getRunAlerts(run.id)
      } catch (e) {
        // series may be missing for legacy runs — skip rather than fail the feed
        if (e instanceof AlertServiceError && (e.status === 404 || e.status === 409)) continue
        throw e
      }
      summary.runsIncluded += 1
      const sc: Spacecraft = run.channel.spacecraft === 'MSL' ? 'MSL' : 'SMAP'
      for (const a of payload.alerts) {
        summary.total += 1
        if (a.verdict === 'confirmed') summary.confirmed += 1
        else if (a.verdict === 'false-alarm') summary.falseAlarms += 1
        else summary.missed += 1
        const bySc = summary.bySpacecraft[sc]
        bySc.total += 1
        if (a.verdict === 'confirmed') bySc.confirmed += 1
        else if (a.verdict === 'false-alarm') bySc.falseAlarms += 1
        else bySc.missed += 1

        feed.push(
          toFeedAlert(a, {
            runId: run.id,
            channelId: run.channelId,
            spacecraft: sc,
            model: run.model === 'lstm' ? 'lstm' : 'baseline',
            preset: run.preset,
          }),
        )
      }
    }

    feed.sort(
      (a, b) => b.severityScore - a.severityScore || a.start - b.start,
    )
    const alerts = feed.slice(0, MAX_FEED_ALERTS)

    return NextResponse.json({ alerts, summary })
  } catch (e) {
    return NextResponse.json(
      { error: logAndMessage('alerts', e, 'Could not load the alert feed') },
      { status: 500 },
    )
  }
}
