/**
 * A compact, dependency-free LSTM (stacked layers + dense head) implemented in
 * pure TypeScript with full backpropagation through time, Adam, inverted
 * dropout and early stopping.
 *
 * Model (matches the NASA JPL Telemanom paper settings):
 *   LSTM(units, return_sequences) -> dropout -> LSTM(units) -> dropout -> Dense(1)
 * It consumes a window of the last L steps of ALL columns (telemetry + commands)
 * and predicts the NEXT telemetry value.
 */

import { mulberry32 } from './math.ts'

export interface LstmConfig {
  windowLength: number
  units: number
  layers: number
  dropout: number
  epochs: number
  batchSize: number
  learningRate: number
  patience: number
  seed: number
}

function sigmoid(x: number): number {
  if (x >= 0) return 1 / (1 + Math.exp(-x))
  const e = Math.exp(x)
  return e / (1 + e)
}

interface ParamBlock {
  w: Float64Array
  g: Float64Array
  m: Float64Array
  v: Float64Array
}

export class LstmPredictor {
  readonly T: number
  readonly U: number
  readonly K: number
  private readonly dropout: number
  private readonly lr: number
  private readonly batchSize: number
  private readonly epochs: number
  private readonly patience: number
  private rng: () => number

  // parameters
  private Wx: Float64Array[] = [] // [4U * inDim]
  private Wh: Float64Array[] = [] // [4U * U]
  private b: Float64Array[] = [] // [4U]
  private Wd!: Float64Array // [U]
  private bd = 0

  // gradients / adam state
  private pWx: ParamBlock[] = []
  private pWh: ParamBlock[] = []
  private pb: ParamBlock[] = []
  private pWd!: ParamBlock
  private pbd!: ParamBlock
  private adamT = 0

  // caches (per sample)
  private hC: Float64Array[] = []
  private cC: Float64Array[] = []
  private masks: Float32Array[] = []
  private hPrevScratch: Float64Array[] = []
  private cPrevScratch: Float64Array[] = []

  // scratch
  private z!: Float64Array
  private xBuf!: Float64Array
  private hPrevB!: Float64Array
  private dgate!: Float64Array
  private gx!: Float64Array
  private denseDh!: Float64Array
  private dhBuf: Float64Array[] = []
  private dhFuture: Float64Array[] = []
  private dcFuture: Float64Array[] = []

  // weight snapshot for early stopping (restore best)
  private snap: Float64Array[] = []

  constructor(cfg: LstmConfig) {
    this.T = cfg.windowLength
    this.U = cfg.units
    this.K = cfg.layers
    this.dropout = cfg.dropout
    this.lr = cfg.learningRate
    this.batchSize = cfg.batchSize
    this.epochs = cfg.epochs
    this.patience = cfg.patience
    this.rng = mulberry32(cfg.seed)
    this.initScratch()
  }

  /**
   * Initialize parameters for a given input feature count.
   * Must be called before train/predict.
   */
  setup(F: number) {
    const U = this.U
    const rnd = this.rng
    this.Wx = []
    this.Wh = []
    this.b = []
    this.pWx = []
    this.pWh = []
    this.pb = []
    for (let l = 0; l < this.K; l++) {
      const inDim = l === 0 ? F : U
      const limX = Math.sqrt(6 / (inDim + 4 * U))
      const wx = new Float64Array(4 * U * inDim)
      for (let i = 0; i < wx.length; i++) wx[i] = (rnd() * 2 - 1) * limX
      const limH = Math.sqrt(6 / (U + 4 * U))
      const wh = new Float64Array(4 * U * U)
      for (let i = 0; i < wh.length; i++) wh[i] = (rnd() * 2 - 1) * limH
      const bb = new Float64Array(4 * U)
      // forget-gate bias = 1 helps early training
      for (let u = 0; u < U; u++) bb[U + u] = 1.0
      this.Wx.push(wx)
      this.Wh.push(wh)
      this.b.push(bb)
      this.pWx.push({ w: wx, g: new Float64Array(wx.length), m: new Float64Array(wx.length), v: new Float64Array(wx.length) })
      this.pWh.push({ w: wh, g: new Float64Array(wh.length), m: new Float64Array(wh.length), v: new Float64Array(wh.length) })
      this.pb.push({ w: bb, g: new Float64Array(bb.length), m: new Float64Array(bb.length), v: new Float64Array(bb.length) })
    }
    const limD = Math.sqrt(6 / (U + 1))
    this.Wd = new Float64Array(U)
    for (let u = 0; u < U; u++) this.Wd[u] = (rnd() * 2 - 1) * limD
    this.pWd = { w: this.Wd, g: new Float64Array(U), m: new Float64Array(U), v: new Float64Array(U) }
    this.pbd = { w: new Float64Array([this.bd]), g: new Float64Array(1), m: new Float64Array(1), v: new Float64Array(1) }
  }

