import { limited } from '@/lib/server/ratelimit'
import { callService, serviceTarget } from '@/lib/server/services'

// Creative lab proxy: forwards a video to a TRIBE v2 service (visitor's own endpoint, or the server's) and returns its analysis.
export const maxDuration = 300

/** Read at most `cap` bytes from a response body, cancelling the stream past the cap. */
async function readCapped(res: Response, cap: number): Promise<string> {
  if (Number(res.headers.get('content-length') || 0) > cap) {
    await res.body?.cancel()
    return ''
  }
  const reader = res.body?.getReader()
  if (!reader) return ''
  const chunks: Uint8Array[] = []
  let n = 0
  while (n < cap) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    n += value.byteLength
  }
  await reader.cancel().catch(() => {})
  const buf = new Uint8Array(Math.min(n, cap))
  let o = 0
  for (const c of chunks) {
    const take = Math.min(c.byteLength, buf.length - o)
    buf.set(c.subarray(0, take), o)
    o += take
    if (o >= buf.length) break
  }
  return new TextDecoder().decode(buf)
}

const NOT_SET = 'No TRIBE service configured. Add your own TRIBE endpoint under "Keys & services" (top-right). The sample ads work without one.'

export async function POST(request: Request): Promise<Response> {
  const rl = limited(request, 'creative', 6, 10 * 60_000)
  if (rl) return rl
  const t = serviceTarget(request, 'tribe')
  if (!t) return Response.json({ error: NOT_SET, needsService: true }, { status: 503 })
  const form = await request.formData()
  const file = form.get('file')
  if (!(file instanceof Blob)) return Response.json({ error: 'Upload a video file as "file"' }, { status: 400 })
  if (file.size > 60 * 1024 * 1024) return Response.json({ error: 'Video too large (max 60 MB)' }, { status: 413 })
  const out = new FormData()
  out.append('file', file, (file as File).name || 'clip.mp4')
  try {
    const res = await callService(t, '/analyze', { method: 'POST', body: out, timeoutMs: 290_000 })
    if (!res.ok) return Response.json({ error: `TRIBE ${res.status}: ${(await res.text()).slice(0, 200)}` }, { status: 502 })
    return Response.json(await res.json())
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 })
  }
}

export async function GET(request: Request): Promise<Response> {
  const rl = limited(request, 'creative-health', 20)
  if (rl) return rl
  const t = serviceTarget(request, 'tribe')
  if (!t) return Response.json({ ok: false, configured: false, error: NOT_SET })
  try {
    const res = await callService(t, '/health', { method: 'GET', timeoutMs: 10_000, noRedirect: true })
    // Read at most 4 KB and return only whitelisted fields (never echo the remote body).
    const text = await readCapped(res, 4096)
    let j: { ok?: unknown; loaded?: unknown; cuda?: unknown } = {}
    try { j = JSON.parse(text) } catch { /* not JSON */ }
    return Response.json({ configured: true, ok: res.ok && j.ok === true, loaded: j.loaded === true, cuda: j.cuda === true })
  } catch {
    return Response.json({ ok: false, configured: true, error: 'Could not reach the TRIBE service.' })
  }
}
