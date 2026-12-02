import { stopRun } from '@/lib/server/swarm'

export async function POST(request: Request): Promise<Response> {
  const { runId } = (await request.json()) as { runId: string }
  stopRun(runId)
  return Response.json({ ok: true })
}
