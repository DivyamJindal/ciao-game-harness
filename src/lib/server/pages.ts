// Fetch public pages as text, and verify that a quoted clipping really appears on the page.
import 'server-only'
import { lookup } from 'node:dns/promises'
import net from 'node:net'

const UA = 'Mozilla/5.0 (compatible; AgoraResearch/1.0; +research-bot)'
// Platforms whose terms forbid automated fetching: use search snippets only, never fetch directly.
const NO_FETCH = /(^|\.)(amazon\.|trustpilot\.com|reddit\.com|facebook\.com|instagram\.com|linkedin\.com|x\.com|twitter\.com)/i

function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&rsquo;|&lsquo;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&[a-z]+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const BLOCKED = new net.BlockList()
for (const [ip, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]] as const)
  BLOCKED.addSubnet(ip, bits, 'ipv4')
for (const [ip, bits] of [['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['2002::', 16], ['2001::', 32], ['ff00::', 8]] as const)
  BLOCKED.addSubnet(ip, bits, 'ipv6')

function privateIp(ip: string): boolean {
  if (net.isIPv4(ip)) return BLOCKED.check(ip, 'ipv4')
  // IPv4-mapped/compatible IPv6 (::ffff:a.b.c.d, ::a.b.c.d or hex form): re-check the embedded IPv4.
  const m = ip.toLowerCase().match(/^::(?:ffff:)?(?:(\d+\.\d+\.\d+\.\d+)|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/)
  if (m) {
    const v4 = m[1] ?? [parseInt(m[2], 16) >> 8, parseInt(m[2], 16) & 255, parseInt(m[3], 16) >> 8, parseInt(m[3], 16) & 255].join('.')
    return BLOCKED.check(v4, 'ipv4')
  }
  return BLOCKED.check(ip, 'ipv6')
}

/** SSRF guard: only public http(s) hosts; blocks localhost, private, link-local and metadata addresses. */
export async function safeUrl(raw: string): Promise<URL | null> {
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    return null
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
  if (u.username || u.password) return null
  const host = u.hostname.startsWith('[') ? u.hostname.slice(1, -1) : u.hostname
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return null
  try {
    const addrs = net.isIP(host) ? [{ address: host }] : await lookup(host, { all: true })
    if (!addrs.length || addrs.some((a) => privateIp(a.address))) return null
  } catch {
    return null
  }
  return u
}

async function get(url: string, ms: number, signal?: AbortSignal): Promise<string | null> {
  const ac = new AbortController()
  const t = setTimeout(() => ac.abort(), ms)
  const onAbort = (): void => ac.abort()
  signal?.addEventListener('abort', onAbort)
  try {
    // Follow redirects manually so every hop is re-checked by the SSRF guard.
    let target = url
    let r: Response | null = null
    for (let hop = 0; hop < 4; hop++) {
      if (!(await safeUrl(target))) return null
      const res = await fetch(target, { headers: { 'user-agent': UA, accept: 'text/html,text/plain,*/*' }, signal: ac.signal, redirect: 'manual' })
      const loc = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null
      if (!loc) {
        r = res
        break
      }
      target = new URL(loc, target).toString()
    }
    if (!r || !r.ok) return null
    const ct = r.headers.get('content-type') || ''
    if (!/text|html|json|xml/.test(ct)) return null
    return (await r.text()).slice(0, 2_000_000)
  } catch {
    return null
  } finally {
    clearTimeout(t)
    signal?.removeEventListener('abort', onAbort)
  }
}

export function canFetch(url: string): boolean {
  try {
    return !NO_FETCH.test(new URL(url).hostname)
  } catch {
    return false
  }
}

/** Page text, or null. Direct fetch first, Jina Reader as fallback for JS-heavy pages. */
export async function fetchText(url: string, signal?: AbortSignal): Promise<string | null> {
  if (!canFetch(url) || !(await safeUrl(url))) return null
  const html = await get(url, 7000, signal)
  let text = html ? htmlToText(html) : ''
  if (text.length < 800) {
    const jina = await get(`https://r.jina.ai/${url}`, 9000, signal)
    if (jina && jina.length > text.length) text = jina.replace(/\s+/g, ' ')
  }
  return text.length > 200 ? text : null
}

const norm = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[‘’‛']/g, "'")
    .replace(/[“”"]/g, '"')
    .replace(/[–—-]/g, '-')
    .replace(/[^a-z0-9₹$%.'"-]+/g, ' ')
    .trim()

/** True if the quote (normalised) appears in the page text. Allows a trailing/leading trim of a few words. */
export function verifyQuote(quote: string, page: string): boolean {
  const q = norm(quote)
  const p = norm(page)
  if (q.length < 20) return false
  if (p.includes(q)) return true
  // tolerate ellipsis-joined quotes: every fragment ≥ 25 chars must appear
  const parts = quote.split(/\.\.\.|…/).map(norm).filter((x) => x.length >= 25)
  return parts.length > 1 && parts.every((x) => p.includes(x))
}

export const domainOf = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}
