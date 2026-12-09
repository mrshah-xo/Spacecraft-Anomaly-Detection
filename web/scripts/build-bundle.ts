/**
 * Build the deployment snapshot bundle from the real dataset.
 *
 * Serverless deployments (Vercel) have neither the 170MB data/ directory nor a
 * writable SQLite file, so the dashboard cannot seed itself there. This script
 * bakes a compact, fully REAL snapshot out of the same files the live pipeline
 * reads (data/ + results/runs/):
 *
 *   src/data/bundle/channels.json   - the 81-channel catalog + labeled anomalies
 *   src/data/bundle/runs.json       - baked detection runs (baseline x all channels
 *                                     computed with the app's own math, plus every
 *                                     LSTM artifact under results/runs/) with baked
 *                                     explainable alerts
 *   public/data/channels/{id}.json  - full-resolution channel detail payloads
 *                                     (identical shape to GET /api/channels/{id})
 *   public/data/runs/{runId}.json   - series payloads (identical shape to
 *                                     GET /api/runs/{id}/series)
 *
 * The math is imported from src/lib so the snapshot can never drift from the
 * live pipeline: runBaselineForChannel, meanStd and explainRun are the same
 * functions the routes use.
 *
 * Usage:  bun scripts/build-bundle.ts   (cwd = web/; DATA_ROOT / RESULTS_RUNS_DIR override)
 */

import { promises as fs } from 'fs'
import path from 'path'

// DATA_ROOT must be resolved before importing data-source (it reads the env at
// module load). Default: ../data next to web/.
process.env.DATA_ROOT = process.env.DATA_ROOT
  ? path.resolve(process.env.DATA_ROOT)
  : path.resolve(process.cwd(), '..', 'data')

import { parseLabeledAnomalies } from '../src/lib/telemetry/labels'
import {
  DATA_ROOT,
  channelShape,
  loadChannelValues,
} from '../src/lib/telemetry/data-source'
import { runBaselineForChannel, type TrueSequence } from '../src/lib/anomaly/pipeline'
import { meanStd } from '../src/lib/anomaly/math'
import { explainRun } from '../src/lib/anomaly/explain'
import type {
  AlertExplanation,
  AnomalyClass,
  RunMetrics,
} from '../src/lib/types'

const ROOT = process.cwd()
const BUNDLE_DIR = path.join(ROOT, 'src', 'data', 'bundle')
const PUBLIC_CHANNELS_DIR = path.join(ROOT, 'public', 'data', 'channels')
const PUBLIC_RUNS_DIR = path.join(ROOT, 'public', 'data', 'runs')
const RESULTS_RUNS_DIR = process.env.RESULTS_RUNS_DIR
  ? path.resolve(process.env.RESULTS_RUNS_DIR)
  : path.resolve(ROOT, '..', 'results', 'runs')

const round4 = (v: number) => Math.round(v * 1e4) / 1e4

interface BundleAnomaly {
  start: number
  end: number
  class: AnomalyClass
}

interface BundleChannel {
  id: string
  spacecraft: 'SMAP' | 'MSL'
  numFeatures: number
  trainSteps: number
  testSteps: number
  pointCount: number
  contextualCount: number
  anomalies: BundleAnomaly[]
}

interface BundleRun {
  id: string
  channelId: string
  spacecraft: 'SMAP' | 'MSL'
  model: 'baseline' | 'lstm'
  preset: string
  status: 'done'
  stage: string
  progress: number
  config: Record<string, unknown>
  threshold: number | null
  metrics: RunMetrics
  sequences: {
    predicted: Array<[number, number]>
    true: Array<[number, number, AnomalyClass]>
  }
  alerts: AlertExplanation[]
  windowLength: number | null
  createdAt: string
}

interface LstmArtifact {
  chan_id: string
  spacecraft: string
  model: string
  threshold: number
  metrics: RunMetrics
  train: {
    epochsRun?: number
    valLoss?: number
    trainLoss?: number
    seed?: number
    nFeatures?: number
    bestEpoch?: number
  }
  sequences: {
    true: Array<[number, number]>
    pred: Array<[number, number]>
    unpruned: Array<[number, number]>
  }
  series: {
    offset: number
    smoothed: number[]
    predictions: number[]
    flagged: Array<[number, number]>
  }
}

