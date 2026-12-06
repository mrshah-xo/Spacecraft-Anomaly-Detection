import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * Which data layer serves the API on this deployment.
 *
 *  - "pipeline": the full environment — dataset on disk (DATA_ROOT with
 *    labeled_anomalies.csv + npy files) AND a SQLite database. Channels are
 *    seeded into Prisma, the z-score baseline is computed live, and LSTM runs
 *    are trained by the Python pipeline through the background worker.
 *
 *  - "snapshot": serverless deployment (e.g. Vercel). Neither the dataset nor
 *    a writable database exists there, so every API read is served from the
 *    committed bundle (src/data/bundle + public/data) baked by
 *    scripts/build-bundle.ts from the REAL dataset and REAL run artifacts.
 *    Run queuing and LLM narration are unavailable and answer 503 honestly.
 */
export type PipelineMode = 'pipeline' | 'snapshot'

let cached: Promise<PipelineMode> | null = null

function probe(): PipelineMode {
  if (process.env.ASTRO_FORCE_SNAPSHOT === '1') return 'snapshot'
  if (process.env.ASTRO_FORCE_PIPELINE === '1') return 'pipeline'

  // The live pipeline needs BOTH the dataset and a SQLite database file.
  const dataRoot = process.env.DATA_ROOT
    ? resolve(process.env.DATA_ROOT)
    : resolve(process.cwd(), '..', 'data')
  const hasDataset = existsSync(resolve(dataRoot, 'labeled_anomalies.csv'))

  const dbFile = process.env.DATABASE_URL?.startsWith('file:')
    ? process.env.DATABASE_URL.slice('file:'.length)
    : resolve(process.cwd(), 'db', 'custom.db')
  const hasDatabase = existsSync(dbFile)

  return hasDataset && hasDatabase ? 'pipeline' : 'snapshot'
}

export function getPipelineMode(): Promise<PipelineMode> {
  if (!cached) cached = Promise.resolve(probe())
  return cached
}
