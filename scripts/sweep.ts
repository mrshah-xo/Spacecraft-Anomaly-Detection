/**
 * Comprehensive delta-sweep: injection-based derivatives vs analytical.
 * Run: bun scripts/sweep.ts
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

const mod = require('./lstm-debug') as typeof import('./lstm-debug')
const model = new mod.LstmPredictor({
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
model.setup(F)
const g = globalThis as {
  hPerturb?: (t: number, u: number) => number
  zPerturb?: (t: number, j: number) => number
  dbg?: boolean
  dbgB?: boolean
}
g.dbg = false

const pred0 = model.predict(X, F, 1)[0]
const err = pred0 - y0
const Wd = (model as unknown as { Wd: Float64Array }).Wd
console.log('pred0 =', pred0.toPrecision(18), ' err =', err.toPrecision(18))
console.log('Wd =', Array.from(Wd).map((v) => v.toPrecision(10)).join(', '))
console.log('Wd*err (analytical dh_1) =', Array.from(Wd).map((v) => (v * err).toExponential(4)).join(', '))

function lossOf(): number {
  const p = model.predict(X, F, 1)
  const e = p[0] - y0
  return 0.5 * e * e
}

for (const d of [1e-3, 1e-4, 1e-5]) {
  // dL/dh_0 via state injection
  const dh0: number[] = []
  for (let u = 0; u < U; u++) {
    g.hPerturb = (tt, uu) => (tt === 0 && uu === u ? d : 0)
    const l1 = lossOf()
    g.hPerturb = (tt, uu) => (tt === 0 && uu === u ? -d : 0)
    const l2 = lossOf()
    g.hPerturb = undefined
    dh0.push((l1 - l2) / (2 * d))
  }
  // dL/dz^o at t=1 via z injection (o-gate = j in [8,12))
  const dzO: number[] = []
  for (let j = 8; j < 12; j++) {
    g.zPerturb = (tt, jj) => (tt === 1 && jj === j ? d : 0)
    const l1 = lossOf()
    g.zPerturb = (tt, jj) => (tt === 1 && jj === j ? -d : 0)
    const l2 = lossOf()
    g.zPerturb = undefined
    dzO.push((l1 - l2) / (2 * d))
  }
  console.log(`delta=${d.toExponential(0)}: dL/dh_0 = [${dh0.map((v) => v.toExponential(4)).join(', ')}]  dL/dz^o_1 = [${dzO.map((v) => v.toExponential(4)).join(', ')}]`)
}

// analytical capture
void (model as unknown as { forward: (X: Float32Array, o: number, F: number, tr: boolean) => number })[
  'forward'
](X, 0, F, true)
const p2 = model.predict(X, F, 1)
g.dbgB = true
;(globalThis as { captured?: { t: number; l: number; dh: number[] } }).captured = { t: 0, l: 0, dh: [] }
;(model as unknown as { backward: (X: Float32Array, o: number, F: number, err: number) => void })[
  'backward'
](X, 0, F, p2[0] - y0)
g.dbgB = false
const myDh = (globalThis as { captured?: { dh: number[] } }).captured!.dh
console.log('MY dh at (t=0) read:', myDh.map((v) => v.toExponential(4)).join(', '))
