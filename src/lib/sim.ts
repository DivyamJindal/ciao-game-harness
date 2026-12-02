// Agora multiverse engine: client-side Monte Carlo over mindsets x variants x weeks.
// Pure + synchronous + deterministic for a given seed. See MODEL NOTES below.
//
// MODEL NOTES (per world):
//  1. Shares ~ Dirichlet(50 * share). Elasticity ~ U(band). Bass p,q jittered +/-30%.
//     Competitor responds with prob knobs.competitorMatchProb ?? recipe.competitorMatchProb.
//  2. Panel probs ~ Dirichlet(probs * k), k = 4 + 60 * (1 - spread): disagreement widens the draw.
//  3. Stated -> action: more/less/switch * intentToAction * (1 - 0.4 * habit); remainder -> "same".
//  4. Price (reference-price loss aversion): the panel already reacted to the variant's price, so it is
//     primary. The price model (elasticity split asymmetrically around psych.refPrice: loss side weight
//     2λ/(1+λ), gain side 2/(1+λ), ratio = λ) nudges the panel's implied volume 30% of the way towards
//     the price-model volume. Any *extra* price delta from the knob (which the panel never saw) is
//     applied 100% through the price model.
//  5. Weekly: baseline buyers = marketSize * share * 10% penetration, 1 unit/buyer/week. Effects ramp in
//     (1 - e^{-t/2}). Switchers leave, "more" buy 1.5x, "less" 0.5x, 0.5%/wk organic churn.
//     New buyers follow Bass (annual p,q -> weekly, ceiling 40% penetration), scaled by variant appeal.
//  6. World-level noise: intentToAction x U(0.6,1.4), base penetration x lognormal(0.12), weekly shocks x lognormal(0.06).
//  7. Competitor response (non-status-quo variants): switching *0.6, "more" *0.7, adoption *0.8.
//     Promo depth: first 4 weeks at (1 - depth) price with a gain-side demand lift and extra trial.
import type { SimInput, SimOutput, VariantSim, Band, Sensitivity, Variant, Mindset, PanelCell } from './types'

const BASE_PEN = 0.1
const CAP_PEN = 0.4
const ORGANIC_CHURN = 0.005
const PRICE_BLEND = 0.3
const PROMO_WEEKS = 4

// ---------- RNG ----------
function mulberry32(a: number) {
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const mix = (a: number, b: number) => Math.imul(a ^ (b + 0x9e3779b9 + (a << 6) + (a >>> 2)), 0x85ebca6b) >>> 0
type Rng = () => number
function normal(r: Rng) {
  const u = r() || 1e-12
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r())
}
function gamma(r: Rng, a: number): number {
  if (a < 1) return gamma(r, a + 1) * Math.pow(r() || 1e-12, 1 / a)
  const d = a - 1 / 3, c = 1 / Math.sqrt(9 * d)
  for (;;) {
    let x, v
    do { x = normal(r); v = 1 + c * x } while (v <= 0)
    v = v * v * v
    const u = r()
    if (u < 1 - 0.0331 * x * x * x * x || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v
  }
}
function dirichlet(r: Rng, alphas: number[]) {
  const g = alphas.map(a => gamma(r, Math.max(a, 1e-3)))
  const s = g.reduce((x, y) => x + y, 0) || 1
  return g.map(x => x / s)
}

// ---------- helpers ----------
export function quantile(sorted: ArrayLike<number>, q: number) {
  const n = sorted.length
  if (!n) return 0
  const i = (n - 1) * q, lo = Math.floor(i), hi = Math.ceil(i)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo)
}
function band(values: Float64Array): Band {
  const s = Float64Array.from(values).sort()
  return { p10: quantile(s, 0.1), p50: quantile(s, 0.5), p90: quantile(s, 0.9) }
}
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))

/** Demand multiplier for a price move `dp` (fraction), with loss aversion around the reference price. */
export function priceMultiplier(basePrice: number, dp: number, m: Mindset, elasticity: number, lambda: number) {
  if (!dp) return 1
  const ref = m.psych.refPrice > 0 ? m.psych.refPrice : basePrice
  const lossW = (2 * lambda) / (1 + lambda), gainW = 2 / (1 + lambda)
  const v = (p: number) => { const x = (p - ref) / ref; return x > 0 ? lossW * x : gainW * x }
  const perceived = (v(basePrice * (1 + dp)) - v(basePrice)) * (ref / basePrice) // back to "pct of base" units
  return Math.exp(elasticity * perceived)
}

