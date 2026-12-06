import { NextResponse } from 'next/server'
import { ensureSeeded } from '@/lib/seed'
import { getRunAlerts, AlertServiceError } from '@/lib/alerts-service'
import { logAndMessage } from '@/lib/api-error'
import { getPipelineMode } from '@/lib/snapshot/mode'
import { snapshotRunAlerts } from '@/lib/snapshot/bundle'
import { SNAPSHOT_NARRATE_MESSAGE } from '@/lib/snapshot/responses'
import {
  readNarrativesCache,
  writeNarrativesCache,
} from '@/lib/telemetry/data-source'
import type { AlertExplanation, NarrateResponse } from '@/lib/types'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
// LLM generation is slow; allow up to 60s on this route
export const maxDuration = 60

interface NarrativesCache {
  [key: string]: { text: string; generatedAt: string }
}

const SYSTEM_PROMPT =
  'You are a senior spacecraft mission-operations engineer writing concise, factual incident notes for the anomaly review board. Style: plain prose, no markdown headers, no bullet lists unless asked, no speculation beyond the evidence, no invented numbers — only use the figures provided. 3-5 sentences for a single alert.'

function alertPrompt(a: AlertExplanation, channelId: string, model: string): string {
  return [
    `Write the incident note for this alert on channel ${channelId} (${model} detector).`,
    ``,
    `Verdict: ${a.verdict}`,
    `Characterisation: ${a.nature} anomaly, ${a.shape} shape, severity ${a.severity} (${a.severityScore}/100).`,
    `Test-file steps ${a.start}-${a.end} (${a.duration} steps).`,
    a.signalRatio !== null
      ? `Peak detection signal ${a.peakSignal} vs threshold ${a.threshold} (ratio ${a.signalRatio}x).`
      : `No detection-signal ratio available.`,
    `Raw telemetry: peak ${a.rawZMax} sigma from training mean, mean deviation ${a.meanDeviation} sigma.`,
    a.commandLead !== null
      ? `Command activity ${a.commandLead} steps before onset, ${a.commandOverlap} steps during.`
      : `No command activity within 120 steps before onset; ${a.commandOverlap} steps with commands inside the window.`,
    a.recoverySteps !== null ? `Recovery within 1 sigma after ${a.recoverySteps} steps.` : `No recovery within 250 steps.`,
    ``,
    `Quantitative evidence:`,
    ...a.evidence.map((e) => `- ${e}`),
    ``,
    `Deterministic summary you may rewrite in flowing prose: ${a.summary}`,
  ].join('\n')
}

function logPrompt(alerts: AlertExplanation[], channelId: string, preset: string): string {
  const confirmed = alerts.filter((a) => a.verdict === 'confirmed').length
  const falseAlarms = alerts.filter((a) => a.verdict === 'false-alarm').length
  const missed = alerts.filter((a) => a.verdict === 'missed').length
  const top = [...alerts].sort((x, y) => y.severityScore - x.severityScore).slice(0, 8)
  return [
    `Write a short mission-log entry (one paragraph of 5-7 sentences, then a line starting with "Recommended actions:" followed by 2-3 short sentences) reviewing the detection run on channel ${channelId}, preset ${preset}.`,
    ``,
    `Alert counts: ${confirmed} confirmed against expert labels, ${falseAlarms} false-alarm candidates, ${missed} labeled anomalies the detector missed.`,
    ``,
    `Most significant alerts:`,
    ...top.map(
      (a) =>
        `- steps ${a.start}-${a.end}: ${a.verdict}, ${a.nature}/${a.shape}, severity ${a.severityScore}/100, ${a.summary}`,
    ),
    ``,
    `Judge the detector's behaviour on this channel from these figures only.`,
  ].join('\n')
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params

    if ((await getPipelineMode()) === 'snapshot') {
      // the LLM narrative layer writes to the run store — serve the baked
      // deterministic summary as the note instead of failing silently
      const payload = snapshotRunAlerts(id)
      if (!payload) {
        return NextResponse.json({ error: 'Run not found' }, { status: 404 })
      }
      const body = (await req.json().catch(() => ({}))) as {
        index?: number
        mode?: 'alert' | 'log'
      }
      if (body.mode !== 'log') {
        const alert = payload.alerts.find((a) => a.index === body.index)
        if (!alert) {
          return NextResponse.json({ error: 'Alert not found' }, { status: 404 })
        }
        return NextResponse.json({
          text: alert.summary,
          generatedAt: payload.generatedAt,
          cached: true,
        } satisfies import('@/lib/types').NarrateResponse)
      }
      return NextResponse.json(
        { error: SNAPSHOT_NARRATE_MESSAGE },
        { status: 503 },
      )
    }

    await ensureSeeded()
    const body = (await req.json().catch(() => ({}))) as {
      index?: number
      mode?: 'alert' | 'log'
    }
    const mode = body.mode === 'log' ? 'log' : 'alert'

    const payload = await getRunAlerts(id)
    const key = mode === 'log' ? 'log' : `alert:${body.index ?? 0}`

    const cached = await readNarrativesCache<NarrativesCache>(id)
    if (cached && cached[key]) {
      const hit: NarrateResponse = {
        text: cached[key].text,
        generatedAt: cached[key].generatedAt,
        cached: true,
      }
      return NextResponse.json(hit)
    }

    let prompt: string
    if (mode === 'log') {
      if (payload.alerts.length === 0) {
        throw new AlertServiceError('This run produced no alerts to summarise', 404)
      }
      prompt = logPrompt(payload.alerts, payload.channelId, payload.preset)
    } else {
      const alert = payload.alerts.find((a) => a.index === body.index)
      if (!alert) throw new AlertServiceError('Alert index not found', 404)
      prompt = alertPrompt(alert, payload.channelId, payload.model)
    }

    const ZAI = (await import('z-ai-web-dev-sdk')).default
    const zai = await ZAI.create()
    const completion = await zai.chat.completions.create({
      messages: [
        { role: 'assistant', content: SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ],
      thinking: { type: 'disabled' },
    })
    const text = completion.choices[0]?.message?.content?.trim() ?? ''
    if (!text) {
      return NextResponse.json(
        { error: 'Narrative generation returned an empty response' },
        { status: 502 },
      )
    }

    const generatedAt = new Date().toISOString()
    const next: NarrativesCache = { ...(cached ?? {}), [key]: { text, generatedAt } }
    await writeNarrativesCache(id, next).catch(() => undefined)

    const res: NarrateResponse = { text, generatedAt, cached: false }
    return NextResponse.json(res)
  } catch (e) {
    if (e instanceof AlertServiceError) {
      return NextResponse.json({ error: e.message }, { status: e.status })
    }
    return NextResponse.json(
      { error: logAndMessage('run.narrate', e, 'Narrative generation failed') },
      { status: 502 },
    )
  }
}
