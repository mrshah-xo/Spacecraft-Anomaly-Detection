/**
 * Gradient check + low-lr probe for the LSTM.
 * Run: bun scripts/gradcheck.ts
 */
import { LstmPredictor } from '../src/lib/anomaly/lstm'

// ---- 1. Numerical gradient check on a tiny deterministic setup ----
const T = 6
const F = 2
const N = 1
const X = new Float32Array(N * T * F)
const y = new Float32Array(N)
for (let t = 0; t < T; t++) {
  X[t * F] = Math.sin(t + 1)
  X[t * F + 1] = 0.5 * (t % 2)
}
y[0] = Math.sin(T)

function lossOf(model: LstmPredictor): number {
  const p = model.predict(X, F, N)
  const e = p[0] - y[0]
  return 0.5 * e * e
}

function makeModel(seed: number, dropout = 0): LstmPredictor {
  return new LstmPredictor({
    windowLength: T,
    units: 4,
    layers: 2,
    dropout,
    epochs: 0,
    batchSize: 1,
    learningRate: 0,
    patience: 3,
    seed,
  })
}

const model = makeModel(123)
model.setup(F)
// forward once in "training" mode to fill caches with dropout=0 masks
void (model as unknown as { forward: (X: Float32Array, o: number, F: number, tr: boolean) => number })[
  'forward'
](X, 0, F, true)
// backward expects the residual dL/dŷ, not the loss value
const pred0 = model.predict(X, F, N)
const err = pred0[0] - y[0]

const anyModel = model as unknown as {
  backward: (X: Float32Array, o: number, F: number, err: number) => void
  pWx: { g: Float64Array }[]
  pWh: { g: Float64Array }[]
  pWd: { g: Float64Array }[]
}
anyModel.backward(X, 0, F, err)

const h = 1e-5
let worst = 0
function check(name: string, arr: Float64Array, g: Float64Array, idxs: number[]) {
  for (const i of idxs) {
    const orig = arr[i]
    arr[i] = orig + h
    const l1 = lossOf(model)
    arr[i] = orig - h
    const l2 = lossOf(model)
    arr[i] = orig
    const num = (l1 - l2) / (2 * h)
    const ana = g[i]
    const denom = Math.max(1e-8, Math.abs(num) + Math.abs(ana))
    const rel = Math.abs(num - ana) / denom
    if (rel > worst) worst = rel
    console.log(`${name}[${i}]: analytical=${ana.toFixed(6)} numerical=${num.toFixed(6)} rel=${rel.toExponential(1)}`)
  }
}
check('Wx0', model['Wx'][0], anyModel.pWx[0].g, [0, 5, 20, 31])
check('Wh0', model['Wh'][0], anyModel.pWh[0].g, [0, 9, 20, 63])
check('Wh1', model['Wh'][1], anyModel.pWh[1].g, [0, 17, 40, 63])
check('Wd', model['Wd'], anyModel.pWd.g, [0, 1, 3])
console.log('WORST relative error:', worst.toExponential(2), worst < 1e-3 ? 'PASS' : 'FAIL')

// ---- 2. Low-lr probe: does loss at least decrease with tiny lr? ----
const T2 = 60
const F2 = 3
const N2 = 240
const X2 = new Float32Array(N2 * T2 * F2)
const y2 = new Float32Array(N2)
const series = new Float32Array(N2 + T2)
for (let t = 0; t < N2 + T2; t++) series[t] = Math.sin(t / 14) + 0.3 * Math.sin(t / 7)
for (let i = 0; i < N2; i++) {
  for (let t = 0; t < T2; t++) {
    X2[i * T2 * F2] = series[i + t]
    X2[i * T2 * F2 + 1] = (i + t) % 40 < 8 ? 1 : 0
    X2[i * T2 * F2 + 2] = (i + t) % 90 < 15 ? 1 : 0
  }
  y2[i] = series[i + T2]
}
for (const lr of [1e-4, 1e-3]) {
  const m2 = new LstmPredictor({
    windowLength: T2,
    units: 16,
    layers: 2,
    dropout: 0,
    epochs: 6,
    batchSize: 32,
    learningRate: lr,
    patience: 10,
    seed: 42,
  })
  console.log(`--- lr=${lr}`)
  m2.train(X2, F2, y2, N2, (ep, tr, vl) => console.log(`  ep${ep} train=${tr.toFixed(5)} val=${vl.toFixed(5)}`))
}
