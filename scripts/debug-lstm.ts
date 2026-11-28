/**
 * Direct experiment: does perturbing bias actually change the output?
 * Plus an independent minimal LSTM reference implementation for cross-checking.
 * Run: bun scripts/debug-lstm.ts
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
const y0 = Math.sin(T) + 0.2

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
const b0 = model['b'][0] as Float64Array
const p0 = model.predict(X, F, 1)[0]
console.log('pred with original b:', p0.toFixed(6))
b0[6] += 0.5
const p1 = model.predict(X, F, 1)[0]
console.log('pred after b[6] += 0.5 :', p1.toFixed(6), '(delta =', (p1 - p0).toExponential(3), ')')
b0[6] -= 0.5

// reference implementation (independent, dead simple)
function refPredict(params: {
  Wx: Float64Array
  Wh: Float64Array
  b: Float64Array
  Wd: Float64Array
  bd: number
}): number {
  const { Wx, Wh, b, Wd, bd } = params
  let hPrev = new Float64Array(U)
  let cPrev = new Float64Array(U)
  let hLast = new Float64Array(U)
  for (let t = 0; t < T; t++) {
    const z = new Float64Array(4 * U)
    for (let j = 0; j < 4 * U; j++) {
      let s = b[j]
      for (let f = 0; f < F; f++) s += Wx[j * F + f] * X[t * F + f]
      for (let u = 0; u < U; u++) s += Wh[j * U + u] * hPrev[u]
      z[j] = s
    }
    const h = new Float64Array(U)
    const c = new Float64Array(U)
    for (let u = 0; u < U; u++) {
      const sig = (x: number) => 1 / (1 + Math.exp(-x))
      const i = sig(z[u])
      const f = sig(z[U + u])
      const o = sig(z[2 * U + u])
      const g = Math.tanh(z[3 * U + u])
      c[u] = f * cPrev[u] + i * g
      h[u] = o * Math.tanh(c[u])
    }
    hPrev = h
    cPrev = c
    hLast = h
  }
  let out = bd
  for (let u = 0; u < U; u++) out += Wd[u] * hLast[u]
  return out
}

const params = {
  Wx: model['Wx'][0] as Float64Array,
  Wh: model['Wh'][0] as Float64Array,
  b: model['b'][0] as Float64Array,
  Wd: model['Wd'] as Float64Array,
  bd: model['bd'] as number,
}
console.log('reference prediction:', refPredict(params).toFixed(6), '(should equal', p0.toFixed(6), ')')
