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
const model = new mod.LstmPredictor({ windowLength: T, units: U, layers: 1, dropout: 0, epochs: 0, batchSize: 1, learningRate: 0, patience: 3, seed: 7 })
model.setup(F)
const g = globalThis as { hPerturb?: (t: number, u: number) => number; zPerturb?: (t: number, j: number) => number; dbgB?: boolean; captured?: { t: number; l: number; dh: number[] }; capturedGate?: { t: number; l: number; gates: number[] } }
g.dbg = false
function lossOf(): number {
  const p = model.predict(X, F, 1)
  const e = p[0] - y0
  return 0.5 * e * e
}
// TRUE dL/dz^j_t via z injection (need hook in forward: after z computed, before gates)
console.log('=== TRUE dL/dz^j at t=1 (numerical via z injection) ===')
const trueDz: number[][] = []
for (let j = 0; j < 4 * U; j++) {
  const d = 1e-6
  g.zPerturb = (tt, jj) => (tt === 1 && jj === j ? d : 0)
  const l1 = lossOf()
  g.zPerturb = (tt, jj) => (tt === 1 && jj === j ? -d : 0)
  const l2 = lossOf()
  g.zPerturb = undefined
  trueDz.push([(l1 - l2) / (2 * d)])
}
console.log(JSON.stringify(trueDz.map((v) => v[0].toExponential(3))))
// TRUE dh_0 = sum_j trueDz[j] * Wh[j*U+u]
const Wh = (model as unknown as { Wh: Float64Array[] }).Wh[0]
const trueDh0 = new Array(U).fill(0)
for (let u = 0; u < U; u++) {
  for (let j = 0; j < 4 * U; j++) trueDh0[u] += trueDz[j][0] * Wh[j * U + u]
}
console.log('TRUE dh_0 (from z-grads):', trueDh0.map((v) => v.toExponential(3)).join(', '))
// analytical: capture dh at read time t=0,l=0 and dgate at t=1,l=0
void (model as unknown as { forward: (X: Float32Array, o: number, F: number, tr: boolean) => number })['forward'](X, 0, F, true)
const pred0 = model.predict(X, F, 1)
const err = pred0[0] - y0
g.dbgB = true
g.captured = { t: 0, l: 0, dh: [] }
g.capturedGate = { t: 1, l: 0, gates: [] }
;(model as unknown as { backward: (X: Float32Array, o: number, F: number, err: number) => void })['backward'](X, 0, F, err)
g.dbgB = false
console.log('MY dh at (t=0,l=0) read:', g.captured.dh.map((v) => v.toExponential(3)).join(', '))
console.log('MY dgate at (t=1,l=0):  ', g.capturedGate.gates.map((v) => v.toExponential(3)).join(', '))
// my dh_0 via my dgate_1 and Wh:
const myDh0 = new Array(U).fill(0)
for (let u = 0; u < U; u++) {
  for (let j = 0; j < 4 * U; j++) myDh0[u] += g.capturedGate.gates[j] * Wh[j * U + u]
}
console.log('dh_0 recomputed from MY dgate_1:', myDh0.map((v) => v.toExponential(3)).join(', '))