  private initScratch() {
    const U = this.U
    const T = this.T
    this.hC = []
    this.cC = []
    this.masks = []
    this.hPrevScratch = []
    this.cPrevScratch = []
    for (let l = 0; l < this.K; l++) {
      this.hC.push(new Float64Array(T * U))
      this.cC.push(new Float64Array(T * U))
      // masks default to 1 so backward pass works when dropout is disabled
      const m = new Float32Array(T * U)
      m.fill(1)
      this.masks.push(m)
      this.hPrevScratch.push(new Float64Array(U))
      this.cPrevScratch.push(new Float64Array(U))
      this.dhBuf.push(new Float64Array(U))
      this.dhFuture.push(new Float64Array(U))
      this.dcFuture.push(new Float64Array(U))
    }
    this.z = new Float64Array(4 * U)
    this.dgate = new Float64Array(4 * U)
    this.denseDh = new Float64Array(U)
    this.xBuf = new Float64Array(U)
    this.hPrevB = new Float64Array(U)
    this.gx = new Float64Array(U)
  }

  /** Forward pass over one sample window starting at xOff (row-major X: [N, T, F]). */
  private forward(X: Float32Array, xOff: number, F: number, training: boolean): number {
    const { T, U, K, z } = this
    let hIn: Float64Array | null = null
    let hInMasks: Float32Array | null = null
    for (let l = 0; l < K; l++) {
      const inDim = l === 0 ? F : U
      const Wx = this.Wx[l]
      const Wh = this.Wh[l]
      const b = this.b[l]
      const hC = this.hC[l]
      const cC = this.cC[l]
      const masks = training && this.dropout > 0 ? this.masks[l] : null
      const hPrev = this.hPrevScratch[l]
      const cPrev = this.cPrevScratch[l]
      hPrev.fill(0)
      cPrev.fill(0)
      for (let t = 0; t < T; t++) {
        // z = b + Wx * x_t + Wh * h_{t-1}
        for (let j = 0; j < 4 * U; j++) z[j] = b[j]
        if (l === 0) {
          const xb = xOff + t * F
          for (let j = 0; j < 4 * U; j++) {
            const wBase = j * inDim
            let s = 0
            for (let f = 0; f < F; f++) s += Wx[wBase + f] * X[xb + f]
            z[j] += s
          }
        } else {
          const srcBase = t * U
          for (let f = 0; f < U; f++) {
            this.xBuf[f] = hIn![srcBase + f] * (hInMasks ? hInMasks[srcBase + f] : 1)
          }
          for (let j = 0; j < 4 * U; j++) {
            const wBase = j * inDim
            let s = 0
            for (let f = 0; f < U; f++) s += Wx[wBase + f] * this.xBuf[f]
            z[j] += s
          }
        }
        for (let j = 0; j < 4 * U; j++) {
          const wBase = j * U
          let s = 0
          for (let u = 0; u < U; u++) s += Wh[wBase + u] * hPrev[u]
          z[j] += s
        }
        // gates
        const hBase = t * U
        for (let u = 0; u < U; u++) {
          const ig = sigmoid(z[u])
          const fg = sigmoid(z[U + u])
          const og = sigmoid(z[2 * U + u])
          const gg = Math.tanh(z[3 * U + u])
          const c = fg * cPrev[u] + ig * gg
          const tc = Math.tanh(c)
          const h = og * tc
          cC[hBase + u] = c
          hC[hBase + u] = h
          cPrev[u] = c
          hPrev[u] = h
          if (masks) {
            masks[hBase + u] = this.rng() < this.dropout ? 0 : 1 / (1 - this.dropout)
          }
        }
      }
      hIn = hC
      hInMasks = masks
    }
    // dense head on the last timestep of the top layer
    const top = this.hC[K - 1]
    const topMasks = training && this.dropout > 0 ? this.masks[K - 1] : null
    const hBase = (T - 1) * U
    let out = this.bd
    for (let u = 0; u < U; u++) {
      const hv = topMasks ? top[hBase + u] * topMasks[hBase + u] : top[hBase + u]
      out += this.Wd[u] * hv
    }
    return out
  }

