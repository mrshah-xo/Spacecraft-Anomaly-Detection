import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { ensureSeeded } from '@/lib/seed'
import { logAndMessage } from '@/lib/api-error'
import { getPipelineMode } from '@/lib/snapshot/mode'
import { snapshotRuns } from '@/lib/snapshot/bundle'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

interface RunMetrics {
  tp: number
  fp: number
  fn: number
  precision: number
  recall: number
  perType: Record<
    'point' | 'contextual',
    { tp: number; fp: number; fn: number; precision: number; recall: number; total: number }
  >
}

export interface Aggregate {
  channelsEvaluated: number
  tp: number
  fp: number
  fn: number
  precision: number
  recall: number
  bySpacecraft: Record<
    'SMAP' | 'MSL',
    { tp: number; fp: number; fn: number; precision: number; recall: number }
  >
  byClass: Record<
    'point' | 'contextual',
    { tp: number; fp: number; fn: number; precision: number; recall: number; total: number }
  >
}

function aggregate(rows: Array<{ m: RunMetrics; spacecraft: string }>): Aggregate {
  const acc: Aggregate = {
    channelsEvaluated: rows.length,
    tp: 0,
    fp: 0,
    fn: 0,
    precision: 0,
    recall: 0,
    bySpacecraft: {
      SMAP: { tp: 0, fp: 0, fn: 0, precision: 0, recall: 0 },
      MSL: { tp: 0, fp: 0, fn: 0, precision: 0, recall: 0 },
    },
    byClass: {
      point: { tp: 0, fp: 0, fn: 0, precision: 0, recall: 0, total: 0 },
      contextual: { tp: 0, fp: 0, fn: 0, precision: 0, recall: 0, total: 0 },
    },
  }
  for (const { m, spacecraft } of rows) {
    acc.tp += m.tp
    acc.fp += m.fp
    acc.fn += m.fn
    const sc = spacecraft === 'MSL' ? 'MSL' : 'SMAP'
    acc.bySpacecraft[sc].tp += m.tp
    acc.bySpacecraft[sc].fp += m.fp
    acc.bySpacecraft[sc].fn += m.fn
    for (const kind of ['point', 'contextual'] as const) {
      const t = m.perType?.[kind]
      if (!t) continue
      acc.byClass[kind].tp += t.tp
      acc.byClass[kind].fp += t.fp
      acc.byClass[kind].fn += t.fn
      acc.byClass[kind].total += t.total
    }
  }
  const pr = (tp: number, fp: number, fn: number) => ({
    precision: tp + fp > 0 ? tp / (tp + fp) : 0,
    recall: tp + fn > 0 ? tp / (tp + fn) : 0,
  })
  Object.assign(acc, pr(acc.tp, acc.fp, acc.fn))
  for (const sc of ['SMAP', 'MSL'] as const) {
    const a = acc.bySpacecraft[sc]
    Object.assign(a, pr(a.tp, a.fp, a.fn))
  }
  for (const kind of ['point', 'contextual'] as const) {
    const a = acc.byClass[kind]
    Object.assign(a, pr(a.tp, a.fp, a.fn))
  }
  return acc
}

export async function GET() {
  try {
    if ((await getPipelineMode()) === 'snapshot') {
      // aggregate the committed snapshot runs (same metrics JSON as live runs)
      const all = snapshotRuns()
      const baseRows = all
        .filter((r) => r.model === 'baseline')
        .map((r) => ({ m: r.metrics, spacecraft: r.spacecraft }))
      const lstmRows = all
        .filter((r) => r.model === 'lstm')
        .map((r) => ({ m: r.metrics, spacecraft: r.spacecraft }))
      const perChannel = all
        .map((r) => ({
          channelId: r.channelId,
          spacecraft: r.spacecraft,
          model: r.model,
          preset: r.preset,
          runId: r.id,
          tp: r.metrics.tp,
          fp: r.metrics.fp,
          fn: r.metrics.fn,
          precision: r.metrics.precision,
          recall: r.metrics.recall,
          threshold: r.threshold,
        }))
        .sort((a, b) => a.channelId.localeCompare(b.channelId))
      return NextResponse.json({
        baseline: baseRows.length ? aggregate(baseRows) : null,
        lstm: lstmRows.length ? aggregate(lstmRows) : null,
        perChannel,
      })
    }

    await ensureSeeded()

    const baselineRuns = await db.run.findMany({
      where: { model: 'baseline', status: 'done' },
      include: { channel: { select: { spacecraft: true } } },
      orderBy: { createdAt: 'asc' },
    })
    const lstmRuns = await db.run.findMany({
      where: { model: 'lstm', status: 'done' },
      include: { channel: { select: { spacecraft: true } } },
      orderBy: { createdAt: 'asc' },
    })

    const parse = (raw: string | null): RunMetrics | null => {
      if (!raw) return null
      try {
        return JSON.parse(raw) as RunMetrics
      } catch {
        return null
      }
    }

    const baselineRows = baselineRuns
      .map((r) => ({ r, m: parse(r.metrics) }))
      .filter((x): x is { r: (typeof baselineRuns)[number]; m: RunMetrics } => x.m !== null)
    const lstmRows = lstmRuns
      .map((r) => ({ r, m: parse(r.metrics) }))
      .filter((x): x is { r: (typeof lstmRuns)[number]; m: RunMetrics } => x.m !== null)

    const perChannel = [
      ...baselineRows.map(({ r, m }) => ({
        channelId: r.channelId,
        spacecraft: r.channel.spacecraft,
        model: 'baseline' as const,
        preset: r.preset,
        runId: r.id,
        tp: m.tp,
        fp: m.fp,
        fn: m.fn,
        precision: m.precision,
        recall: m.recall,
        threshold: r.threshold,
      })),
      ...lstmRows.map(({ r, m }) => ({
        channelId: r.channelId,
        spacecraft: r.channel.spacecraft,
        model: 'lstm' as const,
        preset: r.preset,
        runId: r.id,
        tp: m.tp,
        fp: m.fp,
        fn: m.fn,
        precision: m.precision,
        recall: m.recall,
        threshold: r.threshold,
      })),
    ].sort((a, b) => a.channelId.localeCompare(b.channelId))

    return NextResponse.json({
      baseline: baselineRows.length
        ? aggregate(baselineRows.map(({ r, m }) => ({ m, spacecraft: r.channel.spacecraft })))
        : null,
      lstm: lstmRows.length
        ? aggregate(lstmRows.map(({ r, m }) => ({ m, spacecraft: r.channel.spacecraft })))
        : null,
      perChannel,
    })
  } catch (e) {
    return NextResponse.json(
      { error: logAndMessage('results', e, 'Could not load results') },
      { status: 500 },
    )
  }
}
