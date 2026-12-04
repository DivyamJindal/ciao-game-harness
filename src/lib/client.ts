// Thin wrappers over the Agora API. All throw on non-2xx so callers can fall back to mock.
import { byokHeaders, checkNeedsKey } from './byok'
import type { DecideRequest, Market, RunEvent, RunRequest, SteerRequest, SuggestRequest, Verdict } from './types'

/** POST /api/run and call onEvent for every NDJSON line. Resolves when the stream ends. */
export async function streamRun(req: RunRequest, onEvent: (e: RunEvent) => void, signal?: AbortSignal) {
  const res = await fetch('/api/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...byokHeaders() },
    body: JSON.stringify(req),
    signal
  })
  checkNeedsKey(res)
  if (!res.ok || !res.body) throw new Error(`run failed: ${res.status}`)
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let buf = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (value) buf += dec.decode(value, { stream: true })
    const lines = buf.split('\n')
    buf = done ? '' : lines.pop()!
    for (const l of lines) {
      if (!l.trim()) continue
      try {
        onEvent(JSON.parse(l) as RunEvent)
      } catch {}
    }
    if (done) break
  }
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...byokHeaders() }, body: JSON.stringify(body) })
  checkNeedsKey(res)
  if (!res.ok) throw new Error(`${url} ${res.status}`)
  const t = await res.text()
  return (t ? JSON.parse(t) : {}) as T
}

export const steer = (r: SteerRequest) => post<unknown>('/api/steer', r)
export const suggest = (r: SuggestRequest) => post<{ market: Market }>('/api/suggest', r).then((x) => x.market)
export const decide = (r: DecideRequest) => post<{ verdict: Verdict }>('/api/decide', r).then((x) => x.verdict)
