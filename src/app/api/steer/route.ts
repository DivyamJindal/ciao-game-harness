import { steer } from '@/lib/server/swarm'
import { checkText } from '@/lib/server/guardrails'
import type { SteerRequest } from '@/lib/types'

export async function POST(request: Request): Promise<Response> {
  const { runId, agentId, text } = (await request.json()) as SteerRequest
  if (!text?.trim()) return Response.json({ ok: false, error: 'empty' }, { status: 400 })
  const g = checkText(text)
  if (!g.ok) return Response.json({ ok: false, error: g.reason }, { status: 400 })
  const ok = steer(runId, text.trim(), agentId)
  return Response.json({ ok }, { status: ok ? 200 : 404 })
}
