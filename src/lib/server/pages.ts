// Fetch public pages as text, and verify that a quoted clipping really appears on the page.
import 'server-only'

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

async function get(url: string, ms: number, signal?: AbortSignal): Promise<string | null> {
  const ac = new AbortController()
  const t = setTimeout(() => ac.abort(), ms)
  const onAbort = (): void => ac.abort()
  signal?.addEventListener('abort', onAbort)
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,text/plain,*/*' }, signal: ac.signal, redirect: 'follow' })
    if (!r.ok) return null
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
  if (!canFetch(url)) return null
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
