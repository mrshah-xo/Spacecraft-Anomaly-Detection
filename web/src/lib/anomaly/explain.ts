/**
 * Explainable-alert engine (pure computation, no I/O).
 *
 * Turns flagged sequences from a completed detection run into reviewable
 * alerts with quantitative evidence of WHY each was flagged:
 *  - peak detection signal vs the dynamic threshold (signal ratio)
 *  - raw telemetry deviation from the training distribution (z in σ units)
 *  - value trajectory shape (transient spike / level shift / slow drift)
 *  - command activity before and during the alert (mode-switch context)
 *  - recovery time back into the normal range
 *  - verdict against the expert labels (confirmed / false alarm / missed)
 *  - point vs contextual characterisation (paper's two anomaly classes)
 *
 * Everything is deterministic so explanations are reproducible and auditable;
 * the optional LLM narrative layer builds on top of this evidence.
 */

import type {
  AlertDirection,
  AlertExplanation,
  AlertNature,
  AlertSeverity,
  AlertShape,
  AnomalyClass,
} from '../types.ts'
import { overlap } from './math.ts'

export interface LabeledInterval {
  start: number
  end: number
  kind: AnomalyClass
}

export interface ExplainInput {
  channelId: string
  spacecraft: 'SMAP' | 'MSL'
  model: 'lstm' | 'baseline'
  preset: string
  /** Test-file telemetry values (column 0). */
  test: ArrayLike<number>
  /** Training telemetry values (column 0). */
  train: ArrayLike<number>
  /** Per-step command activity (0 = no command, > 0 = command bits set). */
  commandActivity: ArrayLike<number>
  /** Flagged sequences in test-file coordinates. */
  flagged: Array<[number, number]>
  /** Detection signal aligned so that signal[i] corresponds to test step i + signalOffset. */
  signal: ArrayLike<number> | null
  signalOffset: number
  threshold: number | null
  windowLength: number | null
  labeled: LabeledInterval[]
}

const CMD_LOOKBACK = 120
const RECOVERY_LIMIT = 250
const ROUND = (v: number, d = 2): number => {
  const f = 10 ** d
  return Math.round(v * f) / f
}

function maxIn(arr: ArrayLike<number>, from: number, to: number): number | null {
  const a = Math.max(0, from)
  const b = Math.min(arr.length - 1, to)
  if (b < a) return null
  let mx = -Infinity
  for (let i = a; i <= b; i++) if (arr[i] > mx) mx = arr[i]
  return mx
}

function fmtSteps(n: number): string {
  return n.toLocaleString('en-US')
}

/* ------------------------------------------------------------------ */
/* per-alert feature extraction                                        */
/* ------------------------------------------------------------------ */

interface RawFeatures {
  rawZMax: number
  rawZMean: number
  meanDeviation: number
  valueStats: AlertExplanation['valueStats']
  direction: AlertDirection
  commandLead: number | null
  commandOverlap: number
  recoverySteps: number | null
  slopeSigmaPerStep: number
}

function extractRawFeatures(
  test: ArrayLike<number>,
  train: ArrayLike<number>,
  commandActivity: ArrayLike<number>,
  start: number,
  end: number,
  trainMean: number,
  trainStd: number,
): RawFeatures {
  const sigma = trainStd > 0 ? trainStd : 1

  let sum = 0
  let zSum = 0
  let zMax = 0
  let min = Infinity
  let max = -Infinity
  const s = Math.max(0, start)
  const e = Math.min(test.length - 1, end)
  for (let i = s; i <= e; i++) {
    const v = test[i]
    sum += v
    const z = Math.abs(v - trainMean) / sigma
    zSum += z
    if (z > zMax) zMax = z
    if (v < min) min = v
    if (v > max) max = v
  }
  const n = Math.max(1, e - s + 1)
  const meanDuring = sum / n
  const rawZMean = zSum / n
  const rawZMax = zMax
  const meanDeviation = (meanDuring - trainMean) / sigma

  // linear slope over the sequence (σ units per step)
  let st = 0
  let sb = 0
  let stb = 0
  let sbb = 0
  for (let i = s; i <= e; i++) {
    const t = i - s
    const y = (test[i] - trainMean) / sigma
    st += t
    sb += y
    stb += t * y
    sbb += t * t
  }
  const denom = n * sbb - st * st
  const slopeSigmaPerStep = denom !== 0 ? (n * stb - st * sb) / denom : 0

  // command context: look back before onset and inside the alert window
  const lookFrom = Math.max(0, s - CMD_LOOKBACK)
  let commandLead: number | null = null
  for (let i = s - 1; i >= lookFrom; i--) {
    if (i < commandActivity.length && commandActivity[i] > 0) {
      commandLead = s - i
      break
    }
  }
  let commandOverlap = 0
  for (let i = s; i <= e; i++) {
    if (i < commandActivity.length && commandActivity[i] > 0) commandOverlap++
  }

  // recovery: first step after the alert back within 1σ of the training mean
  let recoverySteps: number | null = null
  for (let i = e + 1; i <= Math.min(test.length - 1, e + RECOVERY_LIMIT); i++) {
    if (Math.abs(test[i] - trainMean) / sigma < 1) {
      recoverySteps = i - e
      break
    }
  }

  const direction: AlertDirection =
    Math.abs(meanDeviation) < 0.5 ? 'none' : meanDeviation > 0 ? 'above' : 'below'

  return {
    rawZMax: ROUND(rawZMax),
    rawZMean: ROUND(rawZMean),
    meanDeviation: ROUND(meanDeviation),
    valueStats: {
      mean: ROUND(meanDuring, 4),
      min: Number.isFinite(min) ? ROUND(min, 4) : 0,
      max: Number.isFinite(max) ? ROUND(max, 4) : 0,
      trainMean: ROUND(trainMean, 4),
      trainStd: ROUND(trainStd, 4),
    },
    direction,
    commandLead,
    commandOverlap,
    recoverySteps,
    slopeSigmaPerStep,
  }
}

