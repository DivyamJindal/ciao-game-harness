// Visitor's own LLM credentials. Stored only in this browser (localStorage) and sent per request.
export type Byok = { base: string; key: string; model: string }
const K = 'agora:byok'

export function getByok(): Byok | null {
  if (typeof window === 'undefined') return null
  try {
    const v = JSON.parse(localStorage.getItem(K) || 'null') as Byok | null
    return v?.base && v?.key ? v : null
  } catch {
    return null
  }
}
export const setByok = (v: Byok | null): void => (v ? localStorage.setItem(K, JSON.stringify(v)) : localStorage.removeItem(K))

export function byokHeaders(): Record<string, string> {
  const b = getByok()
  return b ? { 'x-llm-base': b.base, 'x-llm-key': b.key, 'x-llm-model': b.model } : {}
}

/** Open the key panel when the server says a key is needed. */
export function checkNeedsKey(res: Response): void {
  if (res.status === 401 && typeof window !== 'undefined') window.dispatchEvent(new Event('agora:needs-key'))
}
