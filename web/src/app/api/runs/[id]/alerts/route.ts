import { NextResponse } from 'next/server'
import { ensureSeeded } from '@/lib/seed'
import { getRunAlerts, AlertServiceError } from '@/lib/alerts-service'
import { logAndMessage } from '@/lib/api-error'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await ensureSeeded()
    const { id } = await params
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
