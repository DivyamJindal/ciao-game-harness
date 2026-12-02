'use client'
import type { ReactNode } from 'react'
import type { Variant } from '@/lib/types'

export const MINDSET_COLORS = ['#62b8d4', '#5cc596', '#a597ec', '#e2b55c', '#e5788a', '#5cc2b5', '#8d93e8', '#a9c46a']
export const VARIANT_COLORS = ['#5cc596', '#62b8d4', '#a597ec', '#e2b55c', '#e5788a', '#5cc2b5']
export const SQ_COLOR = '#71717a'

/** Stable colour per variant: status quo is gray, challengers cycle through accents. */
export function variantColor(variants: Variant[], id: string) {
  const v = variants.find(x => x.id === id)
  if (!v || v.isStatusQuo) return SQ_COLOR
  const challengers = variants.filter(x => !x.isStatusQuo)
  return VARIANT_COLORS[Math.max(0, challengers.indexOf(v)) % VARIANT_COLORS.length]
}

export function Glass({ title, subtitle, right, children, className = '' }: { title?: ReactNode; subtitle?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-white/[0.06] bg-[oklch(0.255_0.024_230)] ${className}`}>
      {(title || right) && (
        <header className="flex items-start justify-between gap-4 px-5 pt-4">
          <div>
            {title && <h3 className="text-[13px] font-semibold tracking-tight text-zinc-100">{title}</h3>}
            {subtitle && <p className="mt-0.5 text-xs text-zinc-500">{subtitle}</p>}
          </div>
          {right}
        </header>
      )}
      <div className="px-5 pb-4 pt-3">{children}</div>
    </section>
  )
}

export function Meaning({ children }: { children: ReactNode }) {
  if (!children) return null
  return (
    <p className="mt-3 flex gap-2 rounded-md bg-white/[0.03] px-3 py-2 text-[12.5px] leading-snug text-zinc-300">
      <span className="shrink-0 font-medium text-zinc-100">What this means</span>
      <span>{children}</span>
    </p>
  )
}
