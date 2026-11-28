/**
 * Worker-thread entry for LSTM detection runs.
 * Keeps the CPU-heavy training loop OUT of the Next.js event loop so API
 * requests stay responsive while background runs execute.
 */

import { parentPort, workerData } from 'worker_threads'
import { PRESETS, runLstmForChannel, type TrueSequence } from './pipeline.ts'

interface WorkerData {
  channelId: string
  preset: 'turbo' | 'fast' | 'paper'
  trueSeqs: TrueSequence[]
}

const { channelId, preset, trueSeqs } = workerData as WorkerData
const config = PRESETS[preset] ?? PRESETS.turbo

void runLstmForChannel(channelId, config, trueSeqs, (stage, progress) => {
  parentPort?.postMessage({ type: 'progress', stage, progress })
})
  .then((out) => {
    const r4 = (v: number) => Math.round(v * 1e4) / 1e4
    parentPort?.postMessage({
      type: 'done',
      payload: {
        config,
        threshold: out.threshold,
        metrics: out.metrics,
        sequences: {
          predicted: out.sequences,
          true: trueSeqs.map((t) => [t.start, t.end, t.kind]),
        },
        series: {
          offset: config.windowLength,
          predictions: Array.from(out.predictions, r4),
          errors: Array.from(out.errors, r4),
          smoothed: Array.from(out.smoothed, r4),
          flagged: out.sequences,
          unpruned: out.unprunedSequences,
          trainLoss: out.trainLoss,
          valLoss: out.valLoss,
          epochsRun: out.epochsRun,
        },
      },
    })
  })
  .catch((e: unknown) => {
    parentPort?.postMessage({
      type: 'error',
      message: e instanceof Error ? e.message.slice(0, 500) : String(e).slice(0, 500),
    })
  })
