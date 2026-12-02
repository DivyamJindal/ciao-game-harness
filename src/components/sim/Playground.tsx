'use client'
import { useDeferredValue, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { SimInput, SimOutput } from '@/lib/types'
import { simulate, explain, fmtInt } from '@/lib/sim'
import { FanChart } from './FanChart'
import { ScenarioGrid } from './ScenarioGrid'
import { Tornado } from './Tornado'
import { MindsetBars } from './MindsetBars'
import { SocietyGraph } from './SocietyGraph'
import { MarketSpread } from './MarketSpread'
import { Glass } from './ui'

type Props = { input: SimInput; currency?: string; seed?: number; onResult?: (sim: SimOutput) => void }

type Knobs = { priceDeltaPct: number; promoDepthPct: number; competitorMatchPct: number; weeks: number; worlds: number }

function Slider({ label, value, min, max, step, onChange, fmt, hint }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; fmt: (v: number) => string; hint?: string }) {
  const p = ((value - min) / (max - min)) * 100
  return (
    <label className="block">
      <div className="flex items-baseline justify-between text-xs">
        <span className="font-medium text-zinc-200">{label}</span>
        <span className="tabular-nums font-semibold text-zinc-100">{fmt(value)}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))}
        className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-full accent-zinc-900"
        style={{ background: `linear-gradient(to right, #10b981 ${p}%, #e4e4e7 ${p}%)` }} />
      {hint && <p className="mt-1 text-[11px] leading-snug text-zinc-400">{hint}</p>}
    </label>
  )
}

const noop = () => () => {}

/** Runs only in the browser: the sim is computed client-side (also avoids float/timing hydration mismatches). */
export function Playground(props: Props) {
  const client = useSyncExternalStore(noop, () => true, () => false)
  if (!client) return <div className="h-[900px] animate-pulse rounded-md border border-white/[0.06] bg-white/[0.03]" />
  return <PlaygroundInner {...props} />
}

function PlaygroundInner({ input, currency = '₹', seed = 7, onResult }: Props) {
  const defaults: Knobs = {
    priceDeltaPct: input.knobs?.priceDeltaPct ?? 0,
    promoDepthPct: input.knobs?.promoDepthPct ?? 0,
    competitorMatchPct: Math.round((input.knobs?.competitorMatchProb ?? input.recipe.competitorMatchProb) * 100),
    weeks: input.weeks,
    worlds: input.worlds
  }
  const [knobs, setKnobs] = useState<Knobs>(defaults)
  const set = (k: keyof Knobs) => (v: number) => setKnobs(s => ({ ...s, [k]: v }))
  const deferred = useDeferredValue(knobs)
  const stale = deferred !== knobs

  const simInput = useMemo<SimInput>(() => ({
    ...input,
    weeks: deferred.weeks,
    worlds: deferred.worlds,
    knobs: { priceDeltaPct: deferred.priceDeltaPct, promoDepthPct: deferred.promoDepthPct, competitorMatchProb: deferred.competitorMatchPct / 100 }
  }), [input, deferred])
  const sim = useMemo(() => simulate(simInput, seed), [simInput, seed])
  const ex = useMemo(() => explain(sim, input.variants, currency, input.mindsets), [sim, input, currency])

  const [picked, setPicked] = useState<string | null>(null)
  const selected = picked && sim.variants.some(v => v.variantId === picked) ? picked : sim.bestVariantId
  const sq = input.variants.find(v => v.isStatusQuo) ?? input.variants[0]
  const fanIds = selected === sq?.id ? [selected] : [sq?.id, selected].filter(Boolean) as string[]

  useEffect(() => { onResult?.(sim) }, [sim, onResult])

  const best = input.variants.find(v => v.id === sim.bestVariantId)
  const bestSim = sim.variants.find(v => v.variantId === sim.bestVariantId)
  const stats = [
    { k: 'Futures simulated', v: fmtInt(deferred.worlds) },
    { k: 'Compute time', v: `${sim.ms} ms` },
    { k: 'Best bet', v: best?.label ?? '—' },
    { k: 'Beats today in', v: bestSim && !best?.isStatusQuo ? `${Math.round(bestSim.winProb * 100)}%` : '—' }
  ]

  return (
    <div className="space-y-5 text-zinc-100">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-emerald-400">Multiverse</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight">{fmtInt(deferred.worlds)} futures simulated in {sim.ms} ms</h2>
          <p className="mt-1 max-w-2xl text-sm text-zinc-500">{ex.headline}</p>
        </div>
        <div className="flex gap-2">
          {stats.map(s => (
            <div key={s.k} className="rounded-md border border-white/[0.07] bg-zinc-950/80 px-4 py-2.5 shadow-sm backdrop-blur">
              <div className="text-[10px] uppercase tracking-wide text-zinc-400">{s.k}</div>
              <div className="text-sm font-semibold tabular-nums">{s.v}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-4 lg:self-start">
          <Glass title="Knobs" subtitle="Every move re-runs all futures instantly." right={
            <button onClick={() => setKnobs(defaults)} className="rounded-full border border-white/10 px-2.5 py-1 text-[11px] text-zinc-500 hover:bg-white/[0.03] hover:text-zinc-100">Reset</button>
          }>
            <div className={`space-y-5 transition-opacity ${stale ? 'opacity-70' : ''}`}>
              <Slider label="Extra price change" value={knobs.priceDeltaPct} min={-20} max={30} step={1} onChange={set('priceDeltaPct')} fmt={v => `${v > 0 ? '+' : ''}${v}%`} hint="On top of each option's own price. Panel never saw this, so the price model applies it in full." />
              <Slider label="Launch promo depth" value={knobs.promoDepthPct} min={0} max={40} step={1} onChange={set('promoDepthPct')} fmt={v => `${v}%`} hint="Discount for the first 4 weeks: more trial, lower margin." />
              <Slider label="Competitor matches" value={knobs.competitorMatchPct} min={0} max={100} step={5} onChange={set('competitorMatchPct')} fmt={v => `${v}%`} hint="Chance a rival responds, blunting your gains and losses." />
              <Slider label="Horizon" value={knobs.weeks} min={4} max={26} step={1} onChange={set('weeks')} fmt={v => `${v} wk`} />
              <Slider label="Worlds" value={knobs.worlds} min={500} max={5000} step={500} onChange={set('worlds')} fmt={v => fmtInt(v)} />
              <div className="rounded-md bg-white/[0.03] px-3 py-2 text-[11px] leading-snug text-zinc-500">
                Intent→action discount <span className="font-semibold text-zinc-200">{Math.round(input.recipe.intentToAction * 100)}%</span>: stated reactions are scaled down before they become behaviour.
              </div>
            </div>
          </Glass>
        </aside>

        <div className="min-w-0 space-y-5">
          <ScenarioGrid sim={sim} variants={input.variants} selectedId={selected} onSelect={setPicked} currency={currency} explanation={ex.grid} />
          <MarketSpread input={simInput} sim={sim} variantId={selected} currency={currency} onSelect={setPicked} />
          <FanChart sim={sim} variants={input.variants} selected={fanIds} currency={currency} explanation={ex.fan[selected]} />
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <SocietyGraph sim={sim} variantId={selected} mindsets={input.mindsets} panel={input.panel} intentToAction={input.recipe.intentToAction} />
            <MindsetBars sim={sim} variantId={selected} mindsets={input.mindsets} variants={input.variants} explanation={ex.mindsets[selected]} />
          </div>
          <Tornado sim={sim} variants={input.variants} explanation={ex.tornado} />
        </div>
      </div>
    </div>
  )
}

