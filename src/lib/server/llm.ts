// Azure OpenAI v1 Responses client (gpt-6.2-sol). Plain fetch, retries, cost meter, web_search with citations.
import 'server-only'
import { AsyncLocalStorage } from 'node:async_hooks'

// Bring-your-own-key: every request carries the visitor's Azure OpenAI credentials in headers.
// No server key is used, so the public deployment can't be used to spend the owner's quota.
export type Creds = { base: string; key: string; model: string }
const store = new AsyncLocalStorage<Creds>()
const ALLOWED_HOST = /^[a-z0-9-]+\.(services\.ai\.azure\.com|openai\.azure\.com|cognitiveservices\.azure\.com)$|^api\.openai\.com$/i

export function credsFrom(request: Request): Creds | { error: string } {
  const base = (request.headers.get('x-llm-base') || '').trim().replace(/\/+$/, '')
  const key = (request.headers.get('x-llm-key') || '').trim()
  const model = (request.headers.get('x-llm-model') || '').trim() || process.env.AGORA_MODEL_STRONG || 'gpt-6.2-sol'
  if (!base || !key) {
    // No visitor key: fall back to the owner's server key if one is configured (rate limits + budget cap still apply).
    const sb = process.env.AGORA_AZURE_BASE_URL?.trim().replace(/\/+$/, '')
    const sk = process.env.AGORA_AZURE_KEY?.trim()
    if (sb && sk) return { base: sb, key: sk, model: process.env.AGORA_MODEL_STRONG || 'gpt-6.2-sol' }
    return { error: 'Add your own Azure OpenAI endpoint and key (top-right "Keys & services") to run live research.' }
  }
  let u: URL
  try { u = new URL(base) } catch { return { error: 'Endpoint is not a valid URL.' } }
  if (u.protocol !== 'https:' || !ALLOWED_HOST.test(u.hostname)) return { error: 'Endpoint must be an https Azure OpenAI (*.services.ai.azure.com / *.openai.azure.com) or api.openai.com URL.' }
  if (!/^[\w.-]{1,64}$/.test(model)) return { error: 'Invalid model/deployment name.' }
  return { base, key, model }
}

/** Run fn with the request's credentials, or answer 401 if there are none. */
export async function withCreds(request: Request, fn: () => Promise<Response>): Promise<Response> {
  const c = credsFrom(request)
  if ('error' in c) return Response.json({ error: c.error, needsKey: true }, { status: 401 })
  return store.run(c, fn)
}

function creds(): Creds {
  const c = store.getStore()
  if (!c) throw new Error('No API key for this request')
  return c
}
export const MODEL = 'gpt-6.2-sol' // ponytail: label only; the request's model/deployment is used in post()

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
      const c = creds()
      const azure = !/api\.openai\.com$/i.test(new URL(c.base).hostname)
      const res = await fetch(`${c.base}/responses`, {
        method: 'POST',
        headers: { ...(azure ? { 'api-key': c.key } : { authorization: `Bearer ${c.key}` }), 'content-type': 'application/json' },
        body: JSON.stringify({ ...body, model: c.model }),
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
