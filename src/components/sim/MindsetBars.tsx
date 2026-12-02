'use client'
import type { Mindset, SimOutput, Variant } from '@/lib/types'
import { pct } from '@/lib/sim'
import { Glass, Meaning, MINDSET_COLORS } from './ui'

type Props = { sim: SimOutput; variantId: string; mindsets: Mindset[]; variants?: Variant[]; explanation?: string }

export function MindsetBars({ sim, variantId, mindsets, variants = [], explanation }: Props) {
  const v = sim.variants.find(x => x.variantId === variantId)
  if (!v) return null
  const label = variants.find(x => x.id === variantId)?.label ?? variantId
  return (
    <Glass title="Who stays, who leaves" subtitle={`Per mindset under ${label}: share of today's buyers still buying at the end, and share who switch away.`}>
      <div className="space-y-3">
        {mindsets.map((m, i) => {
          const r = v.perMindset.find(p => p.mindsetId === m.id)
          if (!r) return null
          const c = MINDSET_COLORS[i % MINDSET_COLORS.length]
          return (
            <div key={m.id}>
              <div className="mb-1 flex items-baseline justify-between text-xs">
                <span className="flex items-center gap-1.5 font-medium text-zinc-200"><i className="inline-block h-2 w-2 rounded-full" style={{ background: c }} />{m.name}<span className="font-normal text-zinc-400">{pct(m.share)} of market</span></span>
                <span className="tabular-nums text-zinc-500"><span className="font-medium text-zinc-100">{pct(r.retention)}</span> stay · <span className="font-medium text-rose-400">{pct(r.switchRate)}</span> switch</span>
              </div>
              <div className="flex h-2.5 overflow-hidden rounded-full bg-white/[0.06]">
                <div className="h-full transition-all duration-500" style={{ width: `${r.retention * 100}%`, background: c }} />
                <div className="h-full bg-rose-400/80 transition-all duration-500" style={{ width: `${r.switchRate * 100}%` }} />
              </div>
            </div>
          )
        })}
      </div>
      <Meaning>{explanation}</Meaning>
    </Glass>
  )
}