/** Baseline artifact written by src/run_all.py for every channel. */
interface BaselineArtifact {
  chan_id: string
  spacecraft: string
  model: string
  threshold: number
  metrics: RunMetrics
  sequences: {
    true: Array<[number, number]>
    pred: Array<[number, number]>
    unpruned: Array<[number, number]>
  }
}

async function main() {
  const csv = await fs.readFile(path.join(DATA_ROOT, 'labeled_anomalies.csv'), 'utf8')
  const rows = parseLabeledAnomalies(csv)
  if (rows.length !== 81) {
    throw new Error(`Expected 81 labeled channels, got ${rows.length} — dataset incomplete?`)
  }

  await Promise.all([
    fs.mkdir(BUNDLE_DIR, { recursive: true }),
    fs.mkdir(PUBLIC_CHANNELS_DIR, { recursive: true }),
    fs.mkdir(PUBLIC_RUNS_DIR, { recursive: true }),
  ])

  const channels: BundleChannel[] = []
  const runs: BundleRun[] = []
  const now = new Date().toISOString()

  // ---- baseline artifacts: real runs produced by src/run_all.py; a missing
  // artifact (no sweep in this checkout) falls back to the TS recomputation
  const baselineArtifacts = new Map<string, BaselineArtifact>()
  try {
    const baselineFiles = (await fs.readdir(RESULTS_RUNS_DIR)).filter((f) =>
      f.endsWith('.baseline.json'),
    )
    for (const file of baselineFiles) {
      const artifact = JSON.parse(
        await fs.readFile(path.join(RESULTS_RUNS_DIR, file), 'utf8'),
      ) as BaselineArtifact
      baselineArtifacts.set(artifact.chan_id, artifact)
    }
    if (baselineArtifacts.size) {
      console.log(`python baseline artifacts found: ${baselineArtifacts.size}`)
    }
  } catch {
    console.warn(`No baseline artifacts at ${RESULTS_RUNS_DIR} — baselines will be recomputed in TS.`)
  }

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    const [trainShape, testShape] = await Promise.all([
      channelShape(row.chanId, 'train'),
      channelShape(row.chanId, 'test'),
    ])
    const trainSteps = trainShape.shape[0]
    const testSteps = testShape.shape[0]
    const numFeatures = trainShape.shape[1] ?? 1
    const pointCount = row.kinds.filter((k) => k === 'point').length

    if (testSteps !== row.numValues) {
      throw new Error(`${row.chanId}: npy testSteps ${testSteps} != csv numValues ${row.numValues}`)
    }
    for (const [s, e] of row.sequences) {
      if (s < 0 || e >= testSteps) {
        throw new Error(`${row.chanId}: labeled anomaly [${s}, ${e}] outside test file (${testSteps} steps)`)
      }
    }

    channels.push({
      id: row.chanId,
      spacecraft: row.spacecraft,
      numFeatures,
      trainSteps,
      testSteps,
      pointCount,
      contextualCount: row.kinds.length - pointCount,
      anomalies: row.sequences.map(([start, end], k) => ({
        start,
        end,
        class: row.kinds[k] ?? 'contextual',
      })),
    })

    const trueSeqs: TrueSequence[] = row.sequences.map(([start, end], k) => ({
      start,
      end,
      kind: row.kinds[k] ?? 'contextual',
    }))

    // ---- baseline run: prefer the REAL python pipeline artifact written by
    // src/run_all.py (results/runs/<chan>.baseline.json) so the dashboard
    // pools exactly the numbers the README reports; the TS recomputation
    // below is only the fallback for checkouts without a sweep. The z series
    // for the interactive chart is always computed here (identical z math,
    // and the python artifact does not carry the series).
    const { train, test, commandActivity } = await loadChannelValues(row.chanId)
    const tsBaseline = await runBaselineForChannel(row.chanId, trueSeqs)
    const pyBaseline = baselineArtifacts.get(row.chanId)
    const baseline = pyBaseline
      ? {
          sequences: pyBaseline.sequences.pred.map((p) => [p[0], p[1]] as [number, number]),
          zSeries: tsBaseline.zSeries,
          threshold: pyBaseline.threshold,
          metrics: pyBaseline.metrics,
        }
      : tsBaseline
    const baselineSource = pyBaseline ? 'pipeline' : 'recomputed'
    const baselineAlerts = explainRun({
      channelId: row.chanId,
      spacecraft: row.spacecraft,
      model: 'baseline',
      preset: 'default',
      test,
      train,
      commandActivity,
      flagged: baseline.sequences,
      signal: baseline.zSeries,
      signalOffset: 0,
      threshold: baseline.threshold,
      windowLength: null,
      labeled: trueSeqs.map((t) => ({ start: t.start, end: t.end, kind: t.kind })),
    })

    runs.push({
      id: `snap-baseline-${row.chanId}`,
      channelId: row.chanId,
      spacecraft: row.spacecraft,
      model: 'baseline',
      preset: 'default',
      status: 'done',
      stage: 'Complete',
      progress: 1,
      config: { zScore: 3, source: baselineSource },
      threshold: baseline.threshold,
      metrics: baseline.metrics,
      sequences: {
        predicted: baseline.sequences,
        true: trueSeqs.map((t) => [t.start, t.end, t.kind]),
      },
      alerts: baselineAlerts,
      windowLength: null,
      createdAt: now,
    })

    // ---- channel detail payload (identical shape to GET /api/channels/{id}) ----
    const trainStats = meanStd(train)
    const testStats = meanStd(test)
    const stride = Math.max(1, Math.floor(commandActivity.length / 1500))
    const cmdThinned: number[] = []
    for (let j = 0; j < commandActivity.length; j += stride) {
      cmdThinned.push(round4(commandActivity[j]))
    }
    const detail = {
      channel: {
        id: row.chanId,
        spacecraft: row.spacecraft,
        numFeatures,
        trainSteps,
        testSteps,
        pointCount,
        contextualCount: row.kinds.length - pointCount,
      },
      anomalies: channels[i].anomalies,
      train: { values: Array.from(train, round4) },
      test: { values: Array.from(test, round4) },
      commandActivity: { values: cmdThinned, stride },
      trainStats: { mean: round4(trainStats.mean), std: round4(trainStats.std) },
      testStats: { mean: round4(testStats.mean), std: round4(testStats.std) },
    }
    await fs.writeFile(
      path.join(PUBLIC_CHANNELS_DIR, `${row.chanId}.json`),
      JSON.stringify(detail),
    )

    // ---- baseline series payload (identical shape to GET /api/runs/{id}/series) ----
    await fs.writeFile(
      path.join(PUBLIC_RUNS_DIR, `snap-baseline-${row.chanId}.json`),
      JSON.stringify({
        model: 'baseline',
        offset: 0,
        z: Array.from(baseline.zSeries, round4),
        threshold: baseline.threshold,
        flagged: baseline.sequences,
      }),
    )

    process.stdout.write(
      `\r[${i + 1}/${rows.length}] ${row.chanId} baseline baked`,
    )
  }
  process.stdout.write('\n')

  // ---- LSTM artifacts: real trained runs produced by src/run_channel.py ----
  let lstmCount = 0
  let artifactFiles: string[] = []
  try {
    artifactFiles = (await fs.readdir(RESULTS_RUNS_DIR)).filter((f) => f.endsWith('.lstm.json'))
  } catch {
    console.warn(`No LSTM artifacts at ${RESULTS_RUNS_DIR} — bundling baseline runs only.`)
  }
  artifactFiles.sort()

  const channelById = new Map(channels.map((c) => [c.id, c]))
  for (const file of artifactFiles) {
    const artifact = JSON.parse(
      await fs.readFile(path.join(RESULTS_RUNS_DIR, file), 'utf8'),
    ) as LstmArtifact
    const ch = channelById.get(artifact.chan_id)
    if (!ch) {
      throw new Error(`LSTM artifact ${file} references unknown channel ${artifact.chan_id}`)
    }
    const runId = `snap-lstm-${artifact.chan_id}`
    const flagged = artifact.series.flagged ?? []
    const windowLength = artifact.series.offset ?? null

    const { train, test, commandActivity } = await loadChannelValues(artifact.chan_id)
    const alerts = explainRun({
      channelId: artifact.chan_id,
      spacecraft: ch.spacecraft,
      model: 'lstm',
      preset: 'pipeline',
      test,
      train,
      commandActivity,
      flagged,
      signal: artifact.series.smoothed ?? null,
      signalOffset: artifact.series.offset ?? 0,
      threshold: artifact.threshold,
      windowLength,
      labeled: ch.anomalies.map((a) => ({ start: a.start, end: a.end, kind: a.class })),
    })

    runs.push({
      id: runId,
      channelId: artifact.chan_id,
      spacecraft: ch.spacecraft,
      model: 'lstm',
      preset: 'pipeline',
      status: 'done',
      stage: 'Complete',
      progress: 1,
      config: {},
      threshold: artifact.threshold,
      metrics: artifact.metrics,
      sequences: {
        predicted: artifact.sequences.pred ?? [],
        true: (artifact.sequences.true ?? []).map(
          ([s, e]) => {
            const m = ch.anomalies.find((a) => a.start === s && a.end === e)
            return [s, e, m ? m.class : 'contextual'] as [number, number, AnomalyClass]
          },
        ),
      },
      alerts,
      windowLength,
      createdAt: now,
    })

    // series payload (identical shape to GET /api/runs/{id}/series for LSTM)
    await fs.writeFile(
      path.join(PUBLIC_RUNS_DIR, `${runId}.json`),
      JSON.stringify({
        model: 'lstm',
        offset: artifact.series.offset,
        predictions: artifact.series.predictions,
        smoothed: artifact.series.smoothed,
        threshold: artifact.threshold,
        flagged,
        unpruned: artifact.sequences.unpruned,
        trainLoss: artifact.train.trainLoss ?? null,
        valLoss: artifact.train.valLoss ?? null,
        epochsRun: artifact.train.epochsRun ?? null,
      }),
    )
    lstmCount++
    process.stdout.write(`LSTM artifact baked: ${artifact.chan_id}\n`)
  }

  const channelsPayload = {
    generatedAt: now,
    source: 'NASA SMAP/MSL telemetry (Hundman et al. 2018) — data/labeled_anomalies.csv + npy shapes',
    channels,
  }
  const runsPayload = {
    generatedAt: now,
    note: 'baseline and LSTM runs are real artifacts from results/runs (python pipeline, src/run_all.py); TS recomputation only fills in the interactive z-series and any missing baseline',
    runs,
  }
  await fs.writeFile(path.join(BUNDLE_DIR, 'channels.json'), JSON.stringify(channelsPayload))
  await fs.writeFile(path.join(BUNDLE_DIR, 'runs.json'), JSON.stringify(runsPayload))

  // ---- size report ----
  let detailBytes = 0
  let seriesBytes = 0
  for (const f of await fs.readdir(PUBLIC_CHANNELS_DIR)) {
    detailBytes += (await fs.stat(path.join(PUBLIC_CHANNELS_DIR, f))).size
  }
  for (const f of await fs.readdir(PUBLIC_RUNS_DIR)) {
    seriesBytes += (await fs.stat(path.join(PUBLIC_RUNS_DIR, f))).size
  }
  const channelsBytes = (await fs.stat(path.join(BUNDLE_DIR, 'channels.json'))).size
  const runsBytes = (await fs.stat(path.join(BUNDLE_DIR, 'runs.json'))).size
  const kb = (n: number) => `${(n / 1024).toFixed(0)} KB`

  console.log('')
  console.log(`channels:    ${channels.length} (${kb(channelsBytes)})`)
  console.log(`runs:        ${runs.length} — baseline x${channels.length}, lstm x${lstmCount} (${kb(runsBytes)})`)
  console.log(`details:     ${kb(detailBytes)} total in public/data/channels`)
  console.log(`series:      ${kb(seriesBytes)} total in public/data/runs`)
  console.log(`bundle total: ${kb(channelsBytes + runsBytes + detailBytes + seriesBytes)}`)
}

main().catch((e) => {
  console.error('bundle build failed:', e)
  process.exit(1)
})
