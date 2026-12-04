import { withCreds } from '@/lib/server/llm'
import { askJson } from '@/lib/server/llm'
import { limited } from '@/lib/server/ratelimit'
import { checkText } from '@/lib/server/guardrails'

// Backtest leakage probe: can the model identify the real company from the anonymised brief?
export async function POST(request: Request): Promise<Response> {
  return withCreds(request, async () => {
    const rl = limited(request, 'leak', 12)
    if (rl) return rl
    const { brief: raw } = (await request.json()) as { brief: string }
    const brief = String(raw ?? '').slice(0, 4000)
    const g = checkText(brief)
    if (!brief || !g.ok) return Response.json({ error: g.ok ? 'empty' : g.reason }, { status: 400 })
    const r = await askJson<{ guess: string; confidence: number }>({
      instructions: 'You are given an anonymised business case. Guess which real company and event it describes, if you can. Be honest; say "unknown" if you cannot tell. confidence is 0..1.',
      input: `${brief}\nJSON: {"guess": string, "confidence": number}`
    })
    const leaked = !/unknown/i.test(r.guess) && (r.confidence ?? 0) >= 0.5
    return Response.json({ leaked, guess: r.guess, confidence: r.confidence })
  })
}
