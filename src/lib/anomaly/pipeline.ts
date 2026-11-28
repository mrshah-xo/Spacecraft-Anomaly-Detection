/**
 * Detection pipeline for spacecraft telemetry anomaly detection.
 *
 * Implements the guide's build steps:
 *  1. Baseline: flag steps where the raw value is more than 3 std devs from
 *     the training mean (catches spikes, misses contextual anomalies).
 *  2. LSTM: windows of the last L steps of every column -> predict the next
 *     telemetry value; train one small model per channel on normal data.
 *  3. Errors = |prediction - reality| on the test file, smoothed with an EWMA
 *     (span 30) so single noisy steps do not trigger alarms.
 *  4. Nonparametric dynamic threshold picked WITHOUT labels (z in [2.5, 10]).
 *  5. False-alarm pruning: sort flagged sequences by peak error; when the
 *     drop to the next peak is under 13%, treat the smaller one as normal.
 *  6. Event-level scoring vs labeled anomalies (anomaly counts as found if
 *     any flagged sequence overlaps it).
 */

import {
  computeColStats,
  loadChannel,
  loadChannelValues,
  scaleData,
} from '../telemetry/data-source.ts'
import { LstmPredictor } from './lstm.ts'
import type { LstmConfig } from './lstm.ts'
import {
  dynamicThreshold,
  ewma,
  meanStd,
  mulberry32,
  pruneSequences,
  scoreEvents,
  toSequences,
  precisionRecall,
} from './math.ts'
import type { EventCounts } from './math.ts'

export interface DetectionConfig {
  windowLength: number
  units: number
  layers: number
  dropout: number
  epochs: number
  batchSize: number
  learningRate: number
  maxTrainWindows: number
  smoothingSpan: number
  prunePercent: number
  seed: number
}

/** Presets: turbo (fast demo), fast (default), paper (guide's settings, slow). */
export const PRESETS: Record<'turbo' | 'fast' | 'paper', DetectionConfig> = {
  turbo: {
    windowLength: 80,
    units: 32,
    layers: 2,
    dropout: 0.3,
    epochs: 8,
    batchSize: 64,
    learningRate: 1e-3,
    maxTrainWindows: 700,
    smoothingSpan: 30,
    prunePercent: 0.13,
    seed: 42,
  },
  fast: {
    windowLength: 100,
    units: 32,
    layers: 2,
    dropout: 0.3,
    epochs: 12,
    batchSize: 64,
    learningRate: 1e-3,
    maxTrainWindows: 1000,
    smoothingSpan: 30,
    prunePercent: 0.13,
    seed: 42,
  },
  paper: {
    windowLength: 250,
    units: 80,
    layers: 2,
    dropout: 0.3,
    epochs: 20,
    batchSize: 64,
    learningRate: 1e-3,
    maxTrainWindows: 2500,
    smoothingSpan: 30,
    prunePercent: 0.13,
    seed: 42,
  },
}

export interface TrueSequence {
  start: number
  end: number
  kind: 'point' | 'contextual'
}

export interface TypeMetrics extends EventCounts {
  precision: number
  recall: number
  total: number
}

export interface DetectionMetrics {
  tp: number
  fp: number
  fn: number
  precision: number
  recall: number
  totalAnomalies: number
  perType: Record<'point' | 'contextual', TypeMetrics>
}

export function computeMetrics(
  predSeqs: Array<[number, number]>,
  trueSeqs: TrueSequence[],
): DetectionMetrics {
  const all: Array<[number, number]> = trueSeqs.map((t) => [t.start, t.end])
  const counts = scoreEvents(predSeqs, all)
  const pr = precisionRecall(counts)
  const perType: DetectionMetrics['perType'] = {
    point: emptyType(),
    contextual: emptyType(),
  }
  for (const kind of ['point', 'contextual'] as const) {
    const subset = all.filter((_, i) => trueSeqs[i].kind === kind)
    const c = scoreEvents(predSeqs, subset)
    const p = precisionRecall(c)
    perType[kind] = { ...c, ...p, total: subset.length }
  }
  return {
    tp: counts.tp,
    fp: counts.fp,
    fn: counts.fn,
    precision: pr.precision,
    recall: pr.recall,
    totalAnomalies: trueSeqs.length,
    perType,
  }
}

function emptyType(): TypeMetrics {
  return { tp: 0, fp: 0, fn: 0, precision: 0, recall: 0, total: 0 }
}

export interface BaselineOutput {
  threshold: number // z-score multiplier (3)
  sequences: Array<[number, number]>
  metrics: DetectionMetrics
  zSeries: Float64Array
}

/** Step 3 of the guide: the simple z-score baseline on the raw telemetry. */
export async function runBaselineForChannel(
  channelId: string,
  trueSeqs: TrueSequence[],
): Promise<BaselineOutput> {
  const { train, test } = await loadChannelValues(channelId)
  const { mean, std } = meanStd(train)
  const flags = new Uint8Array(test.length)
  const zSeries = new Float64Array(test.length)
  const inv = std > 0 ? 1 / std : 0
  for (let i = 0; i < test.length; i++) {
    const z = Math.abs(test[i] - mean) * inv
    zSeries[i] = z
    if (z > 3) flags[i] = 1
  }
  const seqs = toSequences(flags, 0)
  return {
    threshold: 3,
    sequences: seqs,
    metrics: computeMetrics(seqs, trueSeqs),
    zSeries,
  }
}

export type ProgressFn = (stage: string, progress: number) => void

