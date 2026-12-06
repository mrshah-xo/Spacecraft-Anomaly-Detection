import { NextResponse } from 'next/server'
import { ensureSeeded } from '@/lib/seed'
import { getRunAlerts, AlertServiceError } from '@/lib/alerts-service'
import { logAndMessage } from '@/lib/api-error'
import { getPipelineMode } from '@/lib/snapshot/mode'
import { snapshotRunAlerts } from '@/lib/snapshot/bundle'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params

    if ((await getPipelineMode()) === 'snapshot') {
      const payload = snapshotRunAlerts(id)
      if (!payload) {
        return NextResponse.json({ error: 'Run not found' }, { status: 404 })
      }
      return NextResponse.json(payload)
    }

    await ensureSeeded()
    const payload = await getRunAlerts(id)
    return NextResponse.json(payload)
  } catch (e) {
    if (e instanceof AlertServiceError) {
      return NextResponse.json({ error: e.message }, { status: e.status })
    }
    return NextResponse.json(
      { error: logAndMessage('run.alerts', e, 'Could not load alerts') },
      { status: 500 },
    )
  }
}
