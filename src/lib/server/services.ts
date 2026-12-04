// Creative-lab model services (TRIBE v2, DeepGaze). The visitor can bring their own endpoints (headers),
// otherwise the server's env is used. Visitor URLs go through the SSRF guard on every hop.
import 'server-only'
import { safeUrl } from './pages'

export type Service = 'tribe' | 'gaze'
type Target = { base: string; token?: string; visitor: boolean }

export function serviceTarget(request: Request, which: Service): Target | null {
  const hdr = (request.headers.get(which === 'tribe' ? 'x-tribe-url' : 'x-gaze-url') || '').trim().replace(/\/+$/, '')
  const tok = (request.headers.get('x-service-token') || '').trim() || undefined
  if (hdr) return { base: hdr, token: tok, visitor: true }
  const env = (which === 'tribe' ? process.env.TRIBE_URL : process.env.DEEPGAZE_URL)?.trim().replace(/\/+$/, '')
  return env ? { base: env, token: process.env.MODEL_SERVICE_TOKEN, visitor: false } : null
}

/**
 * fetch() to a service with redirects followed manually (Modal answers 303 for long jobs).
 * Visitor-supplied targets must be https and resolve to public addresses on every hop.
 */
export async function callService(t: Target, path: string, init: { method: 'GET' | 'POST'; body?: FormData; timeoutMs: number; noRedirect?: boolean }): Promise<Response> {
  const headers: Record<string, string> = t.token ? { authorization: `Bearer ${t.token}` } : {}
  const signal = AbortSignal.timeout(init.timeoutMs)
  let url = `${t.base}${path}`
  let method = init.method
  let body: FormData | undefined = init.body
  for (let hop = 0; hop < 6; hop++) {
    if (t.visitor) {
      const u = await safeUrl(url)
      if (!u || u.protocol !== 'https:') throw new Error('Service URL must be a public https address.')
    }
    const res = await fetch(url, { method, body, headers, redirect: 'manual', signal })
    const loc = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null
    if (!loc) return res
    if (init.noRedirect) throw new Error('Service redirected unexpectedly.')
    const next = new URL(loc, url)
    // Only keep the token on same-host redirects.
    if (next.host !== new URL(url).host) delete headers.authorization
    url = next.toString()
    if (res.status === 303) {
      method = 'GET'
      body = undefined
    }
  }
  throw new Error('Too many redirects from the service.')
}
