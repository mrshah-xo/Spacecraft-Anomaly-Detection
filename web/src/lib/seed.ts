import { promises as fs } from 'fs'
import path from 'path'
import { db } from '@/lib/db'
import { parseLabeledAnomalies } from './telemetry/labels'
import { DATA_ROOT, channelShape } from './telemetry/data-source'
import { runBaselineForChannel, TrueSequence } from './anomaly/pipeline'

let seedPromise: Promise<void> | null = null

/** Idempotent seeding: channels, anomalies, baseline runs, showcase LSTM runs. */
export function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = doSeed().catch((e) => {
      seedPromise = null
      throw e
    })
  }
  return seedPromise
}

async function doSeed(): Promise<void> {
  const channelCount = await db.channel.count()
  if (channelCount === 0) {
    const csv = await fs.readFile(path.join(DATA_ROOT, 'labeled_anomalies.csv'), 'utf8')
    const rows = parseLabeledAnomalies(csv)
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]
      const [trainShape, testShape] = await Promise.all([
        channelShape(row.chanId, 'train'),
        channelShape(row.chanId, 'test'),
      ])
      const pointCount = row.kinds.filter((k) => k === 'point').length
      await db.channel.create({
        data: {
          id: row.chanId,
          spacecraft: row.spacecraft,
          sortIndex: i,
          numFeatures: trainShape.shape[1] ?? 1,
          trainSteps: trainShape.shape[0],
          testSteps: testShape.shape[0],
          pointCount,
          contextualCount: row.kinds.length - pointCount,
        },
      })
      for (let k = 0; k < row.sequences.length; k++) {
        const [s, e] = row.sequences[k]
        await db.anomaly.create({
          data: {
            channelId: row.chanId,
            start: s,
            end: e,
            kind: row.kinds[k] ?? 'contextual',
          },
        })
      }
    }
  }

  // z-score baseline runs for every channel (fast, no ML)
  const channelsMissingBaseline = await db.channel.findMany({
    where: { runs: { none: { model: 'baseline' } } },
    include: { anomalies: true },
    orderBy: { sortIndex: 'asc' },
  })
  for (const ch of channelsMissingBaseline) {
    const trueSeqs: TrueSequence[] = ch.anomalies.map((a) => ({
      start: a.start,
      end: a.end,
      kind: a.kind === 'point' ? 'point' : 'contextual',
    }))
    const out = await runBaselineForChannel(ch.id, trueSeqs)
    await db.run.create({
      data: {
        channelId: ch.id,
        model: 'baseline',
        preset: 'default',
        status: 'done',
        stage: 'Complete',
        progress: 1,
        config: JSON.stringify({ zScore: 3 }),
        threshold: 3,
        metrics: JSON.stringify(out.metrics),
        sequences: JSON.stringify({
          predicted: out.sequences,
          true: trueSeqs.map((t) => [t.start, t.end, t.kind]),
        }),
      },
    })
  }

  await ensureShowcaseRuns()
}

/**
 * Queue LSTM "turbo" runs for every channel with labeled anomalies
 * (smallest test files first, so early results land quickly).
 */
async function ensureShowcaseRuns(): Promise<void> {
  const channels = await db.channel.findMany({
    where: { runs: { some: { model: 'baseline', status: 'done' } } },
    orderBy: { testSteps: 'asc' },
  })
  const withAnomalies = channels.filter((c) => c.pointCount + c.contextualCount > 0)
  for (const ch of withAnomalies) {
    const existing = await db.run.findFirst({
      where: { channelId: ch.id, model: 'lstm', preset: 'turbo', status: { in: ['queued', 'running', 'done'] } },
    })
    if (!existing) {
      await db.run.create({
        data: {
          channelId: ch.id,
          model: 'lstm',
          preset: 'turbo',
          status: 'queued',
          stage: 'Queued',
          config: '{}',
        },
      })
    }
  }
}
