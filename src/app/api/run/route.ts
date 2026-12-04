import { withCreds } from '@/lib/server/llm'
import { startRun } from '@/lib/server/swarm'
import { limited } from '@/lib/server/ratelimit'
import { validateRunRequest } from '@/lib/server/guardrails'
import type { RunEvent, RunRequest } from '@/lib/types'

export const maxDuration = 300

// Streams the harness as NDJSON (one RunEvent per line). The run keeps an in-memory id for /api/steer.
export async function POST(request: Request): Promise<Response> {
  return withCreds(request, async () => {
    const rl = limited(request, 'run', 3, 10 * 60_000) // 3 full runs per IP per 10 min
    if (rl) return rl
    const req = (await request.json()) as RunRequest
    const bad = validateRunRequest(req)
    if (bad) return Response.json({ error: bad }, { status: 400 })
    const enc = new TextEncoder()
    let closed = false
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const emit = (e: RunEvent): void => {
          if (closed) return
          try {
            controller.enqueue(enc.encode(JSON.stringify(e) + '\n'))
            if (e.t === 'stage' && (e.stage === 'done' || e.stage === 'error')) {
              closed = true
              controller.close()
            }
          } catch {
            closed = true
          }
        }
        void startRun(req, emit)
      },
      cancel() {
        closed = true
      }
    })
    return new Response(stream, { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' } })
  })
}
