// Per-IP fixed-window rate limit for LLM-backed routes (in-memory; single-instance app).
import 'server-only'

const g = globalThis as unknown as { __agoraRL?: Map<string, { n: number; reset: number }> }
const HITS = (g.__agoraRL ??= new Map())

export function limited(request: Request, bucket: string, max: number, windowMs = 60_000): Response | null {
  // Vercel sets x-real-ip itself (not client-controlled); XFF's last hop is the one our platform proxy appended.
  const xff = (request.headers.get('x-forwarded-for') ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  const ip = request.headers.get('x-real-ip') || xff[xff.length - 1] || 'local'
  const key = `${bucket}:${ip}`
  const now = Date.now()
  if (HITS.size > 5000) for (const [k, v] of HITS) if (v.reset < now) HITS.delete(k) // prune expired windows
  const cur = HITS.get(key)
  if (!cur || cur.reset < now) {
    HITS.set(key, { n: 1, reset: now + windowMs })
    return null
  }
  if (++cur.n > max) {
    return Response.json(
      { error: 'Too many requests, slow down a little.' },
      { status: 429, headers: { 'retry-after': String(Math.ceil((cur.reset - now) / 1000)) } }
    )
  }
  return null
}
