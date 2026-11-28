/**
 * Reference BPTT (independent, straightforward implementation) vs my
 * implementation vs numerical finite differences. K=1 LSTM.
 * Run: bun scripts/refcheck.ts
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
const Wh = model['Wh'][0] as Float64Array
const b = model['b'][0] as Float64Array
const Wd = model['Wd'] as Float64Array
const bd = model['bd'] as number

const sig = (x: number) => (x >= 0 ? 1 / (1 + Math.exp(-x)) : Math.exp(x) / (1 + Math.exp(x)))

// ---- reference forward with full caches ----
const Z: Float64Array[] = []
const I: Float64Array[] = []
const Fg: Float64Array[] = []
const O: Float64Array[] = []
const G: Float64Array[] = []
const C: Float64Array[] = []
const H: Float64Array[] = []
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
  const ig = new Float64Array(U)
  const fg = new Float64Array(U)
  const og = new Float64Array(U)
  const gg = new Float64Array(U)
  const c = new Float64Array(U)
  const h = new Float64Array(U)
  for (let u = 0; u < U; u++) {
    ig[u] = sig(z[u])
    fg[u] = sig(z[U + u])
    og[u] = sig(z[2 * U + u])
    gg[u] = Math.tanh(z[3 * U + u])
    c[u] = fg[u] * cPrev[u] + ig[u] * gg[u]
    h[u] = og[u] * Math.tanh(c[u])
  }
  Z.push(z)
  I.push(ig)
  Fg.push(fg)
  O.push(og)
  G.push(gg)
  C.push(c)
  H.push(h)
  hPrev = h
  cPrev = c
}
let pred = bd
for (let u = 0; u < U; u++) pred += Wd[u] * H[T - 1][u]
const err = pred - y0

// ---- reference backward ----
const dWx = new Float64Array(Wx.length)
const dWh = new Float64Array(Wh.length)
const db = new Float64Array(b.length)
const dWd = new Float64Array(U)
let dbd = err
const dh = new Float64Array(U)
const dcAcc = new Float64Array(U) // dL/dc_t accumulated from the future
for (let u = 0; u < U; u++) {
  dWd[u] += err * H[T - 1][u]
  dh[u] = Wd[u] * err
}
for (let t = T - 1; t >= 0; t--) {
  const dg = new Float64Array(4 * U)
  const dhNext = new Float64Array(U)
  for (let u = 0; u < U; u++) {
    const tc = Math.tanh(C[t][u])
    const doG = dh[u] * tc
    const dc = dh[u] * O[t][u] * (1 - tc * tc) + dcAcc[u]
    const cPrevV = t > 0 ? C[t - 1][u] : 0
    dg[u] = dc * G[t][u] * I[t][u] * (1 - I[t][u])
    dg[U + u] = dc * cPrevV * Fg[t][u] * (1 - Fg[t][u])
    dg[2 * U + u] = doG
    dg[3 * U + u] = dc * I[t][u] * (1 - G[t][u] * G[t][u])
    dcAcc[u] = dc * Fg[t][u]
  }
  for (let j = 0; j < 4 * U; j++) {
    db[j] += dg[j]
    for (let f = 0; f < F; f++) dWx[j * F + f] += dg[j] * X[t * F + f]
    for (let u2 = 0; u2 < U; u2++) {
      const hv = t > 0 ? H[t - 1][u2] : 0
      dWh[j * U + u2] += dg[j] * hv
      dhNext[u2] += Wh[j * U + u2] * dg[j]
    }
  }
  dh.set(dhNext)
}

// ---- my implementation's gradients ----
const m = model as unknown as {
  forward: (X: Float32Array, o: number, F: number, tr: boolean) => number
  backward: (X: Float32Array, o: number, F: number, err: number) => void
  pWx: { g: Float64Array }[]
  pWh: { g: Float64Array }[]
  pb: { g: Float64Array }[]
  pWd: { g: Float64Array }[]
  pbd: { g: Float64Array }[]
}
void m.forward(X, 0, F, true)
m.backward(X, 0, F, err)

// ---- numerical ----
function lossOf(): number {
  const p = model.predict(X, F, 1)
  const e = p[0] - y0
  return 0.5 * e * e
}
const h = 1e-5
const rows: Array<[string, Float64Array, Float64Array, Float64Array]> = [
  ['Wd', Wd, dWd, m.pWd.g],
  ['b', b, db, m.pb[0].g],
  ['Wx', Wx, dWx, m.pWx[0].g],
  ['Wh', Wh, dWh, m.pWh[0].g],
]
let worstAna = 0
let worstNum = 0
let worstWho = ''
for (const [name, arr, refG, myG] of rows) {
  const step = Math.max(1, Math.floor(arr.length / 8))
  for (let i = 0; i < arr.length; i += step) {
    const orig = arr[i]
    arr[i] = orig + h
    const l1 = lossOf()
    arr[i] = orig - h
    const l2 = lossOf()
    arr[i] = orig
    const num = (l1 - l2) / (2 * h)
    const relR = Math.abs(num - refG[i]) / Math.max(1e-9, Math.abs(num) + Math.abs(refG[i]))
    const relM = Math.abs(num - myG[i]) / Math.max(1e-9, Math.abs(num) + Math.abs(myG[i]))
    if (relR > worstAna) {
      worstAna = relR
      worstWho = `${name}[${i}] ref=${refG[i].toExponential(3)} num=${num.toExponential(3)}`
    }
    if (relM > worstNum) worstNum = relM
    if (i < 64 || relR > 5e-3 || relM > 5e-3) {
      console.log(
        `${name}[${i}]: num=${num.toExponential(4)} ref=${refG[i].toExponential(4)} mine=${myG[i].toExponential(4)}  relRef=${relR.toExponential(1)} relMine=${relM.toExponential(1)}`,
      )
    }
  }
}
console.log('worst ref-vs-num:', worstAna.toExponential(2), '| worst mine-vs-num:', worstNum.toExponential(2))
if (worstWho) console.log('worst ref at:', worstWho)
