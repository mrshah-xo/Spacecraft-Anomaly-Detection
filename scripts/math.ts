/**
 * Detection math shared by the z-score baseline and the LSTM pipeline.
 * All formulas follow the NASA JPL Telemanom paper (Hundman et al., 2018)
 * and the implementation guide:
 *  - EWMA smoothing (pandas ewm(span).mean(), adjust=True)
 *  - nonparametric dynamic threshold scanned over z in [2.5, 10]
 *  - sequence pruning with a 13% peak-drop rule
 *  - event-level (sequence-level) scoring: an anomaly counts as found
 *    if ANY flagged sequence overlaps it.
 */

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function mean(v: ArrayLike<number>): number {
  let s = 0
  for (let i = 0; i < v.length; i++) s += v[i]
  return v.length ? s / v.length : 0
}

export function meanStd(v: ArrayLike<number>): { mean: number; std: number } {
  const m = mean(v)
  let s = 0
  for (let i = 0; i < v.length; i++) {
    const d = v[i] - m
    s += d * d
  }
  return { mean: m, std: Math.sqrt(s / Math.max(1, v.length)) }
}

/**
 * Exponentially weighted moving average, matching pandas
 * `pd.Series(e).ewm(span=span).mean()` (adjust=True).
 */
export function ewma(e: Float64Array | number[], span: number): Float64Array {
  const a = 2 / (span + 1)
  const out = new Float64Array(e.length)
  let num = 0
  let den = 0
  for (let i = 0; i < e.length; i++) {
    num = (1 - a) * num + e[i]
    den = (1 - a) * den + 1
    out[i] = num / den
  }
  return out
}

/** Contiguous flagged steps -> [start, end] sequences, shifted into test-file step space. */
export function toSequences(flags: Uint8Array | boolean[], offset: number): Array<[number, number]> {
  const idx: number[] = []
  for (let i = 0; i < flags.length; i++) if (flags[i]) idx.push(i)
  const seqs: Array<[number, number]> = []
  if (idx.length === 0) return seqs
  let s = idx[0]
  for (let k = 1; k <= idx.length; k++) {
    if (k === idx.length || idx[k] - idx[k - 1] > 1) {
      seqs.push([s + offset, idx[k - 1] + offset])
      s = idx[k]
    }
  }
  return seqs
}

/**
 * Nonparametric dynamic threshold (paper's method, no labels used):
 * scan epsilon = mean + z * std for z in [2.5 .. 10], keep the threshold that
 * removes the most extreme error mass while flagging few points/sequences.
 */
export function dynamicThreshold(e: Float64Array): number {
  const { mean: m, std: s } = meanStd(e)
  const zs: number[] = []
  for (let z = 2.5; z <= 10.0001; z += 0.5) zs.push(z)
  let best = m + zs[zs.length - 1] * s
  let bestScore = -Infinity
  for (const z of zs) {
    const eps = m + z * s
    let aboveCount = 0
    let aboveSum = 0
    let belowSum = 0
    let belowSq = 0
    let firstAbove = 0
    let nSeq = 0
    let prevAbove = 0
    for (let i = 0; i < e.length; i++) {
      const above = e[i] > eps ? 1 : 0
      if (above) {
        aboveCount++
        aboveSum += e[i]
        if (i === 0) firstAbove = 1
        if (prevAbove === 0) nSeq++
      } else {
        belowSum += e[i]
        belowSq += e[i] * e[i]
      }
      prevAbove = above
    }
    if (aboveCount === 0) continue
    const belowCount = e.length - aboveCount
    const belowMean = belowCount ? belowSum / belowCount : 0
    const belowStd = belowCount ? Math.sqrt(Math.max(0, belowSq / belowCount - belowMean * belowMean)) : 0
    nSeq += firstAbove
    const score =
      (m - belowMean + (s - belowStd) / s) / (aboveCount + nSeq * nSeq)
    if (score > bestScore) {
      bestScore = score
      best = eps
    }
  }
  return best
}

/**
 * Prune flagged sequences: sort by peak error (descending); when the drop
 * from one peak to the next is under `p` (13% by default), the smaller one
 * is treated as normal noise and removed.
 */
export function pruneSequences(
  seqs: Array<[number, number]>,
  e: Float64Array,
  offset: number,
  p = 0.13,
): Array<[number, number]> {
  if (seqs.length === 0) return []
  const peaks = seqs.map(([s, en]) => {
    let mx = -Infinity
    for (let i = s - offset; i <= en - offset && i < e.length; i++) {
      if (i >= 0 && e[i] > mx) mx = e[i]
    }
    return { seq: [s, en] as [number, number], peak: mx }
  })
  peaks.sort((a, b) => b.peak - a.peak)
  const kept: Array<[number, number]> = [peaks[0].seq]
  let refPeak = peaks[0].peak
  for (let i = 1; i < peaks.length; i++) {
    if (refPeak <= 0) {
      kept.push(peaks[i].seq)
      refPeak = peaks[i].peak
      continue
    }
    const drop = (refPeak - peaks[i].peak) / refPeak
    if (drop < p) {
      continue // smaller neighbor right below the reference peak: treat as normal
    }
    kept.push(peaks[i].seq)
    refPeak = peaks[i].peak
  }
  // restore chronological order
  kept.sort((a, b) => a[0] - b[0])
  return kept
}

export interface EventCounts {
  tp: number
  fp: number
  fn: number
}

export function overlap(a: [number, number], b: [number, number]): boolean {
  return a[0] <= b[1] && b[0] <= a[1]
}

/** Event-level scoring: tp = true events overlapped, fp = flagged with no true overlap, fn = missed. */
export function scoreEvents(
  predSeqs: Array<[number, number]>,
  trueSeqs: Array<[number, number]>,
): EventCounts {
  let tp = 0
  for (const t of trueSeqs) {
    if (predSeqs.some((p) => overlap(p, t))) tp++
  }
  let fp = 0
  for (const p of predSeqs) {
    if (!trueSeqs.some((t) => overlap(p, t))) fp++
  }
  return { tp, fp, fn: trueSeqs.length - tp }
}

export function precisionRecall(c: EventCounts): { precision: number; recall: number } {
  return {
    precision: c.tp + c.fp > 0 ? c.tp / (c.tp + c.fp) : 0,
    recall: c.tp + c.fn > 0 ? c.tp / (c.tp + c.fn) : 0,
  }
}
