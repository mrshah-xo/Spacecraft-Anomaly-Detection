/**
 * Mutation visibility test: perturb BEFORE first predict vs AFTER.
 * Run: bun scripts/mutcheck.ts
 */
import { LstmPredictor } from './lstm-debug'

const T = 6
const F = 2
const U = 4

const X = new Float32Array(T * F)
for (let t = 0; t < T; t++) {
  X[t * F] = Math.sin(t + 1)
  X[t * F + 1] = 0.5 * (t % 2)
}

function make(): LstmPredictor {
  return new LstmPredictor({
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
}

;(globalThis as { dbg?: boolean }).dbg = true
const m1 = make()
m1.setup(F)
const m2 = make()
m2.setup(F)
// perturb m2 BEFORE any predict call
;(m2 as unknown as { Wx: Float64Array[] }).Wx[0][0] += 1e-5

const p1 = m1.predict(X, F, 1)[0]
const p2 = m2.predict(X, F, 1)[0]
console.log('p1 (orig)     :', p1.toPrecision(18))
console.log('p2 (perturbed):', p2.toPrecision(18))
console.log('delta:', (p2 - p1).toExponential(6))

// now mutate m1 AFTER it has been predicted once
const Wx1 = (m1 as unknown as { Wx: Float64Array[] }).Wx[0]
Wx1[0] += 1e-5
const p1b = m1.predict(X, F, 1)[0]
console.log('p1b (mutated after 1st call):', p1b.toPrecision(18))
console.log('p1b - p1:', (p1b - p1).toExponential(6), '(expected same as p2-p1)')
console.log('p1b === p2?', p1b === p2)
