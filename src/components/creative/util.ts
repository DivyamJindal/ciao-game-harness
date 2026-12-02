/** base64 PNG (with or without the data: prefix) → usable img src */
export const png = (b64: string) => (b64.startsWith('data:') ? b64 : `data:image/png;base64,${b64}`)
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
export const mean = (x: number[]) => (x.length ? x.reduce((s, v) => s + v, 0) / x.length : 0)
export const signed = (v: number, d = 2) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}`
/** JSON from a static path, or null when the file is not there yet (dev servers answer 404 with HTML). */
export const fetchJson = <T,>(url: string): Promise<T | null> =>
  fetch(url, { cache: 'no-store' })
    .then((r) => (r.ok && (r.headers.get('content-type') ?? '').includes('json') ? (r.json() as Promise<T>) : null))
    .catch(() => null)
