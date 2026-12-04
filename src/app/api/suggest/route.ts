import { withCreds } from '@/lib/server/llm'
import { ask, extractJson } from '@/lib/server/llm'
import { limited } from '@/lib/server/ratelimit'
import { GUARDRAILS } from '@/lib/server/guardrails'
import { MARKET_FIELDS, type Field, type Market, type SuggestRequest } from '@/lib/types'

export const maxDuration = 120

// Fills only EMPTY market fields. Researched values carry source URLs; anything not found is marked 'assumed'.
export async function POST(request: Request): Promise<Response> {
  return withCreds(request, async () => {
    const rl = limited(request, 'suggest', 10)
    if (rl) return rl
    const { product, market } = (await request.json()) as SuggestRequest
    const empty = MARKET_FIELDS.filter((f) => !market[f.key] || String(market[f.key]!.value ?? '').trim() === '')
    if (!empty.length) return Response.json({ market, sources: [] })
    const known = MARKET_FIELDS.filter((f) => !empty.includes(f)).map((f) => `- ${f.label}: ${market[f.key]!.value}`).join('\n')
    const r = await ask({
      search: true,
      effort: 'low',
      instructions: `You help a founder define their market for a decision simulation. Research the web and fill ONLY the requested fields with concise, specific values for the product's market. Describe the target buyer by behaviour, never by demographics. If you cannot find a supported value, give a reasonable estimate and mark it assumed. Never invent sources.
  ${GUARDRAILS}
  Output ONLY JSON: {"fields": {"<key>": {"value": string|number, "source": "researched"|"assumed", "url": "source url or ''"}}}`,
      input: `PRODUCT: ${product.name} (${product.category}) — ${product.description}. Prices: ${product.prices}. Channels: ${product.channels}.\nKNOWN MARKET FACTS:\n${known || '(none)'}\nFILL THESE KEYS: ${empty.map((f) => `${f.key} (${f.hint})`).join('; ')}`
    })
    const parsed = extractJson<{ fields: Record<string, { value: string | number; source: string; url?: string }> }>(r.text)
    const out = { ...market } as Market
    const sources: { key: string; url: string; title: string }[] = []
    for (const f of empty) {
      const v = parsed?.fields?.[f.key]
      if (!v || v.value === '' || v.value == null) {
        ;(out as Record<string, Field<unknown>>)[f.key] = { value: f.key === 'horizonWeeks' ? 12 : '', source: 'assumed' }
        continue
      }
      const url = v.url && r.sources.some((s) => s.url === v.url) ? v.url : v.url || ''
      const researched = v.source === 'researched' && !!url
      if (researched) sources.push({ key: f.key, url, title: r.sources.find((s) => s.url === url)?.title || url })
      ;(out as Record<string, Field<unknown>>)[f.key] = {
        value: f.key === 'horizonWeeks' ? Number(v.value) || 12 : String(v.value),
        source: researched ? 'researched' : 'assumed',
        evidence: researched ? [url] : undefined
      }
    }
    return Response.json({ market: out, sources })
  })
}
