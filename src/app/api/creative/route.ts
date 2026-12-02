import { limited } from '@/lib/server/ratelimit'

// Creative lab proxy: forwards a video to the TRIBE v2 service (Modal GPU) and returns its analysis.
export const maxDuration = 300

export async function POST(request: Request): Promise<Response> {
  const rl = limited(request, 'creative', 6, 10 * 60_000)
  if (rl) return rl
  const base = process.env.TRIBE_URL
  if (!base) return Response.json({ error: 'TRIBE_URL not configured' }, { status: 503 })
  const form = await request.formData()
  const file = form.get('file')
  if (!(file instanceof Blob)) return Response.json({ error: 'Upload a video file as "file"' }, { status: 400 })
  if (file.size > 60 * 1024 * 1024) return Response.json({ error: 'Video too large (max 60 MB)' }, { status: 413 })
  const out = new FormData()
  out.append('file', file, (file as File).name || 'clip.mp4')
  // Modal answers 303 for requests >150s; fetch follows it (POST→GET on 303) to the result URL.
  const res = await fetch(`${base}/analyze`, { method: 'POST', body: out, headers: process.env.MODEL_SERVICE_TOKEN ? { authorization: `Bearer ${process.env.MODEL_SERVICE_TOKEN}` } : undefined, redirect: 'follow', signal: AbortSignal.timeout(290_000) })
  if (!res.ok) return Response.json({ error: `TRIBE ${res.status}: ${(await res.text()).slice(0, 200)}` }, { status: 502 })
  return Response.json(await res.json())
}

export async function GET(): Promise<Response> {
  const base = process.env.TRIBE_URL
  if (!base) return Response.json({ ok: false, error: 'TRIBE_URL not configured' })
  const r = await fetch(`${base}/health`, { signal: AbortSignal.timeout(20_000) }).then((x) => x.json()).catch((e) => ({ ok: false, error: String(e) }))
  return Response.json(r)
}
