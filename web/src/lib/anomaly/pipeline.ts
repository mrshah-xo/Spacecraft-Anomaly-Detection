/**
 * Detection pipeline glue for the dashboard.
 *
 * All MODEL work (training, prediction, thresholding) lives in the Python
 * pipeline (src/) — this module keeps only:
 *  - the trivial z-score baseline for instant seeding (3-sigma flags on the
 *    raw signal — no ML, identical math to src/baseline.py);
 *  - the event-level metric types shared by the UI;
 *  - the preset table. Presets are TRAINING-BUDGET variants of the paper
 *    architecture (2 x 80 LSTM units, dropout 0.3, window 250): the Python
 *    CLI maps them to --quick / --epochs / full paper settings.
 */

import {
  loadChannelValues,
} from '../telemetry/data-source.ts'
import {
  meanStd,
  mulberry32,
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

/**
 * Presets: turbo (quick demo, early stopping kicks in fast), fast (default),
 * paper (the guide's exact settings, slow). Architecture is the paper's in
 * all three; only the training budget changes.
 */
export const PRESETS: Record<'turbo' | 'fast' | 'paper', DetectionConfig> = {
  turbo: {
    windowLength: 250,
    units: 80,
    layers: 2,
    dropout: 0.3,
    epochs: 10,
    batchSize: 64,
    learningRate: 1e-3,
    maxTrainWindows: 600,
    smoothingSpan: 30,
    prunePercent: 0.13,
    seed: 42,
  },
  fast: {
    windowLength: 250,
    units: 80,
    layers: 2,
    dropout: 0.3,
    epochs: 15,
    batchSize: 64,
    learningRate: 1e-3,
    maxTrainWindows: 600,
    smoothingSpan: 30,
    prunePercent: 0.13,
    seed: 42,
  },
  paper: {
    windowLength: 250,
    units: 80,
    layers: 2,
    dropout: 0.3,
    epochs: 25,
    batchSize: 64,
    learningRate: 1e-3,
    maxTrainWindows: 600,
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
