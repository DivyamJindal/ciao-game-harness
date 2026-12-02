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

export function checkRequest(req: RunRequest): { ok: true } | { ok: false; reason: string } {
  return checkText([req.decision.question, ...req.decision.variants.map((v) => `${v.label} ${v.description}`), req.market.targetBuyer.value, req.product.description].join(' \n '))
}