function classifyShape(
  duration: number,
  raw: RawFeatures,
  trainStd: number,
): AlertShape {
  const sigma = trainStd > 0 ? trainStd : 1
  if (Math.abs(raw.meanDeviation) >= 2.5) return 'shift'
  if (Math.abs(raw.slopeSigmaPerStep * duration) >= 1.5 && duration >= 8) return 'drift'
  if (duration <= 6) return 'spike'
  // remaining: short excursions that return on their own
  return Math.abs(raw.meanDeviation) >= 1.2 ? 'spike' : 'drift'
}

function classifyNature(
  duration: number,
  raw: RawFeatures,
): AlertNature {
  const pointScore =
    (raw.rawZMax > 3 ? 1.5 : 0) + (duration <= 30 ? 1 : 0)
  const contextualScore =
    (raw.rawZMax < 2.5 ? 1 : 0) +
    (duration > 40 ? 1 : 0) +
    (raw.commandLead !== null && raw.commandLead <= 60 ? 0.5 : 0)
  return pointScore >= contextualScore ? 'point' : 'contextual'
}

function severityBand(score: number): AlertSeverity {
  if (score >= 75) return 'critical'
  if (score >= 55) return 'high'
  if (score >= 35) return 'medium'
  return 'low'
}

function severityFrom(
  signalRatio: number | null,
  duration: number,
  rawZMax: number,
  verdict: AlertExplanation['verdict'],
): { severity: AlertSeverity; severityScore: number } {
  const r = signalRatio ?? 1
  const ratioScore = r >= 3 ? 45 : r >= 2 ? 35 : r >= 1.5 ? 28 : r >= 1.2 ? 20 : 12
  const durationScore = Math.min(25, (25 * Math.log10(1 + duration)) / 2)
  const zScore = Math.min(20, 4 * rawZMax)
  const verdictScore = verdict === 'confirmed' ? 10 : verdict === 'false-alarm' ? 4 : 6
  const score = Math.max(0, Math.min(100, Math.round(ratioScore + durationScore + zScore + verdictScore)))
  return { severity: severityBand(score), severityScore: score }
}

/* ------------------------------------------------------------------ */
/* narrative assembly                                                  */
/* ------------------------------------------------------------------ */

