'use client'
import type { SimOutput, Variant } from '@/lib/types'
import { money, pct } from '@/lib/sim'
import { Glass, Meaning, variantColor } from './ui'

type Props = { sim: SimOutput; variants: Variant[]; selectedId?: string; onSelect?: (id: string) => void; currency?: string; explanation?: string }

function Ring({ value, color }: { value: number; color: string }) {
  const r = 22, c = 2 * Math.PI * r
  return (
    <svg viewBox="0 0 56 56" className="h-14 w-14 -rotate-90">
      <circle cx={28} cy={28} r={r} fill="none" stroke="#1c1917" strokeOpacity={0.07} strokeWidth={5} />
      <circle cx={28} cy={28} r={r} fill="none" stroke={color} strokeWidth={5} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value)} style={{ transition: 'stroke-dashoffset .6s ease' }} />
    </svg>
  )
}

export function ScenarioGrid({ sim, variants, selectedId, onSelect, currency = '₹', explanation }: Props) {
  const sorted = [...sim.variants].sort((a, b) => b.revenueIndex.p50 - a.revenueIndex.p50)
  const lo = Math.min(90, ...sorted.map(v => v.revenueIndex.p10)), hi = Math.max(110, ...sorted.map(v => v.revenueIndex.p90))
  const pos = (x: number) => `${((x - lo) / (hi - lo)) * 100}%`
  return (
    <Glass title="Scenario grid" subtitle="Revenue index vs today (=100), across all simulated futures. Click a card to explore it.">
      <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${Math.min(sorted.length, 4)}, minmax(0, 1fr))` }}>
        {sorted.map(v => {
          const meta = variants.find(x => x.id === v.variantId)
          const c = variantColor(variants, v.variantId)
          const best = v.variantId === sim.bestVariantId
          const sel = v.variantId === selectedId
          const sq = !!meta?.isStatusQuo
          return (
            <button key={v.variantId} onClick={() => onSelect?.(v.variantId)}
              className={`group relative rounded-md border p-4 text-left transition ${sel ? 'border-accent/50 bg-white/[0.04]' : 'border-white/[0.07] bg-zinc-950/60 hover:border-white/20 hover:bg-zinc-900'}`}>
              {best && <span className="absolute -top-2.5 right-3 rounded-md bg-accent px-1.5 py-0.5 text-[10.5px] font-semibold text-zinc-950">♛ Best scenario found</span>}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[13px] font-semibold text-zinc-100"><i className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: c }} /><span className="truncate">{meta?.label ?? v.variantId}</span></div>
                  <div className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-zinc-500">{meta?.description}</div>
                </div>
                {!sq && (
                  <div className="relative shrink-0">
                    <Ring value={v.winProb} color={c} />
                    <div className="absolute inset-0 flex flex-col items-center justify-center leading-none"><span className="text-[13px] font-semibold tabular-nums text-zinc-100">{pct(v.winProb)}</span><span className="text-[8px] uppercase text-zinc-400">win</span></div>
                  </div>
                )}
              </div>
              <div className="mt-3 flex items-baseline gap-1.5">
                <span className="text-3xl font-semibold tracking-tight tabular-nums text-zinc-100">{Math.round(v.revenueIndex.p50)}</span>
                <span className={`text-xs font-medium tabular-nums ${v.revenueIndex.p50 >= 100 ? 'text-emerald-400' : 'text-rose-400'}`}>{sq ? 'baseline' : `${v.revenueIndex.p50 >= 100 ? '+' : ''}${(v.revenueIndex.p50 - 100).toFixed(1)}%`}</span>
              </div>
              <div className="relative mt-2 h-1.5 rounded-full bg-white/[0.06]">
                <div className="absolute inset-y-0 w-px bg-zinc-400" style={{ left: pos(100) }} />
                <div className="absolute inset-y-0 rounded-full" style={{ left: pos(v.revenueIndex.p10), width: `calc(${pos(v.revenueIndex.p90)} - ${pos(v.revenueIndex.p10)} + 2px)`, background: c, opacity: 0.55 }} />
                <div className="absolute -top-[3px] h-3 w-[3px] rounded-full bg-zinc-100" style={{ left: pos(v.revenueIndex.p50) }} />
              </div>
              <div className="mt-1 flex justify-between text-[10px] tabular-nums text-zinc-400"><span>P10 {Math.round(v.revenueIndex.p10)}</span><span>P90 {Math.round(v.revenueIndex.p90)}</span></div>
              <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-white/5 pt-2 text-[11px]">
                <div><dt className="text-zinc-400">Retention</dt><dd className="font-medium tabular-nums text-zinc-200">{pct(v.retention.p50)}</dd></div>
                <div><dt className="text-zinc-400">Revenue P50</dt><dd className="font-medium tabular-nums text-zinc-200">{money(v.totalRevenue.p50, currency)}</dd></div>
              </dl>
            </button>
          )
        })}
      </div>
      <Meaning>{explanation}</Meaning>
    </Glass>
  )
}
