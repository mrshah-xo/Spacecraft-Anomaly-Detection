/**
 * Isolated gradient checks: K=1 (time only) vs K=2 (time + cross-layer).
 * Run: bun scripts/gradcheck2.ts
 */
import { LstmPredictor } from '../src/lib/anomaly/lstm'

function gradCheck(K: number, T: number, U: number, F: number) {
  const X = new Float32Array(T * F)
  const y = new Float32Array(1)
  for (let t = 0; t < T; t++) {
    X[t * F] = Math.sin(t + 1)
    X[t * F + 1] = 0.5 * (t % 2)
  }
  y[0] = Math.sin(T) + 0.2

  const model = new LstmPredictor({
    windowLength: T,
    units: U,
    layers: K,
    dropout: 0,
    epochs: 0,
    batchSize: 1,
    learningRate: 0,
    patience: 3,
    seed: 123,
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
  const err = pred0[0] - y[0]
  m.backward(X, 0, F, err)

  const lossOf = () => {
    const p = model.predict(X, F, 1)
    const e = p[0] - y[0]
    return 0.5 * e * e
  }
  const h = 1e-6
  let worst = 0
  let worstName = ''
  const pairs: Array<[string, Float64Array, Float64Array]> = [
    ['Wd', model['Wd'], m.pWd.g],
    ['b0', model['b'][0], (model as unknown as { pb: { g: Float64Array }[] }).pb[0].g],
  ]
  for (let l = 0; l < K; l++) {
    pairs.push([`Wx${l}`, model['Wx'][l], m.pWx[l].g])
    pairs.push([`Wh${l}`, model['Wh'][l], m.pWh[l].g])
  }
  for (const [name, arr, g] of pairs) {
    const step = Math.max(1, Math.floor(arr.length / 6))
    for (let i = 0; i < arr.length; i += step) {
      const orig = arr[i]
      arr[i] = orig + h
      const l1 = lossOf()
      arr[i] = orig - h
      const l2 = lossOf()
      arr[i] = orig
      const num = (l1 - l2) / (2 * h)
      const ana = g[i]
      const denom = Math.max(1e-9, Math.abs(num) + Math.abs(ana))
      const rel = Math.abs(num - ana) / denom
      if (rel > worst) {
        worst = rel
        worstName = `${name}[${i}] ana=${ana.toExponential(3)} num=${num.toExponential(3)}`
      }
    }
  }
  console.log(
    `K=${K} T=${T} U=${U} F=${F}: worst rel=${worst.toExponential(2)} ${worst < 5e-3 ? 'PASS' : 'FAIL'}`,
  )
  if (worst >= 5e-3) console.log('   worst at:', worstName)
}

gradCheck(1, 6, 4, 2)
gradCheck(2, 6, 4, 2)
gradCheck(1, 10, 6, 3)
gradCheck(2, 10, 6, 3)
