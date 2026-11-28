/**
 * Data diagnostics for a channel: how predictable is the telemetry?
 * Run: bun scripts/diag.ts [channelId]
 */
import { readFileSync } from 'fs'
import path from 'path'
import { parseLabeledAnomalies } from '../src/lib/telemetry/labels'
import { loadChannelValues } from '../src/lib/telemetry/data-source'
import { meanStd } from '../src/lib/anomaly/math'

const channel = process.argv[2] ?? 'P-1'
const csv = readFileSync(path.join(process.cwd(), 'data/raw/labeled_anomalies.csv'), 'utf8')
const rows = parseLabeledAnomalies(csv)
const row = rows.find((r) => r.chanId === channel)!

const { train, test } = await loadChannelValues(channel)
const tr = meanStd(train)
const te = meanStd(test)
console.log(`channel=${channel} (${row.spacecraft}) anomalies=${row.sequences.length}`)
console.log('train: mean=%.3f std=%.3f min=%.3f max=%.3f', tr.mean, tr.std, Math.min(...train), Math.max(...train))
console.log('test : mean=%.3f std=%.3f min=%.3f max=%.3f', te.mean, te.std, Math.min(...test), Math.max(...test))

// lag-1 autocorrelation on test
const m = te.mean
let num = 0
for (let i = 1; i < test.length; i++) num += (test[i] - m) * (test[i - 1] - m)
console.log('test lag-1 autocorr: %.3f', num / ((test.length - 1) * te.std * te.std))

// persistence MSE vs variance (scaled space)
let ts = (test[0] - tr.mean) / (tr.std || 1)
let pers = 0
for (let i = 1; i < test.length; i++) {
  const cur = (test[i] - tr.mean) / (tr.std || 1)
  const prev = ts
  pers += (cur - prev) * (cur - prev)
  ts = cur
}
console.log('persistence MSE (scaled): %.4f  variance: %.4f', pers / (test.length - 1), te.std * te.std / (tr.std * tr.std))

// anomaly magnitude: mean |z| inside anomalies vs outside
for (const [s, e] of row.sequences) {
  let sum = 0
  for (let i = s; i <= e; i++) sum += Math.abs(test[i] - tr.mean)
  const inside = sum / (e - s + 1)
  console.log('anomaly [%d, %d] len=%d: mean |x - trainMean| = %.3f (train std %.3f)', s, e, e - s + 1, inside, tr.std)
}
