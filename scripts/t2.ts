/**
 * T=2 detailed analysis: analytical vs numerical per gate block.
 * Run: bun scripts/t2.ts
 */
import { LstmPredictor } from '../src/lib/anomaly/lstm'

const T = 2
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
  pb: { g: Float64Array }[]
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
const h = 1e-7
const gateNames = ['i', 'f', 'o', 'g']

function checkArr(name: string, arr: Float64Array, g: Float64Array, stride: number) {
  for (let i = 0; i < arr.length; i += stride) {
    const orig = arr[i]
    arr[i] = orig + h
    const l1 = lossOf()
    arr[i] = orig - h
    const l2 = lossOf()
    arr[i] = orig
    const num = (l1 - l2) / (2 * h)
    const ana = g[i]
    const rel = Math.abs(num - ana) / Math.max(1e-9, Math.abs(num) + Math.abs(ana))
    const j = stride === 1 ? i : Math.floor(i / stride)
    console.log(
      `${name}[${i}] (gate ${gateNames[Math.min(3, Math.floor(j / U))]}) ana=${ana.toExponential(3)} num=${num.toExponential(3)} rel=${rel.toExponential(1)}${rel > 5e-3 ? '  <<< MISMATCH' : ''}`,
    )
  }
}

console.log('=== biases b (all 16, stride 1) ===')
checkArr('b', model['b'][0] as Float64Array, m.pb[0].g, 1)
console.log('=== Wx (stride 4) ===')
checkArr('Wx', model['Wx'][0] as Float64Array, m.pWx[0].g, 4)
console.log('=== Wd ===')
checkArr('Wd', model['Wd'] as Float64Array, m.pWd.g, 1)
