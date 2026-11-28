/**
 * Is Wx[0] actually read by the forward pass?
 * Run: bun scripts/aliascheck.ts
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

console.log('identity check: this.Wx[0] === model["Wx"][0]:', model['Wx'][0] === (model as unknown as { Wx: Float64Array[] }).Wx[0])

const p0 = model.predict(X, F, 1)[0]
console.log('pred original:', p0.toPrecision(18))

const Wx = (model as unknown as { Wx: Float64Array[] }).Wx[0]
for (const [label, delta] of [
  ['+1e-5', 1e-5],
  ['+1e-2', 1e-2],
  ['+0.5', 0.5],
  ['+5.0', 5.0],
] as const) {
  const orig = Wx[0]
  Wx[0] = orig + delta
  const p = model.predict(X, F, 1)[0]
  Wx[0] = orig
  console.log(`Wx[0] ${label}: pred=${p.toPrecision(18)}  delta=${(p - p0).toExponential(6)}`)
}
// also perturb Wx[1] (i-gate unit 0, feature 1)
for (const delta of [1e-5, 0.5]) {
  const orig = Wx[1]
  Wx[1] = orig + delta
  const p = model.predict(X, F, 1)[0]
  Wx[1] = orig
  console.log(`Wx[1] +${delta}: pred=${p.toPrecision(18)}  delta=${(p - p0).toExponential(6)}`)
}