/** Shift action probs so implied volume changes by `delta` (volume: more 1.5, same 1, less 0.5, switch 0). */
function shiftVolume(p: { more: number; same: number; less: number; switch: number }, delta: number) {
  if (delta < 0) {
    const m = Math.min(-delta, p.same / 1.5) // take from "same": switch += m/2, less += m  =>  vol -= m
    p.same -= 1.5 * m; p.switch += m / 2; p.less += m
    const rest = -delta - m // still short: convert "more" into "less"
    if (rest > 0) { const k = Math.min(rest, p.more); p.more -= k; p.less += k }
  } else if (delta > 0) {
    const m = Math.min(2 * delta, p.same)
    p.same -= m; p.more += m
  }
}

type Overrides = { ita?: number; lam?: number; elas?: number; cmp?: number; share?: { idx: number; mul: number } }
type Core = { totals: Float64Array[]; retention: Float64Array[]; buyers: Float32Array[]; revenue: Float32Array[]; switchSum: Float64Array[]; retSum: Float64Array[] }

const NEUTRAL = { more: 0, same: 1, less: 0, switch: 0 }

function runCore(input: SimInput, seed: number, variantIdx: number[], worlds: number, ov: Overrides = {}): Core {
  const { mindsets, variants, recipe, marketSize, basePrice } = input
  const W = Math.max(1, Math.round(input.weeks)), M = mindsets.length, V = variantIdx.length
  const knobs = input.knobs ?? {}
  const ita = clamp(recipe.intentToAction * (ov.ita ?? 1), 0, 1)
  const cmpP = clamp((knobs.competitorMatchProb ?? recipe.competitorMatchProb) * (ov.cmp ?? 1), 0, 1)
  const promo = clamp(knobs.promoDepthPct ?? 0, 0, 90) / 100
  const knobDp = (knobs.priceDeltaPct ?? 0) / 100
  const cell = new Map<string, PanelCell>()
  for (const c of input.panel) cell.set(c.mindsetId + '|' + c.variantId, c)

  let shareBase = mindsets.map(m => m.share)
  if (ov.share) { shareBase = shareBase.map((s, i) => (i === ov.share!.idx ? s * ov.share!.mul : s)) }
  const sSum = shareBase.reduce((a, b) => a + b, 0) || 1
  shareBase = shareBase.map(s => s / sSum)

  const out: Core = {
    totals: variantIdx.map(() => new Float64Array(worlds)),
    retention: variantIdx.map(() => new Float64Array(worlds)),
    buyers: variantIdx.map(() => new Float32Array(worlds * W)),
    revenue: variantIdx.map(() => new Float32Array(worlds * W)),
    switchSum: variantIdx.map(() => new Float64Array(M)),
    retSum: variantIdx.map(() => new Float64Array(M))
  }
  const ramp = Array.from({ length: W }, (_, t) => 1 - Math.exp(-(t + 1) / 2))
  const shock = new Float64Array(W), elas = new Float64Array(M), bp = new Float64Array(M), bq = new Float64Array(M)

  for (let w = 0; w < worlds; w++) {
    const r = mulberry32(mix(seed, w))
    const shares = dirichlet(r, shareBase.map(s => 50 * s))
    for (let m = 0; m < M; m++) {
      const [a, b] = mindsets[m].psych.elasticity
      elas[m] = (Math.min(a, b) + r() * Math.abs(b - a)) * (ov.elas ?? 1)
      bp[m] = mindsets[m].psych.bassP * (0.7 + 0.6 * r())
      bq[m] = mindsets[m].psych.bassQ * (0.7 + 0.6 * r())
    }
    const competitor = r() < cmpP
    // world-level calibration uncertainty: how much stated intent turns into action, how big the base is
    const itaW = clamp(ita * (0.6 + 0.8 * r()), 0, 1)
    const penW = BASE_PEN * Math.exp(0.12 * normal(r))
    for (let t = 0; t < W; t++) shock[t] = Math.exp(0.06 * normal(r)) // weekly demand shocks (weather, events), shared by variants

    for (let vi = 0; vi < V; vi++) {
      const v = variants[variantIdx[vi]]
      const vr = mulberry32(mix(mix(seed, w), 1000 + variantIdx[vi]))
      const sq = !!v.isStatusQuo
      const dpV = (v.priceChangePct ?? 0) / 100
      const dpT = sq ? dpV : dpV + knobDp
      const price = basePrice * (1 + dpT)
      const comp = competitor && !sq
      let total = 0, retained0 = 0, base0 = 0
      const bOff = w * W
      for (let m = 0; m < M; m++) {
        const ms = mindsets[m]
        const c = cell.get(ms.id + '|' + v.id)
        const mean = c?.probs ?? NEUTRAL
        const k = 4 + 60 * (1 - clamp(c?.spread ?? 0.3, 0, 1))
        const [dm, , dl, dsw] = c ? dirichlet(vr, [mean.more * k + 0.05, mean.same * k + 0.05, mean.less * k + 0.05, mean.switch * k + 0.05]) : [0, 1, 0, 0]
        const damp = itaW * (1 - 0.4 * clamp(ms.psych.habit, 0, 1))
        const p = { more: dm * damp, less: dl * damp, switch: dsw * damp, same: 0 }
        p.same = Math.max(0, 1 - p.more - p.less - p.switch)
        const lam = Math.max(1, ms.psych.lossAversion * (ov.lam ?? 1))
        const panelVol = 1 + 0.5 * p.more - 0.5 * p.less - p.switch
        const dV = priceMultiplier(basePrice, dpV, ms, elas[m], lam)
        const dT = priceMultiplier(basePrice, dpT, ms, elas[m], lam)
        shiftVolume(p, (dpV ? PRICE_BLEND * (dV - panelVol) : 0) + (dT - dV))
        if (comp) { p.switch *= 0.6; p.more *= 0.7 }
        p.same = Math.max(0, 1 - p.more - p.less - p.switch)

        const N = marketSize * shares[m]
        const B0 = N * penW
        const Mpot = N * CAP_PEN
        const freqStay = p.switch < 1 ? 0.5 * (p.more - p.less) / (1 - p.switch) : 0
        const promoLift = promo ? Math.exp(-elas[m] * promo * (2 / (1 + lam))) : 1
        const appeal = Math.max(0, 1 + 2 * (p.more - p.switch - 0.5 * p.less)) * dT * (comp ? 0.8 : 1)
        let adopters = 0
        let cohort = B0
        for (let t = 0; t < W; t++) {
          const inPromo = !sq && promo > 0 && t < PROMO_WEEKS
          const organic = Math.pow(1 - ORGANIC_CHURN, t + 1)
          cohort = B0 * (1 - p.switch * ramp[t]) * organic
          const A = cohort + adopters
          const pp = bp[m] * (inPromo ? 1 + 3 * promo : 1)
          const newA = Math.max(0, ((pp + bq[m] * A / Mpot) * (Mpot - A)) / 52) * appeal
          adopters = adopters * (1 - ORGANIC_CHURN) + newA
          const buyers = (cohort + adopters) * shock[t]
          const freq = (1 + ramp[t] * freqStay) * (inPromo ? promoLift : 1)
          const rev = buyers * freq * price * (inPromo ? 1 - promo : 1)
          out.buyers[vi][bOff + t] += buyers
          out.revenue[vi][bOff + t] += rev
          total += rev
        }
        retained0 += cohort; base0 += B0
        out.switchSum[vi][m] += p.switch
        out.retSum[vi][m] += cohort / (B0 || 1)
      }
      out.totals[vi][w] = total
      out.retention[vi][w] = retained0 / (base0 || 1)
    }
  }
  return out
}

