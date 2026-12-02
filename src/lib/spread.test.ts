// Runnable self-check: npx tsx src/lib/spread.test.ts
import assert from 'node:assert/strict'
import { simulate } from './sim'
import { deriveSpread, reactionMatrix } from './spread'
import { DEMO_INPUT } from '../components/sim/demo-input'
import type { SimInput } from './types'
import { buildLayout } from '../components/sim/spread-layout'

const cases: SimInput[] = [
  DEMO_INPUT,
  { ...DEMO_INPUT, weeks: 26, worlds: 500, knobs: { priceDeltaPct: 10, promoDepthPct: 20, competitorMatchProb: 0.8 } },
  { ...DEMO_INPUT, weeks: 4, worlds: 5000, knobs: { priceDeltaPct: -15 } }
]
for (const input of cases) {
  const sim = simulate(input)
  for (const v of sim.variants) {
    const s = deriveSpread(input, sim, v.variantId)!
    assert.equal(s.totals.length, input.weeks + 1, 'weeks + 1 frames')
    // frame totals equal the simulator's weekly P50 buyers
    s.totals.forEach((t, f) => { if (f) assert.ok(Math.abs(t.buyers - v.weekly.buyers[f - 1].p50) < 1e-6 * t.buyers, `P50 match ${v.variantId} w${f}`) })
    // week 0 is today's base
    assert.ok(Math.abs(s.totals[0].buyers - input.marketSize * 0.1) < 1e-6, 'week 0 = 10% of market')
    // last-week cohort share equals the simulator's per-mindset retention (up to the median-noise rescale)
    for (const m of s.mindsets) {
      const r = v.perMindset.find(p => p.mindsetId === m.mindsetId)!
      const mine = m.frames[s.weeks].kept
      assert.ok(Math.abs(mine - r.retention) < 1e-9, `retention ${v.variantId}/${m.mindsetId}: ${mine} vs ${r.retention}`)
      assert.ok(Math.abs(m.frames[s.weeks].cohort / m.base - r.retention) < 0.02, 'rescaled cohort stays within the median noise')
      for (const c of m.frames) assert.ok(c.buyers >= 0 && c.newAdopters >= 0 && c.lost >= 0 && c.more + c.less <= c.cohort + 1e-9 && c.buyers <= m.reachable)
    }
    assert.ok(s.calibration.maxRescale < 0.02, `rescale stays near 1: ${s.calibration.maxRescale}`)
    console.log(`${input.weeks}wk ${v.variantId}: k=${s.calibration.k.toFixed(2)} maxRescale=${(s.calibration.maxRescale * 100).toFixed(2)}%  end buyers ${Math.round(s.totals[s.weeks].buyers)}  adopters ${Math.round(s.mindsets.reduce((a, m) => a + m.frames[s.weeks].adopters, 0))}`)
  }
}
for (const r of reactionMatrix(DEMO_INPUT)) assert.ok(Math.abs(r.more + r.same + r.less + r.switch - 1) < 1e-9 && Math.abs(r.net) <= 1)

// map layout: any mindset count, skewed shares, long names, single and compare widths
const LONG = ['Quick-commerce impulse buyers', 'Deal hunters', 'Health-conscious label readers', 'Office regulars', 'Weekend explorers', 'Skeptics', 'Gifting occasion shoppers', 'Students']
const mixes = [[0.5, 0.3, 0.2], [0.7, 0.2, 0.1], [0.4, 0.3, 0.2, 0.1], [0.28, 0.22, 0.18, 0.17, 0.1, 0.05], [0.5, 0.2, 0.1, 0.08, 0.06, 0.04, 0.02], Array(8).fill(1 / 8)]
let minFill = 1
for (const shares of mixes) for (const [w, h] of [[420, 430], [505, 430], [640, 430], [820, 470], [1040, 470], [1100, 470]]) {
  const L = buildLayout(shares, shares.map(() => 0.25), LONG, w, h)
  assert.ok(L, `layout exists for ${shares.length} mindsets at ${w}px`)
  const fill = L.blobs.reduce((a, b) => a + Math.PI * b.R * b.R, 0) / (w * h)
  minFill = Math.min(minFill, fill)
  assert.ok(fill > 0.2, `blobs fill the box: ${shares.length} mindsets at ${w}px -> ${fill.toFixed(2)}`)
  assert.ok(L.x.length >= 2500 && L.x.length <= 4000, `dot count ${L.x.length} for ${shares.length} mindsets at ${w}px`)
  L.regions.forEach((r, m) => assert.ok(Math.abs(r.n / L.x.length - shares[m]) < 0.03 && r.nB > 0, `region size tracks share (${shares.length} mindsets, ${w}px, #${m}: ${(r.n / L.x.length).toFixed(3)} vs ${shares[m]})`))
}
console.log(`layout sweep ok, min fill ${(minFill * 100).toFixed(0)}%`)
console.log('spread self-check passed')
