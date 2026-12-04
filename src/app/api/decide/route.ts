import { withCreds } from '@/lib/server/llm'
import { askJson } from '@/lib/server/llm'
import { limited } from '@/lib/server/ratelimit'
import { GUARDRAILS } from '@/lib/server/guardrails'
import type { DecideRequest, Verdict } from '@/lib/types'

export const maxDuration = 120

// Turns simulation numbers + evidence into an actionable verdict. Numbers come from the simulator, never the LLM.
export async function POST(request: Request): Promise<Response> {
  return withCreds(request, async () => {
    const rl = limited(request, 'decide', 10)
    if (rl) return rl
    const { product, market, decision, evidence, mindsets, sim } = (await request.json()) as DecideRequest
    const label = new Map(decision.variants.map((v) => [v.id, v.label]))
    const simText = sim.variants
      .map((v) => `${v.variantId} "${label.get(v.variantId)}": revenue index P10/P50/P90 = ${v.revenueIndex.p10.toFixed(0)}/${v.revenueIndex.p50.toFixed(0)}/${v.revenueIndex.p90.toFixed(0)}; beats status quo in ${(v.winProb * 100).toFixed(0)}% of futures; retention P50 ${(v.retention.p50 * 100).toFixed(0)}%; per mindset: ${v.perMindset.map((p) => `${mindsets.find((m) => m.id === p.mindsetId)?.name ?? p.mindsetId} keep ${(p.retention * 100).toFixed(0)}% switch ${(p.switchRate * 100).toFixed(0)}%`).join(', ')}`)
      .join('\n')
    const sens = sim.sensitivity.slice(0, 5).map((s) => `${s.param}: index ${s.low.toFixed(0)}..${s.high.toFixed(0)}`).join('; ')
    const verdict = await askJson<Verdict>({
      effort: 'medium',
      instructions: `You are the decision lead. Write an actionable verdict from the SIMULATION RESULTS and EVIDENCE. Rules: use only the numbers given (do not invent new numbers); cite evidence ids like [E3] in "why"; be honest about uncertainty (confidence low if bands overlap 100 or evidence is thin/unverified); recommend the simulator's best option unless evidence strongly contradicts it (then explain). The test plan must be a cheap real-world experiment (e.g. A/B in 2 stores or 10% of app users for 2-3 weeks) with a metric each. Kill criteria are concrete thresholds. "whatWouldChangeThis" comes from the sensitivity list.
  ${GUARDRAILS}
  JSON: {"headline","recommendedVariantId","confidence":"low|medium|high","why":[],"risks":[],"whatWouldChangeThis":[],"testPlan":[{"step","metric","duration"}],"killCriteria":[]}`,
      input: `PRODUCT: ${product.name}, ${product.prices}. MARKET: ${market.geography.value}; buyers: ${market.targetBuyer.value}; horizon ${market.horizonWeeks.value} weeks.\nDECISION: ${decision.question}\nSIMULATOR BEST: ${sim.bestVariantId}\nSIMULATION RESULTS (${sim.variants.length} options):\n${simText}\nSENSITIVITY: ${sens}\nEVIDENCE:\n${evidence.slice(0, 40).map((e) => `${e.id}${e.verified ? '' : ' (unverified)'} ${e.claim}`).join('\n')}`
    })
    return Response.json({ verdict })
  })
}
