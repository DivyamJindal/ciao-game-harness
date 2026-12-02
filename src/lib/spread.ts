// Market spread: per-week, per-mindset buyer counts for the "Market spread" map and heatmaps.
// Pure helper over SimInput + SimOutput. It does NOT re-run the Monte Carlo and adds no new randomness.
//
// DERIVATION (the simulator only reports total weekly buyers, plus one retention and one switch rate per mindset):
//  1. Frames. Frame 0 is today (before the change): B0_m = marketSize * share_m * 10% base penetration.
//     Frame t+1 is the simulator's week index t, so there are weeks + 1 frames.
//  2. Existing buyers (EXACT). In sim.ts the baseline cohort is linear in the switch probability, so the mean
//     across worlds is cohort_m(t) / B0_m = (1 - switchRate_m * ramp_t) * 0.995^(t+1), with ramp_t = 1 - e^{-(t+1)/2}
//     and switchRate_m = VariantSim.perMindset.switchRate. At the last week this equals perMindset.retention
//     (asserted in spread.test.ts).
//  3. New adopters (RECONSTRUCTED). Adopters are not in SimOutput. We replay the simulator's Bass recursion once,
//     deterministically, at mean parameters (bassP, bassQ, mid elasticity, expected competitor effect, promo,
//     appeal from the discounted panel and the simulator's switch rate). That gives a smooth shape a_m(t).
//     One scalar k per variant then calibrates it to the simulator: least squares of
//     P50 buyers(t) - sum_m cohort_m(t)  ~=  k * sum_m a_m(t).
//  4. Reconcile to the median. Each week everything is multiplied by s(t) = P50(t) / (sum cohort + k * sum a),
//     so the frame total equals the simulator's weekly P50 buyers exactly. s(t) only absorbs the sampling noise
//     of the median (about 0.1-0.4% at 2,000+ worlds, up to ~1.2% at 500 worlds x 26 weeks; reported as
//     calibration.maxRescale). Because of that rescale, `kept` (the exact, unscaled share of today's buyers still
//     buying) is carried separately and is what the UI shows as a percentage.
//  5. Flows. New this week = Bass inflow * k * s(t). Lost this week = cohort decline (switching + 0.5%/wk organic
//     churn) + adopter churn, * s(t).
//  6. More / less among stayers (APPROXIMATE, never affects counts): panel share * intentToAction * (1 - 0.4 * habit),
//     ramped in like the simulator. The simulator's later price nudge on this split is not exported, so it is omitted.
import type { Band, PanelCell, SimInput, SimOutput } from './types'
import { priceMultiplier } from './sim'

// Mirrors of unexported constants in sim.ts (MODEL NOTES 5 and 7). spread.test.ts fails if they drift.
const BASE_PEN = 0.1
const CAP_PEN = 0.4
const ORGANIC_CHURN = 0.005
const PROMO_WEEKS = 4
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))

export type SpreadCell = {
  buyers: number // cohort + adopters
  cohort: number // today's buyers still buying
  kept: number // cohort as a share of today's buyers, exact simulator mean (no median rescale)
  adopters: number // buyers won since week 0
  newAdopters: number // joined this week
  lost: number // left this week
  more: number // of cohort: buying more (approximate split)
  less: number // of cohort: buying less (approximate split)
}
export type SpreadMindset = {
  mindsetId: string
  name: string
  share: number
  size: number // all buyers of this mindset in the market
  reachable: number // simulator's adoption ceiling (40% of size): the dots on the map
  base: number // buying today
  switchRate: number // simulator's per-mindset switch rate
  frames: SpreadCell[] // 0..weeks
}
export type SpreadTotal = { buyers: number; band: Band | null; revenue: Band; newAdopters: number; lost: number }
export type Spread = {
  variantId: string
  weeks: number
  mindsets: SpreadMindset[]
  totals: SpreadTotal[] // 0..weeks
  calibration: { k: number; maxRescale: number }
}

const cellKey = (m: string, v: string) => m + '|' + v

