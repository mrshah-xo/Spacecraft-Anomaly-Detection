/**
 * Raw precision experiment: perturb weights and print full-precision losses.
 * Run: bun scripts/rawcheck.ts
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
const Wx = model['Wx'][0] as Float64Array

function predOf(): number {
  return model.predict(X, F, 1)[0]
}
function lossOf(): number {
  const e = predOf() - y0
  return 0.5 * e * e
}

for (const idx of [0, 4, 8, 20]) {
  const orig = Wx[idx]
  console.log(`--- Wx[${idx}] orig=${orig}`)
  Wx[idx] = orig + 1e-5
  const l1 = lossOf()
  const p1 = predOf()
  Wx[idx] = orig - 1e-5
  const l2 = lossOf()
  const p2 = predOf()
  Wx[idx] = orig
  console.log(`  pred(+h)=${p1.toPrecision(18)}`)
  console.log(`  pred(-h)=${p2.toPrecision(18)}`)
  console.log(`  pred delta = ${(p1 - p2).toExponential(6)}`)
  console.log(`  l1=${l1.toPrecision(18)}  l2=${l2.toPrecision(18)}  l1-l2=${(l1 - l2).toExponential(6)}`)
  console.log(`  num derivative = ${((l1 - l2) / 2e-5).toExponential(6)}`)
}