  /** Backprop through time for one sample; accumulates into gradient buffers. */
  private backward(X: Float32Array, xOff: number, F: number, err: number) {
    const { T, U, K, z, dgate } = this
    // dense grads
    const top = this.hC[K - 1]
    const topMasks = this.masks[K - 1]
    const lastBase = (T - 1) * U
    for (let u = 0; u < U; u++) {
      const mv = topMasks[lastBase + u]
      const hv = top[lastBase + u] * mv
      this.pWd.g[u] += err * hv
      this.denseDh[u] = this.Wd[u] * err * mv
    }
    this.pbd.g[0] += err

    for (let l = 0; l < K; l++) {
      this.dhFuture[l].fill(0)
      this.dcFuture[l].fill(0)
    }

    let fromAbove: Float64Array | null = null
    for (let t = T - 1; t >= 0; t--) {
      const hPrevBase = t > 0 ? (t - 1) * U : -1
      for (let l = K - 1; l >= 0; l--) {
        const inDim = l === 0 ? F : U
        const Wx = this.Wx[l]
        const Wh = this.Wh[l]
        const hC = this.hC[l]
        const cC = this.cC[l]
        const dh = this.dhBuf[l]
        if (l === K - 1 && t === T - 1) {
          for (let u = 0; u < U; u++) dh[u] = this.denseDh[u] + this.dhFuture[l][u]
        } else if (fromAbove !== null) {
          for (let u = 0; u < U; u++) dh[u] = fromAbove[u] + this.dhFuture[l][u]
        } else {
          for (let u = 0; u < U; u++) dh[u] = this.dhFuture[l][u]
        }

        // recompute gates at (l, t)
        for (let j = 0; j < 4 * U; j++) z[j] = this.b[l][j]
        if (l === 0) {
          const xb = xOff + t * F
          for (let j = 0; j < 4 * U; j++) {
            const wBase = j * inDim
            let s = 0
            for (let f = 0; f < F; f++) s += Wx[wBase + f] * X[xb + f]
            z[j] += s
          }
        } else {
          const maskIn = this.masks[l - 1]
          const srcBase = t * U
          for (let f = 0; f < U; f++) this.xBuf[f] = this.hC[l - 1][srcBase + f] * maskIn[srcBase + f]
          for (let j = 0; j < 4 * U; j++) {
            const wBase = j * inDim
            let s = 0
            for (let f = 0; f < U; f++) s += Wx[wBase + f] * this.xBuf[f]
            z[j] += s
          }
        }
        for (let u = 0; u < U; u++) {
          const hv = t > 0 ? hC[hPrevBase + u] : 0
          this.hPrevB[u] = hv
        }
        for (let j = 0; j < 4 * U; j++) {
          const wBase = j * U
          let s = 0
          for (let u = 0; u < U; u++) s += Wh[wBase + u] * this.hPrevB[u]
          z[j] += s
        }

        const dcf = this.dcFuture[l]
        const hBase = t * U
        const dhF = this.dhFuture[l]
        dhF.fill(0)
        const gx = this.gx
        gx.fill(0)
        const dWx = this.pWx[l].g
        const dWh = this.pWh[l].g
        const db = this.pb[l].g

        for (let u = 0; u < U; u++) {
          const ig = sigmoid(z[u])
          const fg = sigmoid(z[U + u])
          const og = sigmoid(z[2 * U + u])
          const gg = Math.tanh(z[3 * U + u])
          const c = cC[hBase + u]
          const tc = Math.tanh(c)
          const dhv = dh[u]
          const doG = dhv * tc
          const dc = dhv * og * (1 - tc * tc) + dcf[u]
          const cPrevV = t > 0 ? cC[hPrevBase + u] : 0
          dcf[u] = dc * fg
          dgate[u] = dc * gg * ig * (1 - ig) // dL/dz^i = dc * g_t * sigmoid'(z^i)
          dgate[U + u] = dc * cPrevV * fg * (1 - fg) // dL/dz^f = dc * c_{t-1} * sigmoid'(z^f)
          dgate[2 * U + u] = doG * og * (1 - og) // dL/dz^o = dh * tanh(c_t) * sigmoid'(z^o)
          dgate[3 * U + u] = dc * ig * (1 - gg * gg) // dL/dz^g = dc * i_t * tanh'(z^g)
        }

        for (let j = 0; j < 4 * U; j++) {
          const dj = dgate[j]
          db[j] += dj
          const wBaseX = j * inDim
          const wBaseH = j * U
          if (l === 0) {
            const xb = xOff + t * F
            for (let f = 0; f < F; f++) {
              dWx[wBaseX + f] += dj * X[xb + f]
            }
          } else {
            for (let f = 0; f < U; f++) {
              const xv = this.xBuf[f]
              dWx[wBaseX + f] += dj * xv
              gx[f] += Wx[wBaseX + f] * dj
            }
          }
          for (let u = 0; u < U; u++) {
            const hv = this.hPrevB[u]
            dWh[wBaseH + u] += dj * hv
            dhF[u] += Wh[wBaseH + u] * dj
          }
        }

        if (l > 0) {
          const below = this.dhBuf[l - 1]
          const maskBelow = this.masks[l - 1]
          const srcBase = t * U
          for (let f = 0; f < U; f++) below[f] = gx[f] * maskBelow[srcBase + f]
          fromAbove = below
        } else {
          fromAbove = null
        }
      }
    }
  }

