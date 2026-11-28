/**
 * Measure the TRUE dL/dh_t numerically via state perturbation,
 * and compare with the dhFuture values produced by backward.
 * Run: bun scripts/dhcheck.ts
 */
import './lstm-debug.ts'

const T = 2
const F = 2
const U = 4

const X = new Float32Array(T * F)
for (let t = 0; t < T; t++) {
  X[t * F] = Math.sin(t + 1)
  X[t * F + 1] = 0.5 * (t % 2)
}
const y0 = 0.3 + 0.1 * T

function make(): InstanceType<typeof import('./lstm-debug').LstmPredictor> {
  const mod = require('./lstm-debug') as typeof import('./lstm-debug')
  return new mod.LstmPredictor({
    windowLength: T,
    units: U,
    layers: 1,
    dropout: 0,
    epochs: 0,
    batchSize: 1,
    learningRate: 0,
    patience: 3,
    seed: 7,
  })
}

const model = make()
model.setup(F)
const g = globalThis as { hPerturb?: (t: number, u: number) => number; dbg?: boolean }
g.dbg = false

function lossOf(): number {
  const p = model.predict(X, F, 1)
  const e = p[0] - y0
  return 0.5 * e * e
}

// TRUE dL/dh_t via state perturbation
console.log('=== TRUE dL/dh_t (numerical via state injection) ===')
const trueDh: number[][] = []
for (let t = 0; t < T; t++) {
  const row: number[] = []
  for (let u = 0; u < U; u++) {
    const d = 1e-6
    g.hPerturb = (tt, uu) => (tt === t && uu === u ? d : 0)
    const l1 = lossOf()
    g.hPerturb = (tt, uu) => (tt === t && uu === u ? -d : 0)
    const l2 = lossOf()
    g.hPerturb = undefined
    row.push((l1 - l2) / (2 * d))
  }
  trueDh.push(row)
  console.log(`t=${t}: [${row.map((v) => v.toExponential(3)).join(', ')}]`)
}

// analytical dhFuture from backward
void (model as unknown as { forward: (X: Float32Array, o: number, F: number, tr: boolean) => number })[
  'forward'
](X, 0, F, true)
const pred0 = model.predict(X, F, 1)
const err = pred0[0] - y0
;(model as unknown as { backward: (X: Float32Array, o: number, F: number, err: number) => void })[
  'backward'
](X, 0, F, err)
const dhFuture = (model as unknown as { dhFuture: Float64Array[] }).dhFuture[0]
console.log('=== dhFuture[0] after backward (analytical wrt h_0) ===')
console.log(`t=0: [${Array.from(dhFuture).map((v) => v.toExponential(3)).join(', ')}]`)
