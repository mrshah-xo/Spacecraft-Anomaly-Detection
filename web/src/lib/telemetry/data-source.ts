import { promises as fs } from 'fs'
import path from 'path'
import { parseNpy, readNpyHeader } from './npy.ts'

// The dataset lives at the REPOSITORY ROOT (guide layout: data/ next to src/),
// while the Next.js app runs with cwd = web/. Env override keeps it flexible:
//   DATA_ROOT=/path/to/data  (must contain train/, test/, labeled_anomalies.csv)
export const DATA_ROOT = process.env.DATA_ROOT
  ? path.resolve(process.env.DATA_ROOT)
  : path.join(process.cwd(), '..', 'data')
// Detection-run artifacts (series JSON written by src/run_channel.py)
export const RUNS_DIR = process.env.RUNS_DIR
  ? path.resolve(process.env.RUNS_DIR)
  : path.join(DATA_ROOT, 'runs')

export interface ChannelData {
  steps: number
  features: number
  data: Float32Array // row-major (steps x features)
}

export interface ChannelMeta {
  id: string
  spacecraft: 'SMAP' | 'MSL'
  trainSteps: number
  testSteps: number
  numFeatures: number
}

const LRU_LIMIT = 16

// Cache for full multi-column channel data (used by LSTM training runs)
const fullCache = new Map<string, ChannelData>()

// Cache for column-0 telemetry value series only (used by baseline + charts)
const valueCache = new Map<
  string,
  { train: Float32Array; test: Float32Array; commandActivity: Float32Array }
>()

function touch<K, V>(map: Map<K, V>, key: K) {
  const v = map.get(key)
  if (v !== undefined) {
    map.delete(key)
    map.set(key, v)
  }
  while (map.size > LRU_LIMIT) {
    const oldest = map.keys().next().value
    if (oldest === undefined) break
    map.delete(oldest)
  }
}

function splitPath(id: string, split: 'train' | 'test') {
  return path.join(DATA_ROOT, split, `${id}.npy`)
}

export async function channelFileExists(id: string, split: 'train' | 'test'): Promise<boolean> {
  try {
    await fs.access(splitPath(id, split))
    return true
  } catch {
    return false
  }
}

/** Read npy metadata (shape) without materializing the data. */
export async function channelShape(id: string, split: 'train' | 'test'): Promise<{ shape: number[] }> {
  const buf = await fs.readFile(splitPath(id, split))
  const header = readNpyHeader(buf)
  return { shape: header.shape }
}

/** Load full multi-column channel data (all features), cached with a small LRU. */
export async function loadChannel(id: string, split: 'train' | 'test'): Promise<ChannelData> {
  const key = `${id}:${split}`
  const cached = fullCache.get(key)
  if (cached) {
    touch(fullCache, key)
    return cached
  }
  const buf = await fs.readFile(splitPath(id, split))
  const parsed = parseNpy(buf)
  const steps = parsed.shape[0]
  const features = parsed.shape[1] ?? 1
  const out: ChannelData = {
    steps,
    features,
    data: parsed.data instanceof Float32Array ? parsed.data : new Float32Array(parsed.data),
  }
  fullCache.set(key, out)
  touch(fullCache, key)
  return out
}