function buildEvidence(
  input: ExplainInput,
  start: number,
  end: number,
  peakSignal: number | null,
  raw: RawFeatures,
  shape: AlertShape,
  nature: AlertNature,
  verdict: AlertExplanation['verdict'],
  matchedLabels: AlertExplanation['matchedLabels'],
  nearestFlagGap: number | null,
): string[] {
  const ev: string[] = []
  const { model, threshold, windowLength } = input

  if (model === 'lstm' && peakSignal !== null && threshold) {
    const ratio = peakSignal / threshold
    ev.push(
      `Peak reconstruction error ${ROUND(peakSignal, 4)} is ${ROUND(ratio, 1)}× the dynamic threshold (${ROUND(threshold, 4)}) — the LSTM failed to predict this stretch of telemetry.`,
    )
  } else if (model === 'baseline' && peakSignal !== null) {
    ev.push(
      `Raw |z| reached ${ROUND(peakSignal, 1)}σ from the training mean, over the fixed 3σ limit.`,
    )
  }

  if (raw.rawZMax > 3) {
    ev.push(
      `Telemetry itself left the normal range: peak ${ROUND(raw.rawZMax, 1)}σ ${raw.direction === 'below' ? 'below' : 'above'} the training mean (${fmtSteps(raw.valueStats.trainMean)} ± ${fmtSteps(raw.valueStats.trainStd)}).`,
    )
  } else {
    ev.push(
      `Raw telemetry stayed within ${ROUND(raw.rawZMax, 1)}σ of the training range — limit checks alone would NOT have flagged this; the prediction-error signal is what caught it.`,
    )
  }

  const dur = end - start + 1
  const shapeWord =
    shape === 'spike'
      ? 'a brief transient'
      : shape === 'shift'
        ? `a sustained level shift ${raw.direction === 'below' ? 'downward' : 'upward'} of ${ROUND(Math.abs(raw.meanDeviation), 1)}σ`
        : 'a slow drift'
  ev.push(
    `Lasted ${dur} step${dur === 1 ? '' : 's'} (steps ${fmtSteps(start)}–${fmtSteps(end)}) — ${shapeWord}, classified as a ${nature} anomaly.`,
  )

  if (raw.commandLead !== null) {
    ev.push(
      `Command activity ${raw.commandLead} step${raw.commandLead === 1 ? '' : 's'} before onset${raw.commandOverlap > 0 ? ` and ${raw.commandOverlap} step(s) during the alert` : ''} — possible mode switch or commanded reconfiguration.`,
    )
  } else if (raw.commandOverlap > 0) {
    ev.push(`Command activity during ${raw.commandOverlap} step(s) of the alert window.`)
  } else {
    ev.push('No command activity within 120 steps before onset — not obviously commanded.')
  }

  if (verdict === 'missed') {
    if (nearestFlagGap !== null) {
      ev.push(
        `The detector never flagged this interval; the nearest flagged sequence sits ${fmtSteps(nearestFlagGap)} steps away.`,
      )
    } else {
      ev.push('The detector produced no overlapping flag for this labeled anomaly.')
    }
  } else if (matchedLabels.length > 0) {
    const kinds = [...new Set(matchedLabels.map((m) => m.kind))].join(' + ')
    ev.push(
      `Overlaps ${matchedLabels.length} expert-labeled anomal${matchedLabels.length === 1 ? 'y' : 'ies'} (${kinds}) — this alert is CONFIRMED against ground truth.`,
    )
  } else {
    ev.push(
      'No overlap with any expert-labeled anomaly on this channel — treat as a false alarm candidate for review.',
    )
  }

  if (windowLength !== null && model === 'lstm' && start < windowLength) {
    ev.push(
      `Onset is inside the first ${windowLength} test steps, before the LSTM could produce predictions (window L=${windowLength}).`,
    )
  }
  if (raw.recoverySteps !== null) {
    ev.push(`Telemetry recovered to within 1σ of the training mean ${raw.recoverySteps} step(s) after the alert ended.`)
  }
  return ev
}

function buildSummary(
  start: number,
  end: number,
  nature: AlertNature,
  shape: AlertShape,
  raw: RawFeatures,
  verdict: AlertExplanation['verdict'],
  peakSignal: number | null,
  threshold: number | null,
  model: 'lstm' | 'baseline',
  matchedLabels: AlertExplanation['matchedLabels'],
): string {
  const dur = end - start + 1
  const where = `steps ${fmtSteps(start)}–${fmtSteps(end)}`
  const sig =
    model === 'lstm' && peakSignal !== null && threshold
      ? `peak prediction error ${ROUND(peakSignal / threshold, 1)}× over the dynamic threshold`
      : peakSignal !== null
        ? `peak raw |z| ${ROUND(peakSignal, 1)}σ`
        : 'no detection signal available'
  const rawPart =
    raw.rawZMax > 3
      ? `the raw value reached ${ROUND(raw.rawZMax, 1)}σ from the training range`
      : 'the raw value alone stayed inside the normal range'
  const verdictPart =
    verdict === 'confirmed'
      ? `It matches ${matchedLabels.length} expert-labeled anomal${matchedLabels.length === 1 ? 'y' : 'ies'}, so this is a confirmed catch.`
      : verdict === 'missed'
        ? 'No flag covered this interval, so it counts against the detector’s recall.'
        : 'No labeled anomaly overlaps it, so this is a false-alarm candidate.'
  return (
    `Flagged ${dur} step${dur === 1 ? '' : 's'} at ${where} with ${sig}; ${rawPart}. ` +
    `The trajectory looks like ${shape === 'spike' ? 'a short transient' : shape === 'shift' ? `a sustained ${raw.direction === 'below' ? 'downward' : 'upward'} shift` : 'a gradual drift'}, consistent with a ${nature} anomaly. ` +
    verdictPart
  )
}

/* ------------------------------------------------------------------ */
/* main entry                                                          */
/* ------------------------------------------------------------------ */

