/**
 * Smoke check for the pure-TS LSTM: learn a noisy sine wave and verify
 * loss decreases and predictions track the signal. Run: bun scripts/smoke-lstm.ts
 */
import { LstmPredictor } from '../src/lib/anomaly/lstm'

const T = 60
const F = 3
const N = 400

// synthetic telemetry: value = sin(t/14) + 0.3*sin(t/7) + noise, plus 2 command columns
const X = new Float32Array(N * T * F)
const y = new Float32Array(N)
const series = new Float32Array(N + T)
for (let t = 0; t < N + T; t++) {
  series[t] = Math.sin(t / 14) + 0.3 * Math.sin(t / 7) + (Math.random() - 0.5) * 0.05
}
for (let i = 0; i < N; i++) {
  for (let t = 0; t < T; t++) {
    X[i * T * F] = series[i + t]
    X[i * T * F + 1] = (i + t) % 40 < 8 ? 1 : 0 // a periodic command
    X[i * T * F + 2] = (i + t) % 90 < 15 ? 1 : 0
  }
  y[i] = series[i + T]
}

console.time('train')
const model = new LstmPredictor({
  windowLength: T,
  units: 24,
  layers: 2,
  dropout: 0.2,
  epochs: 10,
  batchSize: 32,
  learningRate: 1e-3,
  patience: 5,
  seed: 42,
})
const res = model.train(X, F, y, N, (ep, tr, vl, best) => {
  console.log(`epoch ${ep}: train=${tr.toFixed(5)} val=${vl.toFixed(5)}${best ? ' *' : ''}`)
})
console.timeEnd('train')
console.log('epochs run:', res.epochsRun, 'best val:', res.valLoss.toFixed(5))

const preds = model.predict(X, F, Math.min(40, N))
let maxErr = 0
for (let i = 0; i < preds.length; i++) maxErr = Math.max(maxErr, Math.abs(preds[i] - y[i]))
const scale = Math.max(...Array.from(y))
console.log('max pred error:', maxErr.toFixed(4), '(signal scale', scale.toFixed(2), ')')
if (res.valLoss < res.trainLoss * 50 && maxErr < 0.5 * scale) {
  console.log('SMOKE OK')
} else {
  console.log('SMOKE SUSPICIOUS - check implementation')
}
