/**
 * End-to-end pipeline check on a real NASA channel.
 * Run: bun scripts/smoke-pipeline.ts [channelId] [preset]
 */
import { readFileSync } from 'fs'
import path from 'path'
import { parseLabeledAnomalies } from '../src/lib/telemetry/labels'
import { runLstmForChannel, runBaselineForChannel, PRESETS, TrueSequence } from '../src/lib/anomaly/pipeline'

const channel = process.argv[2] ?? 'P-1'
const preset = (process.argv[3] ?? 'turbo') as 'turbo' | 'fast' | 'paper'

const csv = readFileSync(path.join(process.cwd(), 'data/raw/labeled_anomalies.csv'), 'utf8')
const rows = parseLabeledAnomalies(csv)
const row = rows.find((r) => r.chanId === channel)
if (!row) throw new Error(`Unknown channel ${channel}`)
const trueSeqs: TrueSequence[] = row.sequences.map((s, i) => ({
  start: s[0],
  end: s[1],
  kind: row.kinds[i] ?? 'contextual',
}))
console.log(`Channel ${channel} (${row.spacecraft}), true anomalies:`, trueSeqs)

console.time('baseline')
const base = await runBaselineForChannel(channel, trueSeqs)
console.timeEnd('baseline')
console.log('baseline:', {
  flagged: base.sequences.length,
  tp: base.metrics.tp,
  fp: base.metrics.fp,
  fn: base.metrics.fn,
  precision: base.metrics.precision.toFixed(3),
  recall: base.metrics.recall.toFixed(3),
})

console.log(`running LSTM preset=${preset}`, PRESETS[preset])
console.time('lstm')
const out = await runLstmForChannel(channel, PRESETS[preset], trueSeqs, (stage, p) => {
  if (stage.startsWith('Training')) return
  console.log(`  [${(p * 100).toFixed(0)}%] ${stage}`)
})
console.timeEnd('lstm')
console.log('train loss:', out.trainLoss.toFixed(5), 'val loss:', out.valLoss.toFixed(5), 'epochs:', out.epochsRun)
console.log('threshold:', out.threshold.toFixed(4))
console.log('unpruned seqs:', out.unprunedSequences.length, '-> pruned:', out.sequences.length)
console.log('flagged:', out.sequences)
console.log('metrics:', {
  tp: out.metrics.tp,
  fp: out.metrics.fp,
  fn: out.metrics.fn,
  precision: out.metrics.precision.toFixed(3),
  recall: out.metrics.recall.toFixed(3),
  point: { tp: out.metrics.perType.point.tp, fn: out.metrics.perType.point.fn, total: out.metrics.perType.point.total },
  contextual: { tp: out.metrics.perType.contextual.tp, fn: out.metrics.perType.contextual.fn, total: out.metrics.perType.contextual.total },
})