function makeAlert(
  input: ExplainInput,
  index: number,
  start: number,
  end: number,
  verdict: AlertExplanation['verdict'],
  matchedLabels: AlertExplanation['matchedLabels'],
  nearestFlagGap: number | null,
  natureOverride: AlertNature | null,
): AlertExplanation {
  const { test, train, commandActivity, signal, signalOffset, threshold, windowLength } = input

  let trainSum = 0
  for (let i = 0; i < train.length; i++) trainSum += train[i]
  const trainMean = trainSum / Math.max(1, train.length)
  let varSum = 0
  for (let i = 0; i < train.length; i++) {
    const d = train[i] - trainMean
    varSum += d * d
  }
  const trainStd = Math.sqrt(varSum / Math.max(1, train.length))

  const raw = extractRawFeatures(test, train, commandActivity, start, end, trainMean, trainStd)
  const duration = end - start + 1

  const peakSignal =
    signal !== null ? maxIn(signal, start - signalOffset, end - signalOffset) : null
  const signalRatio =
    peakSignal !== null && threshold && threshold > 0 ? ROUND(peakSignal / threshold, 2) : null

  const shape = classifyShape(duration, raw, trainStd)
  const nature = natureOverride ?? classifyNature(duration, raw)
  const { severity, severityScore } = severityFrom(signalRatio, duration, raw.rawZMax, verdict)

  const evidence = buildEvidence(
    input,
    start,
    end,
    peakSignal,
    raw,
    shape,
    nature,
    verdict,
    matchedLabels,
    nearestFlagGap,
  )
  const summary = buildSummary(
    start,
    end,
    nature,
    shape,
    raw,
    verdict,
    peakSignal,
    threshold,
    input.model,
    matchedLabels,
  )

  const pad = 150
  return {
    index,
    start,
    end,
    duration,
    verdict,
    nature,
    shape,
    direction: raw.direction,
    severity,
    severityScore,
    peakSignal: peakSignal !== null ? ROUND(peakSignal, 4) : null,
    threshold: threshold !== null ? ROUND(threshold, 4) : null,
    signalRatio,
    rawZMax: raw.rawZMax,
    rawZMean: raw.rawZMean,
    meanDeviation: raw.meanDeviation,
    valueStats: raw.valueStats,
    commandLead: raw.commandLead,
    commandOverlap: raw.commandOverlap,
    recoverySteps: raw.recoverySteps,
    matchedLabels,
    nearestFlagGap,
    evidence,
    summary,
    windowStart: Math.max(0, start - pad),
    windowEnd: Math.min(test.length - 1, end + pad),
  }
}

/** Build the full explainable alert list for one run (flagged + missed). */
export function explainRun(input: ExplainInput): AlertExplanation[] {
  const alerts: AlertExplanation[] = []
  let idx = 0

  // flagged sequences: confirmed when they overlap a labeled anomaly
  for (const [s, e] of input.flagged) {
    const matched = input.labeled.filter((l) => overlap([s, e], [l.start, l.end]))
    alerts.push(
      makeAlert(
        input,
        idx++,
        s,
        e,
        matched.length > 0 ? 'confirmed' : 'false-alarm',
        matched.map((m) => ({ start: m.start, end: m.end, kind: m.kind })),
        null,
        null,
      ),
    )
  }

  // labeled anomalies with no overlapping flag: missed
  for (const l of input.labeled) {
    if (!input.flagged.some((f) => overlap(f, [l.start, l.end]))) {
      // nearest flagged sequence by gap between intervals
      let gap: number | null = null
      for (const [fs, fe] of input.flagged) {
        const g = fs > l.end ? fs - l.end : l.start > fe ? l.start - fe : 0
        if (gap === null || g < gap) gap = g
      }
      alerts.push(
        makeAlert(
          input,
          idx++,
          l.start,
          l.end,
          'missed',
          [{ start: l.start, end: l.end, kind: l.kind }],
          gap,
          l.kind, // the expert label is the ground-truth nature
        ),
      )
    }
  }

  alerts.sort((a, b) => a.start - b.start || a.end - b.end)
  // re-index chronologically
  alerts.forEach((a, i) => {
    a.index = i
  })
  return alerts
}

/** Compact projection for the cross-channel feed. */
export function toFeedAlert(
  a: AlertExplanation,
  meta: {
    runId: string
    channelId: string
    spacecraft: 'SMAP' | 'MSL'
    model: 'lstm' | 'baseline'
    preset: string
  },
): import('../types.ts').FeedAlert {
  return {
    runId: meta.runId,
    channelId: meta.channelId,
    spacecraft: meta.spacecraft,
    model: meta.model,
    preset: meta.preset,
    index: a.index,
    start: a.start,
    end: a.end,
    duration: a.duration,
    verdict: a.verdict,
    nature: a.nature,
    shape: a.shape,
    severity: a.severity,
    severityScore: a.severityScore,
    signalRatio: a.signalRatio,
    rawZMax: a.rawZMax,
    summary: a.summary,
  }
}
