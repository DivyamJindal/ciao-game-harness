'use client'
import { useState } from 'react'
import type { Band, SimOutput, Variant } from '@/lib/types'
import { money, fmtInt } from '@/lib/sim'
import { Glass, Meaning, variantColor } from './ui'

type Props = {
  sim: SimOutput
  variants: Variant[]
  /** Variant ids to draw (e.g. status quo + the selected one). */
  selected: string[]
  currency?: string
  explanation?: string
}

const W = 760, H = 300, L = 58, R = 16, T = 14, B = 28

export function FanChart({ sim, variants, selected, currency = '₹', explanation }: Props) {
  const [metric, setMetric] = useState<'revenue' | 'buyers'>('revenue')
  const [hover, setHover] = useState<number | null>(null)
  const series = sim.variants.filter(v => selected.includes(v.variantId))
  const weeks = series[0]?.weekly.revenue.length ?? 0
  const bands = (v: (typeof series)[number]): Band[] => (metric === 'revenue' ? v.weekly.revenue : v.weekly.buyers)
  const fmt = (x: number) => (metric === 'revenue' ? money(x, currency) : fmtInt(x))

  let yMax = 0, yMin = Infinity
  for (const v of series) for (const b of bands(v)) { yMax = Math.max(yMax, b.p90); yMin = Math.min(yMin, b.p10) }
  const pad = (yMax - yMin) * 0.08
  yMax += pad; yMin = Math.max(0, yMin - pad)

  const x = (t: number) => L + (weeks <= 1 ? 0 : (t / (weeks - 1)) * (W - L - R))
  const y = (v: number) => T + (1 - (v - yMin) / (yMax - yMin || 1)) * (H - T - B)
  const line = (vals: number[]) => vals.map((v, t) => `${t ? 'L' : 'M'}${x(t).toFixed(1)},${y(v).toFixed(1)}`).join('')
  const area = (bs: Band[]) => line(bs.map(b => b.p90)) + bs.map((b, t) => `L${x(bs.length - 1 - t).toFixed(1)},${y(bs[bs.length - 1 - t].p10).toFixed(1)}`).join('') + 'Z'
  const ticks = Array.from({ length: 5 }, (_, i) => yMin + ((yMax - yMin) * i) / 4)
  const xticks = Array.from({ length: weeks }, (_, t) => t).filter(t => weeks <= 13 || t % 2 === 1 || t === 0)

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * W
    setHover(Math.max(0, Math.min(weeks - 1, Math.round(((px - L) / (W - L - R)) * (weeks - 1)))))
  }
  const label = (id: string) => variants.find(v => v.id === id)?.label ?? id
  const animKey = selected.join() + metric

  return (
    <Glass
      title={metric === 'revenue' ? 'Weekly revenue across the multiverse' : 'Weekly buyers across the multiverse'}
      subtitle="Reality map: grey lines are individual simulated futures; the bright path is the most typical future for the lead option. Band = P10–P90."
      right={
        <div className="flex items-center gap-3"><span className="font-mono text-[11px] tabular-nums text-zinc-500">{hover !== null ? `W${String(hover + 1).padStart(2, '0')}` : `W${String(weeks).padStart(2, '0')}`} / {weeks} · {sim.variants[0]?.sampleWorlds.length ?? 0} worlds shown</span><div className="flex rounded-md bg-white/[0.04] p-0.5 text-xs">
          {(['revenue', 'buyers'] as const).map(m => (
            <button key={m} onClick={() => setMetric(m)} className={`rounded px-2.5 py-0.5 capitalize transition ${metric === m ? 'bg-white/[0.08] text-zinc-100' : 'text-zinc-500 hover:text-zinc-200'}`}>{m}</button>
          ))}
        </div></div>
      }
    >
      <style>{`@keyframes simdraw{to{stroke-dashoffset:0}}@keyframes simfade{from{opacity:0}to{opacity:1}}`}</style>
      <div className="mb-2 flex flex-wrap gap-3 text-xs text-zinc-400">
        {series.map(v => (
          <span key={v.variantId} className="flex items-center gap-1.5"><i className="inline-block h-2 w-2 rounded-full" style={{ background: variantColor(variants, v.variantId) }} />{label(v.variantId)}</span>
        ))}
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full select-none overflow-hidden" onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
          {ticks.map((v, i) => (
            <g key={i}>
              <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="#1c1917" strokeOpacity={0.05} />
              <text x={L - 8} y={y(v) + 4} textAnchor="end" className="fill-zinc-400 text-[10px] tabular-nums">{fmt(v)}</text>
            </g>
          ))}
          {xticks.map(t => <text key={t} x={x(t)} y={H - 8} textAnchor="middle" className="fill-zinc-400 text-[10px]">W{t + 1}</text>)}
          <clipPath id="fanclip"><rect x={L} y={T} width={W - L - R} height={H - T - B} /></clipPath>
          {series.map((v, si) => {
            const c = variantColor(variants, v.variantId), bs = bands(v)
            return (
              <g key={v.variantId + animKey} clipPath="url(#fanclip)">
                <path d={area(bs)} fill={c} fillOpacity={0.12} style={{ animation: 'simfade .6s ease both' }} />
                {metric === 'revenue' && v.sampleWorlds.map((p, i) => (
                  <path key={i} d={line(p)} fill="none" stroke="#a1a1aa" strokeOpacity={0.13} strokeWidth={1} pathLength={1} strokeDasharray={1} strokeDashoffset={1}
                    style={{ animation: `simdraw 1.1s cubic-bezier(.2,0,0,1) ${si * 0.15 + i * 0.015}s forwards` }} />
                ))}
                {/* reality map: one highlighted future, the world closest to this option's median */}
                {metric === 'revenue' && si === 0 && v.sampleWorlds.length > 0 && (() => {
                  const end = bs[bs.length - 1].p50
                  const w = v.sampleWorlds.reduce((a, b) => (Math.abs(b[b.length - 1] - end) < Math.abs(a[a.length - 1] - end) ? b : a))
                  return <path d={line(w)} fill="none" stroke={c} strokeWidth={1.5} strokeOpacity={0.9} pathLength={1} strokeDasharray={1} strokeDashoffset={1} style={{ animation: 'simdraw 1.6s cubic-bezier(.2,0,0,1) .4s forwards' }} />
                })()}
                <path d={line(bs.map(b => b.p90))} fill="none" stroke={c} strokeOpacity={0.35} strokeDasharray="3 3" />
                <path d={line(bs.map(b => b.p10))} fill="none" stroke={c} strokeOpacity={0.35} strokeDasharray="3 3" />
                <path d={line(bs.map(b => b.p50))} fill="none" stroke={c} strokeWidth={2.25} strokeLinecap="round" />
              </g>
            )
          })}
          {hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke="#1c1917" strokeOpacity={0.25} />
              {series.map(v => <circle key={v.variantId} cx={x(hover)} cy={y(bands(v)[hover].p50)} r={4} fill="#ffffff" stroke={variantColor(variants, v.variantId)} strokeWidth={2} />)}
            </g>
          )}
        </svg>
        {hover !== null && (
          <div className="pointer-events-none absolute top-2 rounded-md border border-white/10 bg-zinc-950/95 px-3 py-2 text-xs shadow-lg backdrop-blur"
            style={{ left: `${(x(hover) / W) * 100}%`, transform: hover > weeks / 2 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)' }}>
            <div className="mb-1 font-semibold text-zinc-100">Week {hover + 1}</div>
            {series.map(v => {
              const b = bands(v)[hover]
              return (
                <div key={v.variantId} className="flex items-center gap-2 whitespace-nowrap tabular-nums text-zinc-400">
                  <i className="inline-block h-2 w-2 rounded-full" style={{ background: variantColor(variants, v.variantId) }} />
                  <span className="w-24 truncate text-zinc-200">{label(v.variantId)}</span>
                  <span className="font-medium text-zinc-100">{fmt(b.p50)}</span>
                  <span className="text-zinc-400">{fmt(b.p10)}–{fmt(b.p90)}</span>
                </div>
              )
            })}
          </div>
        )}
      </div>
      <Meaning>{explanation}</Meaning>
    </Glass>
  )
}