  private snapshot() {
    this.snap = []
    for (const p of [...this.pWx, ...this.pWh, ...this.pb, this.pWd, this.pbd]) {
      this.snap.push(Float64Array.from(p.w))
    }
  }

  private restoreSnapshot() {
    if (this.snap.length === 0) return
    let i = 0
    for (const p of [...this.pWx, ...this.pWh, ...this.pb, this.pWd, this.pbd]) {
      p.w.set(this.snap[i])
      i++
    }
  }

  private adamStep(clipNorm = 5.0) {
    const blocks = [...this.pWx, ...this.pWh, ...this.pb, this.pWd, this.pbd]
    let sq = 0
    for (const p of blocks) {
      const g = p.g
      for (let i = 0; i < g.length; i++) sq += g[i] * g[i]
    }
    const norm = Math.sqrt(sq)
    const scale = norm > clipNorm ? clipNorm / norm : 1
    this.adamT++
    const b1 = 0.9
    const b2 = 0.999
    const eps = 1e-8
    const bc1 = 1 - Math.pow(b1, this.adamT)
    const bc2 = 1 - Math.pow(b2, this.adamT)
    for (const p of blocks) {
      const { w, g, m, v } = p
      for (let i = 0; i < w.length; i++) {
        const gi = g[i] * scale
        m[i] = b1 * m[i] + (1 - b1) * gi
        v[i] = b2 * v[i] + (1 - b2) * gi * gi
        w[i] -= (this.lr * (m[i] / bc1)) / (Math.sqrt(v[i] / bc2) + eps)
        g[i] = 0
      }
    }
    // keep the scalar dense bias in sync with its Adam-managed buffer
    this.bd = this.pbd.w[0]
  }

  /**
   * Train on windows X ([N, T, F] row-major) with targets y.
   * The LAST `valCount` windows (chronological tail) are used for
   * validation + early stopping, matching the guide.
   */
  train(
    X: Float32Array,
    F: number,
    y: Float32Array,
    n: number,
    onEpoch?: (epoch: number, trainLoss: number, valLoss: number, best: boolean) => void,
  ): { epochsRun: number; trainLoss: number; valLoss: number } {
    this.setup(F)
    const T = this.T
    let valCount = Math.round(n * 0.1)
    valCount = Math.max(8, Math.min(200, valCount))
    if (n - valCount < this.batchSize) valCount = Math.max(0, n - this.batchSize)
    const trainEnd = n - valCount

    const trainIdx = new Int32Array(trainEnd)
    for (let i = 0; i < trainEnd; i++) trainIdx[i] = i

    let best = Infinity
    let patience = 0
    let epochsRun = 0
    let lastTrain = 0
    let lastVal = 0

    for (let epoch = 1; epoch <= this.epochs; epoch++) {
      // shuffle training windows (seeded RNG)
      for (let i = trainEnd - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1))
        const tmp = trainIdx[i]
        trainIdx[i] = trainIdx[j]
        trainIdx[j] = tmp
      }
      let lossSum = 0
      let lossN = 0
      for (let bs = 0; bs < trainEnd; bs += this.batchSize) {
        const be = Math.min(trainEnd, bs + this.batchSize)
        for (let k = bs; k < be; k++) {
          const i = trainIdx[k]
          const xOff = i * T * F
          const pred = this.forward(X, xOff, F, true)
          const err = pred - y[i]
          lossSum += err * err
          lossN++
          this.backward(X, xOff, F, err)
        }
        this.adamStep()
      }
      lastTrain = lossN > 0 ? lossSum / lossN : 0

      let valSum = 0
      if (valCount > 0) {
        for (let i = trainEnd; i < n; i++) {
          const pred = this.forward(X, i * T * F, F, false)
          const err = pred - y[i]
          valSum += err * err
        }
        lastVal = valSum / valCount
      } else {
        lastVal = lastTrain
      }

      epochsRun = epoch
      let improved = false
      if (lastVal < best - 1e-6) {
        best = lastVal
        this.snapshot()
        patience = 0
        improved = true
      } else {
        patience++
      }
      onEpoch?.(epoch, lastTrain, lastVal, improved)
      if (patience >= this.patience) break
    }
    this.restoreSnapshot()
    return { epochsRun, trainLoss: lastTrain, valLoss: best === Infinity ? lastVal : best }
  }

  /** Predict the next telemetry value for each window in X ([N, T, F] row-major). */
  predict(X: Float32Array, F: number, n: number): Float64Array {
    const out = new Float64Array(n)
    const T = this.T
    for (let i = 0; i < n; i++) {
      out[i] = this.forward(X, i * T * F, F, false)
    }
    return out
  }
}
