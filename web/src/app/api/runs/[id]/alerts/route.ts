import { NextResponse } from 'next/server'
import { ensureSeeded } from '@/lib/seed'
import { getRunAlerts, AlertServiceError } from '@/lib/alerts-service'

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
      { error: e instanceof Error ? e.message : 'alerts failed' },
      { status: 500 },
    )
  }
}
