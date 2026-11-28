/**
 * Compare model forward vs clean replication, unit by unit.
 * Run: bun scripts/unitdiff.ts
 */
import { LstmPredictor } from '../src/lib/anomaly/lstm'

const T = 6
const F = 2
const U = 4

const X = new Float32Array(T * F)
for (let t = 0; t < T; t++) {
  X[t * F] = Math.sin(t + 1)
  X[t * F + 1] = 0.5 * (t % 2)
}

const model = new LstmPredictor({
  windowLength: T,
  units: U,
  layers: 1,
  dropout: 0,
  epochs: 0,
  batchSize: 1,
  learningRate: 0,
  patience: 3,
  seed: 123,
})
model.setup(F)
void model.predict(X, F, 1)

// read the model's cached h at every timestep
const hC = (model as unknown as { hC: Float64Array[] }).hC[0]
const cC = (model as unknown as { cC: Float64Array[] }).cC[0]

// clean replication
const Wx = (model as unknown as { Wx: Float64Array[] }).Wx[0]
const Wh = (model as unknown as { Wh: Float64Array[] }).Wh[0]
const b = (model as unknown as { b: Float64Array[] }).b[0]
const sig = (x: number) => (x >= 0 ? 1 / (1 + Math.exp(-x)) : Math.exp(x) / (1 + Math.exp(x)))
let hPrev = new Float64Array(U)
let cPrev = new Float64Array(U)
for (let t = 0; t < T; t++) {
  const hRef = new Float64Array(U)
  const cRef = new Float64Array(U)
  for (let u = 0; u < U; u++) {
    let zi = b[u]
    let zf = b[U + u]
    let zo = b[2 * U + u]
    let zg = b[3 * U + u]
    for (let f = 0; f < F; f++) {
      const xv = X[t * F + f]
      zi += Wx[u * F + f] * xv
      zf += Wx[(U + u) * F + f] * xv
      zo += Wx[(2 * U + u) * F + f] * xv
      zg += Wx[(3 * U + u) * F + f] * xv
    }
    for (let u2 = 0; u2 < U; u2++) {
      zi += Wh[u * U + u2] * hPrev[u2]
      zf += Wh[(U + u) * U + u2] * hPrev[u2]
      zo += Wh[(2 * U + u) * U + u2] * hPrev[u2]
      zg += Wh[(3 * U + u) * U + u2] * hPrev[u2]
    }
    const i = sig(zi)
    const f = sig(zf)
    const o = sig(zo)
    const g = Math.tanh(zg)
    cRef[u] = f * cPrev[u] + i * g
    hRef[u] = o * Math.tanh(cRef[u])
  }
  let diffs = ''
  for (let u = 0; u < U; u++) {
    const dh = hRef[u] - hC[t * U + u]
    const dc = cRef[u] - cC[t * U + u]
    diffs += `u${u}: dh=${dh.toExponential(2)} dc=${dc.toExponential(2)} | `
  }
  console.log(`t=${t}: ${diffs}`)
  hPrev = hRef
  cPrev = cRef
}
