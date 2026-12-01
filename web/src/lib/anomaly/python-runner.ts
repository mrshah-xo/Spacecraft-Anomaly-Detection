/**
 * Bridge from the dashboard to the Python detection pipeline (PyTorch).
 *
 * The web app is orchestration and display only — every model is trained and
 * evaluated by the Python pipeline in src/. This runner:
 *   1. spawns `python3 -m src.run_channel` for one channel (cwd = repo root);
 *   2. streams the CLI's PROGRESS/STAGE stdout lines into live run status;
 *   3. reads the JSON artifacts the pipeline writes on completion
 *      (`<runId>.json` series + `<runId>.result.json` metrics).
 *
 * Env:
 *   PYTHON_BIN  python interpreter to use (default `python3`; point it at a
 *               project venv if torch is not installed globally)
 *   DATA_ROOT   dataset location (see telemetry/data-source.ts)
 */

import { spawn } from 'child_process'
import path from 'path'
import { promises as fs } from 'fs'
import { DATA_ROOT, RUNS_DIR } from '../telemetry/data-source.ts'
import {
  PRESETS,
  type DetectionConfig,
  type DetectionMetrics,
} from './pipeline.ts'

// src/run_channel.py runs from the repository root (cwd of the web app is web/)
const REPO_ROOT = path.join(process.cwd(), '..')

export type LstmPreset = 'turbo' | 'fast' | 'paper'

/** CLI flags per preset: training-budget variants of the paper architecture. */
const PRESET_FLAGS: Record<LstmPreset, string[]> = {
  turbo: ['--quick'],
  fast: ['--epochs', '15'],
  paper: [],
}

export interface PythonRunResult {
  config: DetectionConfig
  threshold: number
  metrics: DetectionMetrics
  sequences: {
    predicted: Array<[number, number]>
    true: Array<[number, number]>
  }
  series: {
    offset: number
    predictions: number[]
    errors: number[]
    smoothed: number[]
    flagged: Array<[number, number]>
    unpruned: Array<[number, number]>
    trainLoss: number | null
    valLoss: number | null
    epochsRun: number
  }
}

interface ResultJson {
  threshold: number
  metrics: DetectionMetrics
  sequences: { predicted: Array<[number, number]>; true: Array<[number, number]> }
}

interface SeriesJson {
  offset: number
  predictions: number[]
  errors: number[]
  smoothed: number[]
  flagged: Array<[number, number]>
  unpruned: Array<[number, number]>
  trainLoss: number | null
  valLoss: number | null
  epochsRun: number
}

async function readArtifacts(runId: string, preset: LstmPreset): Promise<PythonRunResult> {
  const [seriesRaw, resultRaw] = await Promise.all([
    fs.readFile(path.join(RUNS_DIR, `${runId}.json`), 'utf8'),
    fs.readFile(path.join(RUNS_DIR, `${runId}.result.json`), 'utf8'),
  ])
  const series = JSON.parse(seriesRaw) as SeriesJson
  const result = JSON.parse(resultRaw) as ResultJson
  return {
    config: PRESETS[preset],
    threshold: result.threshold,
    metrics: result.metrics,
    sequences: result.sequences,
    series,
  }
}

export function runLstmViaPython(
  channelId: string,
  preset: LstmPreset,
  runId: string,
  onProgress: (stage: string, progress: number) => void,
): Promise<PythonRunResult> {
  return new Promise<PythonRunResult>((resolve, reject) => {
    const bin = process.env.PYTHON_BIN ?? 'python3'
    const args = [
      '-m', 'src.run_channel',
      '--channel', channelId,
      '--run-id', runId,
      '--data-dir', DATA_ROOT,
      '--models-dir', path.join(REPO_ROOT, 'models'),
      '--artifacts-dir', RUNS_DIR,
      ...PRESET_FLAGS[preset],
    ]

    let settled = false
    let currentStage = 'Starting'
    let stderrTail = ''
    const finish = (fn: () => void) => {
      if (settled) return
      settled = true
      fn()
    }

    let child
    try {
      child = spawn(bin, args, { cwd: REPO_ROOT, env: process.env })
    } catch (e) {
      reject(new Error(`Could not start ${bin}: ${e instanceof Error ? e.message : e}`))
      return
    }

    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => {
      for (const line of chunk.split('\n')) {
        const stageMatch = /^STAGE (.+)$/.exec(line.trim())
        if (stageMatch) {
          currentStage = stageMatch[1]
          continue
        }
        const progressMatch = /^PROGRESS (\d+)/.exec(line.trim())
        if (progressMatch) {
          const pct = Math.min(100, Number(progressMatch[1]))
          onProgress(currentStage, pct / 100)
        }
      }
    })
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk: string) => {
      stderrTail = (stderrTail + chunk).slice(-2000)
    })
    child.on('error', (e) => {
      finish(() => reject(new Error(`Could not run ${bin}: ${e.message}`)))
    })
    child.on('exit', (code) => {
      finish(() => {
        if (code !== 0) {
          const tail = stderrTail.trim().split('\n').slice(-3).join(' | ')
          reject(new Error(`Pipeline exited with code ${code}${tail ? `: ${tail}` : ''}`))
          return
        }
        readArtifacts(runId, preset).then(resolve).catch((e) =>
          reject(new Error(`Pipeline finished but artifacts are missing: ${e instanceof Error ? e.message : e}`)),
        )
      })
    })
  })
}
