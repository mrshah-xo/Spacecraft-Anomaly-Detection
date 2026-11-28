/**
 * Config experiment on a real channel: find training settings that converge.
 * Run: bun scripts/exp.ts [channel]
 */
import { readFileSync } from 'fs'
import path from 'path'
import { parseLabeledAnomalies } from '../src/lib/telemetry/labels'
import { computeColStats, loadChannel, scaleData } from '../src/lib/telemetry/data-source'
import { LstmPredictor, LstmConfig } from '../src/lib/anomaly/lstm'

const channel = process.argv[2] ?? 'P-1'
const csv = readFileSync(path.join(process.cwd(), 'data/raw/labeled_anomalies.csv'), 'utf8')

async function tryConfig(name: string, cfg: Partial<LstmConfig>, T: number, maxWin: number) {
  const trainFull = await loadChannel(channel, 'train')
  const F = trainFull.features
  const stats = computeColStats(trainFull)
  const scaled = scaleData(trainFull, stats)
  const nPossible = trainFull.steps - T
  const stride = Math.max(1, Math.floor(nPossible / maxWin))
  const starts: number[] = []
  for (let s = 0; s < nPossible; s += stride) starts.push(s)
  const n = starts.length
  const X = new Float32Array(n * T * F)
  const y = new Float32Array(n)
  for (let k = 0; k < n; k++) {
    const s = starts[k]
    for (let t = 0; t < T; t++) {
      for (let f = 0; f < F; f++) X[k * T * F + t * F + f] = scaled[(s + t) * F + f]
    }
    y[k] = scaled[(s + T) * F]
  }
  console.log(`--- ${name}: T=${T} U=${cfg.units} layers=${cfg.layers} lr=${cfg.learningRate} epochs=${cfg.epochs} win=${n}`)
  console.time(name)
  const model = new LstmPredictor({
    windowLength: T,
    units: 32,
    layers: 2,
    dropout: 0.3,
    epochs: 10,
    batchSize: 64,
    learningRate: 1e-3,
    patience: 3,
    seed: 42,
    ...cfg,
  })
  const res = model.train(X, F, y, n, (ep, tr, vl, best) => {
    console.log(`  ep${ep} train=${tr.toFixed(4)} val=${vl.toFixed(4)}${best ? ' *' : ''}`)
  })
  console.timeEnd(name)
  console.log(`  -> best val ${res.valLoss.toFixed(4)}, epochs ${res.epochsRun}`)
}

await tryConfig('D-U32-lr2e3-ep30', { learningRate: 2e-3, epochs: 30, patience: 6, dropout: 0.2 }, 100, 1200)
await tryConfig('E-U48-lr2e3-ep40', { units: 48, learningRate: 2e-3, epochs: 40, patience: 8, dropout: 0.2 }, 100, 1200)
