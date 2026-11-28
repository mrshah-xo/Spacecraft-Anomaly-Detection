/**
 * Multi-h convergence: does the numerical derivative converge to analytical?
 * Run: bun scripts/converge.ts
 */
import { LstmPredictor } from '../src/lib/anomaly/lstm'

const T = parseInt(process.argv[2] ?? '8', 10)
const F = 2
const U = 4

const X = new Float32Array(T * F)
for (let t = 0; t < T; t++) {
  X[t * F] = Math.sin(t + 1)
  X[t * F + 1] = 0.5 * (t % 2)
}
const y0 = 0.3 + 0.1 * T

const model = new LstmPredictor({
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
const m = model as unknown as {
  forward: (X: Float32Array, o: number, F: number, tr: boolean) => number
  backward: (X: Float32Array, o: number, F: number, err: number) => void
  pWx: { g: Float64Array }[]
  pWh: { g: Float64Array }[]
  pWd: { g: Float64Array }[]
}
void m.forward(X, 0, F, true)
const pred0 = model.predict(X, F, 1)
const err = pred0[0] - y0
m.backward(X, 0, F, err)

function lossOf(): number {
  const p = model.predict(X, F, 1)
  const e = p[0] - y0
  return 0.5 * e * e
}

// pick a few Wh indices with a range of gradient magnitudes
const Wh = model['Wh'][0] as Float64Array
const gWh = m.pWh[0].g
const idxs: number[] = []
for (let i = 0; i < gWh.length; i += Math.max(1, Math.floor(gWh.length / 40))) idxs.push(i)

for (const h of [1e-4, 1e-6]) {
  let worst = 0
  let worstTxt = ''
  let sumAbsDiff = 0
  let sumAbsRef = 0
  for (const i of idxs) {
    const orig = Wh[i]
    Wh[i] = orig + h
    const l1 = lossOf()
    Wh[i] = orig - h
    const l2 = lossOf()
    Wh[i] = orig
    const num = (l1 - l2) / (2 * h)
    const ana = gWh[i]
    const rel = Math.abs(num - ana) / Math.max(1e-9, Math.abs(num) + Math.abs(ana))
    sumAbsDiff += Math.abs(num - ana)
    sumAbsRef += Math.abs(ana)
    if (rel > worst) {
      worst = rel
      worstTxt = `Wh[${i}] num=${num.toExponential(3)} ana=${ana.toExponential(3)}`
    }
  }
  console.log(
    `h=${h.toExponential(0)}: worst rel=${worst.toExponential(2)} | total rel dev=${(sumAbsDiff / sumAbsRef).toExponential(2)} | ${worstTxt}`,
  )
}
