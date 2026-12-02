import { limited } from '@/lib/server/ratelimit'

// Gaze lab proxy: forwards an image to the DeepGaze IIE service and returns the predicted-gaze heatmap + scores.
export const maxDuration = 120

export async function POST(request: Request): Promise<Response> {
  const rl = limited(request, 'gaze', 12, 10 * 60_000)
  if (rl) return rl
  const base = process.env.DEEPGAZE_URL
  if (!base) return Response.json({ error: 'DEEPGAZE_URL not configured' }, { status: 503 })
  const form = await request.formData()
  const file = form.get('file')
  if (!(file instanceof Blob)) return Response.json({ error: 'Upload an image as "file"' }, { status: 400 })
  if (file.size > 8 * 1024 * 1024) return Response.json({ error: 'Image too large (max 8 MB)' }, { status: 413 })
  const out = new FormData()
  out.append('file', file, (file as File).name || 'image.jpg')
  const regions = form.get('regions')
  if (typeof regions === 'string' && regions.length < 4000) out.append('regions', regions)
  const res = await fetch(`${base}/gaze`, { method: 'POST', body: out, headers: process.env.MODEL_SERVICE_TOKEN ? { authorization: `Bearer ${process.env.MODEL_SERVICE_TOKEN}` } : undefined, redirect: 'follow', signal: AbortSignal.timeout(110_000) })
  if (!res.ok) return Response.json({ error: `DeepGaze ${res.status}: ${(await res.text()).slice(0, 200)}` }, { status: 502 })
  return Response.json(await res.json())
}
