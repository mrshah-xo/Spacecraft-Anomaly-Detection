/**
 * Dump LSTM forward internals for unit 0 to diagnose saturation.
 * Run: bun scripts/internals.ts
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

// manually replicate the forward, printing internals for all units
const Wx = model['Wx'][0] as Float64Array
const Wh = model['Wh'][0] as Float64Array
const b = model['b'][0] as Float64Array
const Wd = model['Wd'] as Float64Array
const sig = (x: number) => (x >= 0 ? 1 / (1 + Math.exp(-x)) : Math.exp(x) / (1 + Math.exp(x)))

let hPrev = new Float64Array(U)
let cPrev = new Float64Array(U)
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
    const i = sig(z[u])
    const f = sig(z[U + u])
    const o = sig(z[2 * U + u])
    const g = Math.tanh(z[3 * U + u])
    c[u] = f * cPrev[u] + i * g
    h[u] = o * Math.tanh(c[u])
    if (u === 0) {
      console.log(
        `t=${t} u=0: z_i=${z[0].toFixed(3)} i=${i.toPrecision(12)} z_f=${z[U].toFixed(3)} f=${f.toFixed(4)} z_o=${z[2 * U].toFixed(3)} o=${o.toFixed(4)} g=${g.toFixed(4)} c=${c[0].toPrecision(12)} tanh(c)=${Math.tanh(c[0]).toPrecision(12)} h=${h[0].toPrecision(12)}`,
      )
    }
  }
  hPrev = h
  cPrev = c
}
console.log('Wd:', Array.from(Wd).map((v) => v.toFixed(4)).join(', '))
