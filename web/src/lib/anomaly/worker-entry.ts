/**
 * Main-thread helper that executes one LSTM detection run inside a worker
 * thread, streaming progress and receiving the final payload.
 */

import { Worker } from 'worker_threads'
import path from 'path'
import type { DetectionConfig, DetectionMetrics, TrueSequence } from './pipeline.ts'

export interface WorkerRunResult {
  config: DetectionConfig
  threshold: number
  metrics: DetectionMetrics
  sequences: {
    predicted: Array<[number, number]>
    true: Array<[number, number, 'point' | 'contextual']>
  }
  series: {
    offset: number
    predictions: number[]
    errors: number[]
    smoothed: number[]
    flagged: Array<[number, number]>
    unpruned: Array<[number, number]>
    trainLoss: number
    valLoss: number
    epochsRun: number
  }
}

export function runLstmInWorker(
  channelId: string,
  preset: 'turbo' | 'fast' | 'paper',
  trueSeqs: TrueSequence[],
  onProgress: (stage: string, progress: number) => void,
  onExitCleanup?: () => void,
): Promise<WorkerRunResult> {
  return new Promise<WorkerRunResult>((resolve, reject) => {
    let settled = false
    const finish = (fn: () => void) => {
      if (settled) return
      settled = true
      onExitCleanup?.()
      fn()
    }

    const worker = new Worker(path.join(process.cwd(), 'src/lib/anomaly/run-worker.ts'), {
      workerData: { channelId, preset, trueSeqs },
      stdout: true,
      stderr: true,
    })

    worker.on('message', (m: { type: string; stage?: string; progress?: number; payload?: WorkerRunResult; message?: string }) => {
      if (m.type === 'progress') {
        onProgress(m.stage ?? '', m.progress ?? 0)
      } else if (m.type === 'done' && m.payload) {
        finish(() => resolve(m.payload!))
      } else if (m.type === 'error') {
        finish(() => reject(new Error(m.message ?? 'worker error')))
      }
    })
    worker.on('error', (err) => finish(() => reject(err)))
    worker.on('exit', (code) => {
      finish(() => {
        if (code !== 0) reject(new Error(`worker exited with code ${code}`))
        else reject(new Error('worker exited without a result'))
      })
    })
  })
}
