// Azure OpenAI v1 Responses client (gpt-6.2-sol). Plain fetch, retries, cost meter, web_search with citations.
import 'server-only'

const BASE = process.env.AGORA_AZURE_BASE_URL!
const KEY = process.env.AGORA_AZURE_KEY!
export const MODEL = process.env.AGORA_MODEL_STRONG || 'gpt-6.2-sol'

export type Cost = { usd: number; cap?: number }
export class BudgetExceeded extends Error {}
function guardBudget(cost?: Cost): void {
  if (cost?.cap !== undefined && cost.usd > cost.cap) throw new BudgetExceeded(`Budget cap $${cost.cap} reached`)
}
const PRICE_IN = 2 / 1e6
const PRICE_OUT = 10 / 1e6
const PRICE_SEARCH = 0.01 // ponytail: flat estimate per web_search call

export type Source = { url: string; title: string }
export type LlmResult = { text: string; sources: Source[] }

async function post(body: Record<string, unknown>, signal?: AbortSignal): Promise<any> {
  let last: unknown
  for (let i = 0; i < 4; i++) {
    if (signal?.aborted) throw new Error('aborted')
    try {
      const res = await fetch(`${BASE}/responses`, {
        method: 'POST',
        headers: { 'api-key': KEY, 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal
      })
      if (res.ok) return await res.json()
      const txt = (await res.text()).slice(0, 300)
      if (res.status !== 429 && res.status < 500) throw new Error(`LLM ${res.status}: ${txt}`)
      last = new Error(`LLM ${res.status}: ${txt}`)
    } catch (e) {
      if ((e as Error).message === 'aborted' || (e as Error).name === 'AbortError') throw e
      if (/LLM 4\d\d/.test((e as Error).message) && !/LLM 429/.test((e as Error).message)) throw e
      last = e
    }
    await new Promise((r) => setTimeout(r, 800 * 2 ** i))
  }
  throw last
}

function parse(data: any, cost?: Cost): LlmResult {
  let text = ''
  const sources = new Map<string, Source>()
  let searches = 0
  for (const item of data.output ?? []) {
    if (item.type === 'web_search_call') {
      searches++
      for (const s of item.action?.sources ?? []) if (s.url && !sources.has(s.url)) sources.set(s.url, { url: s.url, title: '' })
    }
    if (item.type === 'message')
      for (const c of item.content ?? [])
        if (c.type === 'output_text') {
          text += c.text
          for (const a of c.annotations ?? [])
            if (a.type === 'url_citation' && a.url) sources.set(a.url, { url: a.url, title: a.title || sources.get(a.url)?.title || '' })
        }
  }
  if (cost) cost.usd += (data.usage?.input_tokens ?? 0) * PRICE_IN + (data.usage?.output_tokens ?? 0) * PRICE_OUT + searches * PRICE_SEARCH
  return { text, sources: [...sources.values()] }
}

export async function ask(opts: {
  instructions: string
  input: string
  effort?: 'none' | 'low' | 'medium' | 'high'
  search?: boolean
  domains?: string[]
  signal?: AbortSignal
  cost?: Cost
}): Promise<LlmResult> {
  guardBudget(opts.cost)
  const body: Record<string, unknown> = {
    model: MODEL,
    instructions: opts.instructions,
    input: opts.input,
    reasoning: { effort: opts.effort ?? 'low' }
  }
  if (opts.search) {
    body.tools = [{ type: 'web_search', ...(opts.domains?.length ? { filters: { allowed_domains: opts.domains } } : {}) }]
    body.tool_choice = 'required'
    body.include = ['web_search_call.action.sources']
  }
  return parse(await post(body, opts.signal), opts.cost)
}

/** Ask for a JSON object. The API needs the word "json" in the input for json_object mode. */
export async function askJson<T>(opts: Parameters<typeof ask>[0]): Promise<T> {
  guardBudget(opts.cost)
  const body: Record<string, unknown> = {
    model: MODEL,
    instructions: opts.instructions,
    input: `${opts.input}\n\nReply with a single JSON object.`,
    reasoning: { effort: opts.effort ?? 'low' },
    text: { format: { type: 'json_object' } }
  }
  const r = parse(await post(body, opts.signal), opts.cost)
  return JSON.parse(r.text.trim().replace(/^```(json)?/, '').replace(/```$/, '')) as T
}

/** Lenient JSON extraction from free text (for search calls, where json mode + tools is unreliable). */
export function extractJson<T>(text: string): T | null {
  const m = text.match(/\{[\s\S]*\}/)
  if (!m) return null
  try {
    return JSON.parse(m[0]) as T
  } catch {
    return null
  }
}
