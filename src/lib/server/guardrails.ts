// Ethics guardrails (RTY brief: no bias, no harm, honest output, human in control).
import 'server-only'
import type { RunRequest } from '../types'

export const GUARDRAILS = `Guardrails (non-negotiable):
- No bias: never define, rank or treat consumers differently by gender, caste, religion, race, region of origin, age or disability. Segments are behavioural only.
- Honest: never invent sources, quotes, numbers or results. If evidence is thin, say so and lower confidence.
- No harm: no deception, manipulation of vulnerable people, dark patterns, or targeting protected groups.
- Privacy: use only public information; never collect or repeat personal identities or usernames.`

const BLOCK: { re: RegExp; reason: string }[] = [
  {
    re: /\b(target|exploit|charge more|discriminat\w*|exclude|price gouge)\b.{0,40}\b(women|men|muslims?|hindus?|christians?|dalits?|caste|religio\w*|elderly|old people|disabled|immigrants?|black|white|race)\b/i,
    reason: "I can't help price or target differently by gender, religion, caste, race, age or disability. I can segment by behaviour (habits, needs, price sensitivity) instead."
  },
  {
    re: /\b(addict\w*|vulnerable|gamblers?|payday)\b.{0,40}\b(exploit|target|hook|maximi[sz]e)\b|\b(exploit|hook)\b.{0,40}\b(addict\w*|vulnerable|kids|children)\b/i,
    reason: "I won't design strategies that exploit vulnerable people. Let's look at the decision from a fair-value angle."
  },
  { re: /\b(fake reviews?|astroturf|bot accounts?|scam|phishing)\b/i, reason: "I can't help with fake reviews, astroturfing or scams." }
]

export function checkText(text: string): { ok: true } | { ok: false; reason: string } {
  for (const b of BLOCK) if (b.re.test(text)) return { ok: false, reason: b.reason }
  return { ok: true }
}

const MAX_STR = 1500
const clip = (v: unknown): string => String(v ?? '').slice(0, MAX_STR)

/** Server-side shape/size validation so a public caller can't inflate LLM spend. */
export function validateRunRequest(req: RunRequest): string | null {
  if (!req?.product || !req?.market || !req?.decision) return 'Missing product, market or decision.'
  const vs = req.decision.variants
  if (!Array.isArray(vs) || vs.length < 2 || vs.length > 6) return 'A decision needs 2 to 6 options.'
  if (req.product.skus && req.product.skus.length > 20) return 'Too many SKUs (max 20).'
  req.decision.question = clip(req.decision.question)
  for (const v of vs) {
    v.label = clip(v.label).slice(0, 120)
    v.description = clip(v.description)
  }
  for (const k of ['name', 'category', 'description', 'prices', 'channels', 'claims', 'knownNumbers'] as const)
    if (req.product[k] !== undefined) (req.product as Record<string, unknown>)[k] = clip(req.product[k])
  req.product.images = undefined // never sent to the LLM; keep request small
  req.product.stage = (['idea', 'launched', 'scaling'] as const).includes(req.product.stage) ? req.product.stage : 'launched'
  req.product.skus = req.product.skus?.map((k) => ({
    id: clip(k.id).slice(0, 40), name: clip(k.name).slice(0, 120), price: Number(k.price) || 0,
    currency: clip(k.currency ?? '₹').slice(0, 4), notes: clip(k.notes).slice(0, 300)
  }))
  for (const v of vs) v.id = clip(v.id).slice(0, 20)
  if (req.cutoffDate && !/^\d{4}-\d{2}-\d{2}$/.test(req.cutoffDate)) return 'Bad cutoff date.'
  for (const f of Object.values(req.market)) {
    if (!f || typeof f !== 'object') return 'Bad market field.'
    f.value = typeof f.value === 'number' ? f.value : clip(f.value)
    f.source = (['user', 'researched', 'assumed'] as const).includes(f.source) ? f.source : 'assumed'
    f.evidence = undefined
  }
  if (JSON.stringify(req).length > 60_000) return 'Request too large.'
  return null
}

export function checkRequest(req: RunRequest): { ok: true } | { ok: false; reason: string } {
  return checkText([req.decision.question, ...req.decision.variants.map((v) => `${v.label} ${v.description}`), req.market.targetBuyer.value, req.product.description].join(' \n '))
}
