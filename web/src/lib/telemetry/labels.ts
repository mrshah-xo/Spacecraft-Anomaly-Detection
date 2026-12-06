/**
 * Parser for labeled_anomalies.csv from the NASA telemanom dataset.
 * Format:
 *   chan_id,spacecraft,anomaly_sequences,class,num_values
 *   P-1,SMAP,"[[2149, 2349], [4536, 4844]]","[contextual, contextual]",8505
 */

export interface LabeledAnomalyRow {
  chanId: string
  spacecraft: 'SMAP' | 'MSL'
  sequences: Array<[number, number]>
  kinds: Array<'point' | 'contextual'>
  numValues: number
}

/** RFC4180-style split handling quoted fields that contain commas. */
function splitCsvLine(line: string): string[] {
  const fields: string[] = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        cur += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      fields.push(cur)
      cur = ''
    } else {
      cur += ch
    }
  }
  fields.push(cur)
  return fields
}

function parseSequences(raw: string): Array<[number, number]> {
  const out: Array<[number, number]> = []
  const re = /\[\s*(\d+)\s*,\s*(\d+)\s*\]/g
  let m: RegExpExecArray | null
  while ((m = re.exec(raw)) !== null) {
    out.push([parseInt(m[1], 10), parseInt(m[2], 10)])
  }
  return out
}

function parseKinds(raw: string): Array<'point' | 'contextual'> {
  return raw
    .replace(/[[\]]/g, '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .map((s) => (s.toLowerCase() === 'point' ? 'point' : 'contextual'))
}

export function parseLabeledAnomalies(csv: string): LabeledAnomalyRow[] {
  const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0)
  const byId = new Map<string, LabeledAnomalyRow>()
  const order: string[] = []
  for (let i = 1; i < lines.length; i++) {
    const f = splitCsvLine(lines[i])
    if (f.length < 4) continue
    const row: LabeledAnomalyRow = {
      chanId: f[0].trim(),
      spacecraft: f[1].trim() === 'MSL' ? 'MSL' : 'SMAP',
      sequences: parseSequences(f[2]),
      kinds: parseKinds(f[3]),
      numValues: parseInt(f[4] ?? '0', 10) || 0,
    }
    // the CSV ships P-2 twice with conflicting bounds ([[5350,6575]] and
    // [[5300,6420]]). The rows are MERGED (sequences and kinds concatenated
    // in file order) so every labeled window is scored: 105 windows across
    // 81 channels — 62 point + 43 contextual, which is exactly the count
    // the paper and the README report. Keeping only the first row scores
    // 104 and silently drops a labeled window.
    const existing = byId.get(row.chanId)
    if (existing) {
      existing.sequences.push(...row.sequences)
      existing.kinds.push(...row.kinds)
    } else {
      byId.set(row.chanId, row)
      order.push(row.chanId)
    }
  }
  return order.map((id) => byId.get(id)!)
}