export interface LstmOutput {
  config: DetectionConfig
  sequences: Array<[number, number]>
  unprunedSequences: Array<[number, number]>
  threshold: number
  metrics: DetectionMetrics
  predictions: Float64Array // raw scale, aligned to test steps [T .. steps-1]
  errors: Float64Array // scaled space
  smoothed: Float64Array
  trainLoss: number
  valLoss: number
  epochsRun: number
}

/** Full LSTM detection pipeline for one channel. */
export async function runLstmForChannel(
  channelId: string,
  config: DetectionConfig,
  trueSeqs: TrueSequence[],
  onProgress?: ProgressFn,
): Promise<LstmOutput> {
  onProgress?.('Loading telemetry', 0.02)
  const [trainFull, testFull] = await Promise.all([
    loadChannel(channelId, 'train'),
    loadChannel(channelId, 'test'),
  ])
  const F = trainFull.features
  const T = config.windowLength

  if (trainFull.steps <= T + 4 || testFull.steps <= T + 4) {
    throw new Error(`Channel too short for window length ${T}`)
  }

  onProgress?.('Fitting scaler on training data', 0.05)
  // Scaling is fitted on the TRAINING file only (guide's common mistake #4)
  const stats = computeColStats(trainFull)
  const scaledTrain = scaleData(trainFull, stats)
  const scaledTest = scaleData(testFull, stats)

  onProgress?.('Building training windows', 0.07)
  const nPossible = trainFull.steps - T // window starts 0..nPossible-1
  const stride = Math.max(1, Math.floor(nPossible / config.maxTrainWindows))
  const starts: number[] = []
  for (let s = 0; s < nPossible; s += stride) starts.push(s)
  // always keep the most recent window
  const lastStart = nPossible - 1
  if (starts[starts.length - 1] !== lastStart) starts.push(lastStart)

  const n = starts.length
  const X = new Float32Array(n * T * F)
  const y = new Float32Array(n)
  for (let k = 0; k < n; k++) {
    const s = starts[k]
    const dst = k * T * F
    for (let t = 0; t < T; t++) {
      const src = (s + t) * F
      X[dst + t * F] = scaledTrain[src]
      for (let f = 1; f < F; f++) X[dst + t * F + f] = scaledTrain[src + f]
    }
    y[k] = scaledTrain[(s + T) * F] // predict the next telemetry value
  }

  const model = new LstmPredictor({
    windowLength: T,
    units: config.units,
    layers: config.layers,
    dropout: config.dropout,
    epochs: config.epochs,
    batchSize: config.batchSize,
    learningRate: config.learningRate,
    patience: 3,
    seed: config.seed,
  })

  onProgress?.('Training LSTM on normal telemetry', 0.1)
  const trainResult = model.train(X, F, y, n, (epoch, _tr, _vl) => {
    const p = 0.1 + 0.65 * (epoch / config.epochs)
    onProgress?.(`Training LSTM (epoch ${epoch}/${config.epochs})`, Math.min(0.75, p))
  })

  onProgress?.('Predicting test telemetry', 0.75)
  const mWindows = testFull.steps - T // predicts steps T..steps-1
  const chunkSize = 256
  const predictions = new Float64Array(mWindows)
  for (let cs = 0; cs < mWindows; cs += chunkSize) {
    const ce = Math.min(mWindows, cs + chunkSize)
    const cw = ce - cs
    const Xc = new Float32Array(cw * T * F)
    for (let k = 0; k < cw; k++) {
      const s = cs + k
      const dst = k * T * F
      for (let t = 0; t < T; t++) {
        const src = (s + t) * F
        for (let f = 0; f < F; f++) Xc[dst + t * F + f] = scaledTest[src + f]
      }
    }
    const preds = model.predict(Xc, F, cw)
    for (let k = 0; k < cw; k++) predictions[cs + k] = preds[k]
    onProgress?.(
      'Predicting test telemetry',
      Math.min(0.92, 0.75 + 0.17 * (ce / mWindows)),
    )
  }

  onProgress?.('Smoothing errors', 0.93)
  const errors = new Float64Array(mWindows)
  for (let i = 0; i < mWindows; i++) {
    const actual = scaledTest[(i + T) * F]
    errors[i] = Math.abs(predictions[i] - actual)
  }
  const smoothed = ewma(errors, config.smoothingSpan)

  onProgress?.('Choosing dynamic threshold (no labels)', 0.95)
  const eps = dynamicThreshold(smoothed)
  const flags = new Uint8Array(mWindows)
  for (let i = 0; i < mWindows; i++) if (smoothed[i] > eps) flags[i] = 1
  // window offset: errors start L steps into the test file (guide's mistake #1)
  const unpruned = toSequences(flags, T)

  onProgress?.('Pruning false alarms (13% rule)', 0.97)
  const seqs = pruneSequences(unpruned, smoothed, T, config.prunePercent)

  onProgress?.('Scoring against labeled anomalies', 0.99)
  const metrics = computeMetrics(seqs, trueSeqs)

  // unscale predictions for display (column 0 stats)
  const mean0 = stats.mean[0]
  const std0 = stats.std[0] || 1
  const predictionsRaw = new Float64Array(mWindows)
  for (let i = 0; i < mWindows; i++) predictionsRaw[i] = predictions[i] * std0 + mean0

  return {
    config,
    sequences: seqs,
    unprunedSequences: unpruned,
    threshold: eps,
    metrics,
    predictions: predictionsRaw,
    errors,
    smoothed,
    trainLoss: trainResult.trainLoss,
    valLoss: trainResult.valLoss,
    epochsRun: trainResult.epochsRun,
  }
}

/** Deterministic shuffle helper (used to keep showcase ordering stable). */
export function seededOrder(items: string[], seed = 42): string[] {
  const rng = mulberry32(seed)
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}
