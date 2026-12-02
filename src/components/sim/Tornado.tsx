'use client'
import type { SimOutput, Variant } from '@/lib/types'
import { Glass, Meaning } from './ui'

type Props = { sim: SimOutput; variants: Variant[]; explanation?: string; max?: number }

/** Sensitivity of the recommended (or top challenger) variant's revenue index to each assumption at -50% / +50%. */
export function Tornado({ sim, variants, explanation, max = 8 }: Props) {
  const sq = variants.find(v => v.isStatusQuo)
  const focus = sim.variants.find(v => v.variantId === sim.bestVariantId && v.variantId !== sq?.id)
    ?? [...sim.variants].filter(v => v.variantId !== sq?.id).sort((a, b) => b.revenueIndex.p50 - a.revenueIndex.p50)[0]
  const rows = sim.sensitivity.slice(0, max)
  if (!focus || !rows.length) return null
  const base = focus.revenueIndex.p50
  const all = rows.flatMap(r => [r.low, r.high]).concat(base, 100)
  const pad = 1, lo = Math.min(...all) - pad, hi = Math.max(...all) + pad
  const pos = (x: number) => ((x - lo) / (hi - lo)) * 100
  const label = variants.find(v => v.id === focus.variantId)?.label ?? focus.variantId
  return (
    <Glass title="What moves the answer" subtitle={`Revenue index of ${label} when each assumption is 50% lower (sky) or 50% higher (emerald).`}>
      <div className="relative">
        <div className="space-y-2">
          {rows.map(r => {
            const a = Math.min(r.low, r.high), b = Math.max(r.low, r.high)
            return (
              <div key={r.param} className="grid grid-cols-[150px_1fr_72px] items-center gap-3 text-xs">
                <span className="truncate text-zinc-300" title={r.param}>{r.param}</span>
                <div className="relative h-6">
                  <div className="absolute inset-y-0 w-px bg-zinc-300" style={{ left: `${pos(100)}%` }} />
                  <div className="absolute inset-y-0 w-px bg-zinc-900" style={{ left: `${pos(base)}%` }} />
                  <div className="absolute top-1 h-4 rounded-l-md bg-sky-400/80 transition-all duration-500" style={{ left: `${pos(Math.min(r.low, base))}%`, width: `${Math.abs(pos(r.low) - pos(base))}%`, borderRadius: r.low < base ? '6px 0 0 6px' : '0 6px 6px 0' }} />
                  <div className="absolute top-1 h-4 bg-emerald-400/80 transition-all duration-500" style={{ left: `${pos(Math.min(r.high, base))}%`, width: `${Math.abs(pos(r.high) - pos(base))}%`, borderRadius: r.high < base ? '6px 0 0 6px' : '0 6px 6px 0' }} />
                </div>
                <span className="text-right tabular-nums text-zinc-500">{a.toFixed(1)}–{b.toFixed(1)}</span>
              </div>
            )
          })}
        </div>
        <div className="mt-2 grid grid-cols-[150px_1fr_72px] gap-3 text-[10px] text-zinc-400">
          <span />
          <div className="relative h-3">
            <span className="absolute -translate-x-1/2" style={{ left: `${pos(100)}%` }}>today 100</span>
            <span className="absolute -translate-x-1/2 font-medium text-zinc-300" style={{ left: `${pos(base)}%`, top: Math.abs(pos(base) - pos(100)) < 12 ? 12 : 0 }}>{label} {Math.round(base)}</span>
          </div>
          <span />
        </div>
      </div>
      <Meaning>{explanation}</Meaning>
    </Glass>
  )
}