const sqIndex = (variants: Variant[]) => Math.max(0, variants.findIndex(v => v.isStatusQuo))

function indexP50(core: Core, vi: number, sqi: number) {
  const n = core.totals[vi].length, idx = new Float64Array(n)
  for (let w = 0; w < n; w++) idx[w] = (100 * core.totals[vi][w]) / (core.totals[sqi][w] || 1)
  return band(idx).p50
}

export function simulate(input: SimInput, seed = 7): SimOutput {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now()
  const { variants, mindsets } = input
  const W = Math.max(1, Math.round(input.weeks)), N = Math.max(10, Math.round(input.worlds))
  const sqi = sqIndex(variants)
  const core = runCore(input, seed, variants.map((_, i) => i), N)

  const sims: VariantSim[] = variants.map((v, vi) => {
    const idx = new Float64Array(N)
    let wins = 0
    for (let w = 0; w < N; w++) {
      idx[w] = (100 * core.totals[vi][w]) / (core.totals[sqi][w] || 1)
      if (core.totals[vi][w] > core.totals[sqi][w]) wins++
    }
    const col = new Float64Array(N)
    const weekly = { buyers: [] as Band[], revenue: [] as Band[] }
    for (let t = 0; t < W; t++) {
      for (let w = 0; w < N; w++) col[w] = core.buyers[vi][w * W + t]
      weekly.buyers.push(band(col))
      for (let w = 0; w < N; w++) col[w] = core.revenue[vi][w * W + t]
      weekly.revenue.push(band(col))
    }
    const samples = Math.min(40, N)
    return {
      variantId: v.id,
      weekly,
      totalRevenue: band(core.totals[vi]),
      revenueIndex: vi === sqi ? { p10: 100, p50: 100, p90: 100 } : band(idx),
      retention: band(core.retention[vi]),
      winProb: vi === sqi ? 0 : wins / N,
      perMindset: mindsets.map((m, mi) => ({ mindsetId: m.id, retention: core.retSum[vi][mi] / N, switchRate: core.switchSum[vi][mi] / N })),
      sampleWorlds: Array.from({ length: samples }, (_, s) => {
        const w = Math.floor((s * N) / samples)
        return Array.from(core.revenue[vi].subarray(w * W, w * W + W), x => Math.round(x))
      })
    }
  })

  const ranked = sims.filter((_, i) => i !== sqi).sort((a, b) => b.revenueIndex.p50 - a.revenueIndex.p50)
  const winner = ranked.find(s => s.winProb > 0.5)
  const bestVariantId = winner?.variantId ?? variants[sqi]?.id ?? ''

  // Tornado: on the recommended variant (or the top challenger if status quo wins), common random numbers.
  const focus = winner ?? ranked[0]
  const sensitivity: Sensitivity[] = []
  if (focus) {
    const fi = variants.findIndex(v => v.id === focus.variantId)
    const sub = [sqi, fi], SW = Math.min(N, 400)
    const at = (ov: Overrides) => indexP50(runCore(input, seed, sub, SW, ov), 1, 0)
    const swing = (param: string, lo: Overrides, hi: Overrides) => sensitivity.push({ param, low: at(lo), high: at(hi) })
    swing('Intent→action discount', { ita: 0.5 }, { ita: 1.5 })
    swing('Loss aversion (λ)', { lam: 0.5 }, { lam: 1.5 })
    swing('Price elasticity', { elas: 0.5 }, { elas: 1.5 })
    swing('Competitor match chance', { cmp: 0.5 }, { cmp: 1.5 })
    mindsets.forEach((m, i) => swing(`${m.name} share`, { share: { idx: i, mul: 0.5 } }, { share: { idx: i, mul: 1.5 } }))
    sensitivity.sort((a, b) => Math.abs(b.high - b.low) - Math.abs(a.high - a.low))
  }
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now()
  return { variants: sims, sensitivity, bestVariantId, ms: Math.round(t1 - t0) }
}

