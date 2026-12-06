import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { ensureSeeded } from '@/lib/seed'
import { ensureWorker } from '@/lib/jobs'
import { logAndMessage } from '@/lib/api-error'
import { getPipelineMode } from '@/lib/snapshot/mode'
import { snapshotChannelListItems } from '@/lib/snapshot/bundle'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export interface ChannelListItem {
  id: string
  spacecraft: string
  numFeatures: number
  trainSteps: number
  testSteps: number
  anomalies: Array<{ start: number; end: number; class: 'point' | 'contextual' }>
  pointCount: number
  contextualCount: number
  baseline: {
    id: string
    status: string
    precision: number
    recall: number
    tp: number
    fp: number
    fn: number
  } | null
  lstmRuns: Array<{
    id: string
    preset: string
    status: string
    progress: number
    stage: string
    precision: number | null
    recall: number | null
    tp: number | null
    fp: number | null
    fn: number | null
    threshold: number | null
  }>
}

interface ParsedMetrics {
  tp: number
  fp: number
  fn: number
  precision: number
  recall: number
}

function parseMetrics(raw: string | null | undefined): ParsedMetrics | null {
  if (!raw) return null
  try {
    const m = JSON.parse(raw) as ParsedMetrics
    return { tp: m.tp, fp: m.fp, fn: m.fn, precision: m.precision, recall: m.recall }
  } catch {
    return null
  }
}

export async function GET() {
  try {
    const mode = await getPipelineMode()

    if (mode === 'snapshot') {
      // serverless deployment: serve the committed snapshot of the real dataset
      return NextResponse.json({
        deployment: 'snapshot',
        channels: snapshotChannelListItems(),
      })
    }

    await ensureSeeded()
    ensureWorker()

    const channels = await db.channel.findMany({
      include: {
        anomalies: { orderBy: { start: 'asc' } },
        runs: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { sortIndex: 'asc' },
    })

    const items: ChannelListItem[] = channels.map((ch) => {
      const baselineRun = ch.runs.find((r) => r.model === 'baseline' && r.status === 'done') ?? null
      const bm = baselineRun ? parseMetrics(baselineRun.metrics) : null
      return {
        id: ch.id,
        spacecraft: ch.spacecraft,
        numFeatures: ch.numFeatures,
        trainSteps: ch.trainSteps,
        testSteps: ch.testSteps,
        anomalies: ch.anomalies.map((a) => ({
          start: a.start,
          end: a.end,
          class: a.kind === 'point' ? ('point' as const) : ('contextual' as const),
        })),
        pointCount: ch.pointCount,
        contextualCount: ch.contextualCount,
        baseline: baselineRun && bm
          ? {
              id: baselineRun.id,
              status: baselineRun.status,
              precision: bm.precision,
              recall: bm.recall,
              tp: bm.tp,
              fp: bm.fp,
              fn: bm.fn,
            }
          : null,
        lstmRuns: ch.runs
          .filter((r) => r.model === 'lstm')
          .map((r) => {
            const m = parseMetrics(r.metrics)
            return {
              id: r.id,
              preset: r.preset,
              status: r.status,
              progress: r.progress,
              stage: r.stage,
              precision: m ? m.precision : null,
              recall: m ? m.recall : null,
              tp: m ? m.tp : null,
              fp: m ? m.fp : null,
              fn: m ? m.fn : null,
              threshold: r.threshold,
            }
          }),
      }
    })

    return NextResponse.json({
      deployment: 'pipeline',
      channels: items,
    })
  } catch (e) {
    return NextResponse.json(
      { error: logAndMessage('channels', e, 'Could not load channels') },
      { status: 500 },
    )
  }
}