export function deriveSpread(input: SimInput, sim: SimOutput, variantId: string): Spread | null {
  const vs = sim.variants.find(v => v.variantId === variantId)
  const variant = input.variants.find(v => v.id === variantId)
  if (!vs || !variant) return null
  const W = vs.weekly.buyers.length
  const knobs = input.knobs ?? {}
  const sq = !!variant.isStatusQuo
  const ita = clamp(input.recipe.intentToAction, 0, 1)
  const cmpP = sq ? 0 : clamp(knobs.competitorMatchProb ?? input.recipe.competitorMatchProb, 0, 1)
  const promo = sq ? 0 : clamp(knobs.promoDepthPct ?? 0, 0, 90) / 100
  const dp = ((variant.priceChangePct ?? 0) + (sq ? 0 : knobs.priceDeltaPct ?? 0)) / 100
  const panel = new Map<string, PanelCell>()
  for (const c of input.panel) panel.set(cellKey(c.mindsetId, c.variantId), c)
  const shareSum = input.mindsets.reduce((a, m) => a + m.share, 0) || 1

  // mean-field replay, unscaled
  const raw = input.mindsets.map(m => {
    const share = m.share / shareSum
    const size = input.marketSize * share
    const B0 = size * BASE_PEN, cap = size * CAP_PEN
    const sw = vs.perMindset.find(p => p.mindsetId === m.id)?.switchRate ?? 0
    const probs = panel.get(cellKey(m.id, variantId))?.probs
    const damp = ita * (1 - 0.4 * clamp(m.psych.habit, 0, 1))
    const more = (probs?.more ?? 0) * damp * (1 - 0.3 * cmpP), less = (probs?.less ?? 0) * damp
    const lam = Math.max(1, m.psych.lossAversion)
    const elas = (m.psych.elasticity[0] + m.psych.elasticity[1]) / 2
    const appeal = Math.max(0, 1 + 2 * (more - sw - 0.5 * less)) * priceMultiplier(input.basePrice, dp, m, elas, lam) * (1 - 0.2 * cmpP)
    const cohort = [B0], adopters = [0], inflow = [0]
    let a = 0
    for (let t = 0; t < W; t++) {
      const ramp = 1 - Math.exp(-(t + 1) / 2)
      const c = B0 * (1 - sw * ramp) * Math.pow(1 - ORGANIC_CHURN, t + 1)
      const A = c + a
      const p = m.psych.bassP * (promo > 0 && t < PROMO_WEEKS ? 1 + 3 * promo : 1)
      const n = Math.max(0, ((p + (m.psych.bassQ * A) / cap) * (cap - A)) / 52) * appeal
      a = a * (1 - ORGANIC_CHURN) + n
      cohort.push(c); adopters.push(a); inflow.push(n)
    }
    return { m, share, size, B0, cap, sw, more, less, cohort, adopters, inflow }
  })

  // calibrate adopters to the simulator's median: one scalar for the whole variant
  let num = 0, den = 0
  const sumAt = (key: 'cohort' | 'adopters', f: number) => raw.reduce((s, r) => s + r[key][f], 0)
  for (let f = 1; f <= W; f++) {
    const a = sumAt('adopters', f)
    num += (vs.weekly.buyers[f - 1].p50 - sumAt('cohort', f)) * a
    den += a * a
  }
  const k = den > 0 ? clamp(num / den, 0, 4) : 0
  const scale = [1]
  let maxRescale = 0
  for (let f = 1; f <= W; f++) {
    const s = vs.weekly.buyers[f - 1].p50 / (sumAt('cohort', f) + k * sumAt('adopters', f) || 1)
    scale.push(s)
    maxRescale = Math.max(maxRescale, Math.abs(s - 1))
  }

  const mindsets: SpreadMindset[] = raw.map(r => ({
    mindsetId: r.m.id, name: r.m.name, share: r.share, size: r.size, reachable: r.cap, base: r.B0, switchRate: r.sw,
    frames: r.cohort.map((c, f) => {
      const s = scale[f], ramp = f ? 1 - Math.exp(-f / 2) : 0
      const cohort = c * s, adopters = k * r.adopters[f] * s
      const stay = r.sw < 1 ? 1 / (1 - r.sw * ramp) : 0 // the panel split is over all of today's buyers; rescale to those who stayed
      return {
        buyers: cohort + adopters, cohort, adopters, kept: c / r.B0,
        newAdopters: k * r.inflow[f] * s,
        lost: f ? (r.cohort[f - 1] - c + ORGANIC_CHURN * k * r.adopters[f - 1]) * s : 0,
        more: cohort * Math.min(1, r.more * ramp * stay),
        less: cohort * Math.min(1, r.less * ramp * stay)
      }
    })
  }))
  const totals: SpreadTotal[] = scale.map((_, f) => {
    const sum = (key: 'buyers' | 'newAdopters' | 'lost') => mindsets.reduce((s, m) => s + m.frames[f][key], 0)
    const rev0 = sum('buyers') * input.basePrice // today: 1 unit per buyer per week at the base price
    return {
      buyers: sum('buyers'),
      band: f ? vs.weekly.buyers[f - 1] : null,
      revenue: f ? vs.weekly.revenue[f - 1] : { p10: rev0, p50: rev0, p90: rev0 },
      newAdopters: sum('newAdopters'),
      lost: sum('lost')
    }
  })
  return { variantId, weeks: W, mindsets, totals, calibration: { k, maxRescale } }
}

// ---------- reaction matrix (mindset x option) ----------
export type Reaction = { mindsetId: string; variantId: string; more: number; same: number; less: number; switch: number; net: number; quotes: string[]; samples: number; missing: boolean }

/** Panel reaction after the intent→action discount (sim.ts MODEL NOTE 3 at its mean): stated more/less/switch
 *  * intentToAction * (1 - 0.4 * habit), remainder to "same". net = more - less - switch.
 *  The simulator's later price-model nudge and competitor response are not included. */
export function reactionMatrix(input: SimInput): Reaction[] {
  const ita = clamp(input.recipe.intentToAction, 0, 1)
  const panel = new Map<string, PanelCell>()
  for (const c of input.panel) panel.set(cellKey(c.mindsetId, c.variantId), c)
  return input.mindsets.flatMap(m => input.variants.map(v => {
    const c = panel.get(cellKey(m.id, v.id))
    const damp = ita * (1 - 0.4 * clamp(m.psych.habit, 0, 1))
    const more = (c?.probs.more ?? 0) * damp, less = (c?.probs.less ?? 0) * damp, sw = (c?.probs.switch ?? 0) * damp
    return { mindsetId: m.id, variantId: v.id, more, less, switch: sw, same: Math.max(0, 1 - more - less - sw), net: more - less - sw, quotes: c?.quotes ?? [], samples: c?.samples ?? 0, missing: !c }
  }))
}
