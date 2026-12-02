// Runnable self-check: npx tsx src/lib/sim.test.ts
import assert from 'node:assert/strict'
import { simulate, explain } from './sim'
import { DEMO_INPUT } from '../components/sim/demo-input'
import type { SimInput } from './types'

const big: SimInput = { ...DEMO_INPUT, weeks: 26, worlds: 2000 }
const out = simulate(big, 1)
console.log(`2000 worlds x 26 weeks x ${big.variants.length} variants x ${big.mindsets.length} mindsets: ${out.ms} ms`)

for (const v of out.variants) {
  const ordered = (b: { p10: number; p50: number; p90: number }) => b.p10 <= b.p50 && b.p50 <= b.p90
  assert.ok(ordered(v.totalRevenue) && ordered(v.revenueIndex) && ordered(v.retention), `bands ordered ${v.variantId}`)
  v.weekly.revenue.concat(v.weekly.buyers).forEach(b => assert.ok(ordered(b)))
  assert.ok(v.winProb >= 0 && v.winProb <= 1)
  for (const m of v.perMindset) assert.ok(m.retention >= 0 && m.retention <= 1 && m.switchRate >= 0 && m.switchRate <= 1, 'per-mindset probs sane')
  assert.ok(v.sampleWorlds.length === 40 && v.sampleWorlds[0].length === 26)
  console.log(`${v.variantId}: index ${v.revenueIndex.p10.toFixed(1)}/${v.revenueIndex.p50.toFixed(1)}/${v.revenueIndex.p90.toFixed(1)}  win ${(v.winProb * 100).toFixed(0)}%  retention ${(v.retention.p50 * 100).toFixed(1)}%`)
}
const sq = out.variants.find(v => v.variantId === 'V0')!
assert.ok(Math.abs(sq.revenueIndex.p50 - 100) < 1e-9, 'status quo index = 100')

// determinism
const again = simulate(big, 1)
assert.deepEqual(again.variants.map(v => v.totalRevenue), out.variants.map(v => v.totalRevenue), 'same seed, same result')
assert.notDeepEqual(simulate(big, 2).variants[1].totalRevenue, out.variants[1].totalRevenue, 'different seed differs')

// price hike with elastic mindsets lowers retention vs status quo, and more so when more elastic
const hike = out.variants.find(v => v.variantId === 'V1')!
assert.ok(hike.retention.p50 < sq.retention.p50, 'price hike lowers retention')
const elastic: SimInput = { ...big, mindsets: big.mindsets.map(m => ({ ...m, psych: { ...m.psych, elasticity: [-3.5, -2.5] as [number, number] } })) }
const knobHike = (inp: SimInput) => simulate({ ...inp, worlds: 500, knobs: { priceDeltaPct: 15 } }, 1).variants[1].retention.p50
assert.ok(knobHike(elastic) < knobHike(big), 'higher elasticity -> lower retention under extra price hike')
assert.ok(knobHike(big) < simulate({ ...big, worlds: 500 }, 1).variants[1].retention.p50, 'knob price hike lowers retention')

assert.ok(out.sensitivity.length === 4 + big.mindsets.length)
console.log('best:', out.bestVariantId, '| top sensitivity:', out.sensitivity.slice(0, 3).map(s => `${s.param} ${s.low.toFixed(1)}..${s.high.toFixed(1)}`).join('; '))
const ex = explain(out, big.variants, '₹', big.mindsets)
console.log(ex.headline); console.log(ex.fan[out.bestVariantId]); console.log(ex.grid); console.log(ex.tornado); console.log(ex.mindsets.V1)

const perf = simulate(big, 3)
assert.ok(perf.ms < 1000, `fast enough (${perf.ms} ms)`)
console.log('all checks passed')