/** Telemetry value (column 0) of train and test, plus a compact command-activity trace. */
export async function loadChannelValues(id: string): Promise<{
  train: Float32Array
  test: Float32Array
  commandActivity: Float32Array
}> {
  const cached = valueCache.get(id)
  if (cached) {
    touch(valueCache, id)
    return cached
  }
  const [trainBuf, testBuf] = await Promise.all([
    fs.readFile(splitPath(id, 'train')),
    fs.readFile(splitPath(id, 'test')),
  ])
  const trainParsed = parseNpy(trainBuf)
  const testParsed = parseNpy(testBuf)
  const trainSteps = trainParsed.shape[0]
  const testSteps = testParsed.shape[0]
  const trainFeatures = trainParsed.shape[1] ?? 1
  const testFeatures = testParsed.shape[1] ?? 1

  const train = new Float32Array(trainSteps)
  const test = new Float32Array(testSteps)
  for (let t = 0; t < trainSteps; t++) train[t] = trainParsed.data[t * trainFeatures]
  for (let t = 0; t < testSteps; t++) test[t] = testParsed.data[t * testFeatures]

  // Command activity: max(|command column|) across columns 1..F-1 per step.
  const cmd = new Float32Array(testSteps)
  for (let t = 0; t < testSteps; t++) {
    let mx = 0
    const base = t * testFeatures
    for (let f = 1; f < testFeatures; f++) {
      const v = Math.abs(testParsed.data[base + f])
      if (v > mx) mx = v
    }
    cmd[t] = mx
  }

  const entry = { train, test, commandActivity: cmd }
  valueCache.set(id, entry)
  touch(valueCache, id)
  return entry
}

export interface ColStats {
  mean: Float64Array
  std: Float64Array
}

/** Per-column mean/std (population) computed on the TRAINING file only. */
export function computeColStats(d: ChannelData): ColStats {
  const { steps, features, data } = d
  const mean = new Float64Array(features)
  const std = new Float64Array(features)
  for (let t = 0; t < steps; t++) {
    const base = t * features
    for (let f = 0; f < features; f++) mean[f] += data[base + f]
  }
  for (let f = 0; f < features; f++) mean[f] /= Math.max(1, steps)
  for (let t = 0; t < steps; t++) {
    const base = t * features
    for (let f = 0; f < features; f++) {
      const diff = data[base + f] - mean[f]
      std[f] += diff * diff
    }
  }
  for (let f = 0; f < features; f++) std[f] = Math.sqrt(std[f] / Math.max(1, steps))
  return { mean, std }
}

/** Return a scaled copy (x - mean) / std using train-fitted stats. */
export function scaleData(d: ChannelData, stats: ColStats): Float32Array {
  const out = new Float32Array(d.data.length)
  for (let t = 0; t < d.steps; t++) {
    const base = t * d.features
    for (let f = 0; f < d.features; f++) {
      const s = stats.std[f] || 1
      out[base + f] = (d.data[base + f] - stats.mean[f]) / s
    }
  }
  return out
}

export async function listChannelIds(): Promise<string[]> {
  const files = await fs.readdir(path.join(DATA_ROOT, 'train'))
  return files.filter((f) => f.endsWith('.npy')).map((f) => f.replace(/\.npy$/, ''))
}

export async function writeRunSeries(runId: string, payload: unknown): Promise<void> {
  await fs.mkdir(RUNS_DIR, { recursive: true })
  await fs.writeFile(path.join(RUNS_DIR, `${runId}.json`), JSON.stringify(payload))
}

export async function readRunSeries<T>(runId: string): Promise<T | null> {
  try {
    const raw = await fs.readFile(path.join(RUNS_DIR, `${runId}.json`), 'utf8')
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

/** Sidecar JSON cache next to a run's series (e.g. `{id}.alerts.json`). */
async function readRunJson<T>(suffix: string, runId: string): Promise<T | null> {
  try {
    const raw = await fs.readFile(path.join(RUNS_DIR, `${runId}.${suffix}.json`), 'utf8')
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

async function writeRunJson(suffix: string, runId: string, payload: unknown): Promise<void> {
  await fs.mkdir(RUNS_DIR, { recursive: true })
  await fs.writeFile(
    path.join(RUNS_DIR, `${runId}.${suffix}.json`),
    JSON.stringify(payload),
  )
}

export function readAlertsCache<T>(runId: string): Promise<T | null> {
  return readRunJson<T>('alerts', runId)
}

export function writeAlertsCache(runId: string, payload: unknown): Promise<void> {
  return writeRunJson('alerts', runId, payload)
}

export function readNarrativesCache<T>(runId: string): Promise<T | null> {
  return readRunJson<T>('narratives', runId)
}

export function writeNarrativesCache(runId: string, payload: unknown): Promise<void> {
  return writeRunJson('narratives', runId, payload)
}