// ---------- plain-English readings (templated from numbers, no LLM) ----------
export function money(x: number, currency = '₹') {
  const a = Math.abs(x), s = x < 0 ? '-' : ''
  const f = (n: number) => (n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1).replace(/\.0$/, '') : n.toFixed(1).replace(/\.0$/, ''))
  if (currency === '₹') {
    if (a >= 1e7) return `${s}₹${f(a / 1e7)}Cr`
    if (a >= 1e5) return `${s}₹${f(a / 1e5)}L`
    if (a >= 1e3) return `${s}₹${f(a / 1e3)}K`
    return `${s}₹${Math.round(a)}`
  }
  if (a >= 1e9) return `${s}${currency}${f(a / 1e9)}B`
  if (a >= 1e6) return `${s}${currency}${f(a / 1e6)}M`
  if (a >= 1e3) return `${s}${currency}${f(a / 1e3)}K`
  return `${s}${currency}${Math.round(a)}`
}
export const pct = (x: number) => `${Math.round(x * 100)}%`
export const fmtInt = (x: number) => Math.round(x).toLocaleString('en-IN')

export type Explanation = {
  headline: string
  fan: Record<string, string>
  grid: string
  tornado: string
  mindsets: Record<string, string>
}

export function explain(sim: SimOutput, variants: Variant[], currency = '₹', mindsets: Mindset[] = []): Explanation {
  const label = (id: string) => variants.find(v => v.id === id)?.label ?? id
  const sq = variants.find(v => v.isStatusQuo) ?? variants[0]
  const weeks = sim.variants[0]?.weekly.revenue.length ?? 0
  const best = sim.variants.find(v => v.variantId === sim.bestVariantId)
  const challengers = sim.variants.filter(v => v.variantId !== sq?.id).sort((a, b) => b.revenueIndex.p50 - a.revenueIndex.p50)
  const top = challengers[0]

  const fan: Record<string, string> = {}
  const ms: Record<string, string> = {}
  for (const v of sim.variants) {
    const t = v.totalRevenue
    fan[v.variantId] = `In 80% of futures, ${label(v.variantId)} earns between ${money(t.p10, currency)} and ${money(t.p90, currency)} over ${weeks} weeks (most likely ${money(t.p50, currency)}).`
    const w = (id: string) => mindsets.find(m => m.id === id)?.share ?? 1 // weight by size: lost buyers, not just rate
    const pm = [...v.perMindset].sort((a, b) => b.switchRate * w(b.mindsetId) - a.switchRate * w(a.mindsetId))
    const worst = pm[0], name = (id: string) => mindsets.find(m => m.id === id)?.name ?? id
    ms[v.variantId] = worst && worst.switchRate > 0.005
      ? `${name(worst.mindsetId)} are the weak spot: about ${pct(worst.switchRate)} of them walk away under ${label(v.variantId)}, and ${pct(worst.retention)} are still buying by week ${weeks}.`
      : `Every mindset mostly stays put under ${label(v.variantId)}; churn is negligible.`
  }

  const headline = best && best.variantId !== sq?.id
    ? `${label(best.variantId)} beats today in ${pct(best.winProb)} of futures (revenue index ${Math.round(best.revenueIndex.p50)} vs 100).`
    : top
      ? `No option reliably beats today: the best challenger, ${label(top.variantId)}, wins in only ${pct(top.winProb)} of futures.`
      : `Only the status quo was simulated.`

  const grid = top
    ? `${label(top.variantId)} has the highest typical outcome (index ${Math.round(top.revenueIndex.p50)}; 80% range ${Math.round(top.revenueIndex.p10)}–${Math.round(top.revenueIndex.p90)}). ${top.winProb > 0.5 ? 'It beats' : 'It only beats'} today in ${pct(top.winProb)} of futures.`
    : headline

  let tornado = 'Not enough variants to test sensitivity.'
  const s = sim.sensitivity[0]
  const focus = best && best.variantId !== sq?.id ? best : top
  if (s && focus) {
    const base = focus.revenueIndex.p50, name = label(focus.variantId)
    const lowSide = s.low < s.high ? 'lower' : 'higher', hiSide = lowSide === 'lower' ? 'higher' : 'lower'
    const lo = Math.min(s.low, s.high), hi = Math.max(s.low, s.high)
    const what = s.param.endsWith(' share') ? `how many ${s.param.replace(/ share$/, '')} there are` : s.param.toLowerCase()
    if (base > 100 && lo < 100) tornado = `The result is most sensitive to ${what}: if it is 50% ${lowSide}, ${name}'s edge disappears (index ${Math.round(lo)}).`
    else if (base < 100 && hi > 100) tornado = `The result is most sensitive to ${what}: if it is 50% ${hiSide}, ${name} would beat today (index ${Math.round(hi)}).`
    else tornado = `The result is most sensitive to ${what}, which moves ${name} between ${Math.round(lo)} and ${Math.round(hi)}; the call holds either way.`
  }
  return { headline, fan, grid, tornado, mindsets: ms }
}
