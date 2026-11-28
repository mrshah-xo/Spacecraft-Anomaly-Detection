/**
 * Trace forward internals under a 1e-5 perturbation of Wx[0].
 * Run: bun scripts/trace.ts
 */
const T = 6
const F = 2
const U = 4

const X = new Float32Array(T * F)
for (let t = 0; t < T; t++) {
  X[t * F] = Math.sin(t + 1)
  X[t * F + 1] = 0.5 * (t % 2)
}

// weights identical to seed 123 setup
import { LstmPredictor } from '../src/lib/anomaly/lstm'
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
const Wx = (model as unknown as { Wx: Float64Array[] }).Wx[0]
const Wh = (model as unknown as { Wh: Float64Array[] }).Wh[0]
const b = (model as unknown as { b: Float64Array[] }).b[0]
const Wd = (model as unknown as { Wd: Float64Array }).Wd
const bd = (model as unknown as { bd: number }).bd

const sig = (x: number) => (x >= 0 ? 1 / (1 + Math.exp(-x)) : Math.exp(x) / (1 + Math.exp(x)))

function run(tag: string) {
  let hPrev = new Float64Array(U)
  let cPrev = new Float64Array(U)
  let pred = bd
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
    }
    if (t === 5) {
      console.log(`[${tag}] z_i[0]=${z[0].toPrecision(18)} i[0]=${sig(z[0]).toPrecision(18)} c[0]=${c[0].toPrecision(18)} h[0]=${h[0].toPrecision(18)}`)
    }
    hPrev = h
    cPrev = c
    if (t === T - 1) for (let u = 0; u < U; u++) pred += Wd[u] * h[u]
  }
  console.log(`[${tag}] pred=${pred.toPrecision(18)}`)
  return pred
}

run('orig')
const orig = Wx[0]
Wx[0] = orig + 1e-5
run('pert')
Wx[0] = orig

// Also: print X values in full precision
console.log('X[0] (float32 of sin(1)):', X[0].toPrecision(18))
console.log('Wx[0]:', orig.toPrecision(18))
console.log('product Wx[0]*X[0]:', (orig * X[0]).toPrecision(18))
console.log('pert product:', ((orig + 1e-5) * X[0]).toPrecision(18))
console.log('product delta:', ((orig + 1e-5) * X[0] - orig * X[0]).toExponential(6))
