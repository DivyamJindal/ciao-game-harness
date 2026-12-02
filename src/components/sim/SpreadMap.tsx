'use client'
// Canvas for the Market spread map. Dots are the reachable market (the simulator's adoption ceiling), grouped
// into one soft blob per mindset. Dot state is a pure function of the week: each dot has a fixed adoption rank
// (distance to the nearest of today's buyers) and a fixed fate rank, and a week's counts from lib/spread.ts are
// thresholds on those ranks. So counts match the derivation by construction and scrubbing backwards just works.
// Layout is illustrative only: positions are not geography.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Spread } from '@/lib/spread'
import { fmtInt } from '@/lib/sim'
import { buildLayout, clamp, edge, labelText, type Layout } from './spread-layout'

// Visual states. 0 not buying, 1 as before, 2 more, 3 less, 4 just left, 5 left earlier, 6 just joined, 7 joined earlier.
// [r, g, b, fill alpha, ring alpha, radius multiplier, halo]
const LOOKS: [number, number, number, number, number, number, number][] = [
  [221, 217, 213, 1, 0, 0.6, 0],
  [120, 113, 108, 1, 0, 1, 0],
  [21, 128, 61, 1, 0, 1.2, 0],
  [217, 119, 6, 1, 0, 1, 0],
  [185, 28, 28, 0, 0.95, 0.95, 0],
  [185, 28, 28, 0, 0.4, 0.95, 0],
  [29, 78, 216, 1, 0, 1.2, 1],
  [29, 78, 216, 1, 0, 1, 0]
]
export const DOT_COLORS = { empty: '#ddd9d5', same: '#78716c', more: '#15803d', less: '#d97706', gone: '#b91c1c', joined: '#1d4ed8' }
const MONO = 'ui-monospace, "SF Mono", monospace'
type Frames = { vis: Uint8Array[]; nA: number[][] }

/** Whole-dot counts per week from the derived spread (rounded; leavers and joiners never un-happen). */
function buildFrames(L: Layout, spread: Spread): Frames {
  const F = spread.weeks + 1
  const vis = Array.from({ length: F }, () => new Uint8Array(L.x.length))
  const nA: number[][] = []
  L.regions.forEach((reg, m) => {
    const sm = spread.mindsets[m]
    const perDot = sm.reachable / (reg.n || 1)
    const a: number[] = []
    let gonePrev = 0, aPrev = 0
    for (let f = 0; f < F; f++) {
      const c = sm.frames[f]
      const gone = clamp(Math.max(gonePrev, Math.round((sm.base - c.cohort) / perDot)), 0, reg.nB)
      const ad = clamp(Math.max(aPrev, Math.round(c.adopters / perDot)), 0, reg.n - reg.nB)
      const less = Math.min(reg.nB - gone, Math.round(c.less / perDot))
      const more = Math.min(reg.nB - gone - less, Math.round(c.more / perDot))
      const v = vis[f]
      for (let j = 0; j < reg.nB; j++) v[reg.fate[j]] = j < gone ? (j < gonePrev ? 5 : 4) : j < gone + less ? 3 : j >= reg.nB - more ? 2 : 1
      for (let j = 0; j < ad; j++) v[reg.order[reg.nB + j]] = j < aPrev ? 7 : 6
      a.push(ad); gonePrev = gone; aPrev = ad
    }
    nA.push(a)
  })
  return { vis, nA }
}

function paint(ctx: CanvasRenderingContext2D, L: Layout, F: Frames, spread: Spread, colors: string[], tau: number, hover: number | null, font: string) {
  const W = spread.weeks, r = L.r
  const t = clamp(tau, 0, W), k = Math.max(0, Math.min(W - 1, Math.floor(t))), f = W ? t - k : 0
  const A = F.vis[k], B = F.vis[Math.min(W, k + 1)]
  ctx.clearRect(0, 0, L.w, L.h)

  // regions
  L.blobs.forEach((b, i) => {
    ctx.beginPath()
    for (let s = 0; s <= 72; s++) {
      const th = (s / 72) * Math.PI * 2, e = edge(b, th)
      ctx.lineTo(b.cx + Math.cos(th) * e, b.cy + Math.sin(th) * e)
    }
    ctx.closePath()
    ctx.fillStyle = '#fafaf9'; ctx.fill()
    if (hover === i) { ctx.globalAlpha = 0.07; ctx.fillStyle = colors[i]; ctx.fill() }
    ctx.globalAlpha = hover === i ? 1 : 0.6
    ctx.lineWidth = hover === i ? 1.5 : 1
    ctx.strokeStyle = colors[i]; ctx.stroke()
    ctx.globalAlpha = 1
  })

  // dots: settled ones batched per look, in-flight ones drawn one by one
  const N = L.x.length
  const batch: number[][] = [[], [], [], [], [], [], [], []]
  const moving: number[] = [], prog: number[] = []
  for (let i = 0; i < N; i++) {
    const a = A[i], b = B[i]
    if (a === b || f <= 0) { batch[a].push(i); continue }
    let delay = 0.5 * L.hash[i]
    if (b === 6) {
      const m = L.region[i], n0 = F.nA[m][k], n1 = F.nA[m][k + 1]
      delay = (0.5 * (L.pos[i] - L.regions[m].nB - n0)) / Math.max(1, n1 - n0)
    }
    const p = (f - delay) / 0.5
    if (p <= 0) batch[a].push(i)
    else if (p >= 1) batch[b].push(i)
    else { moving.push(i); prog.push(p * p * (3 - 2 * p)) }
  }
  const rgb = (c: number[]) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`
  const circles = (ids: number[], rad: number) => {
    ctx.beginPath()
    for (const i of ids) { ctx.moveTo(L.x[i] + rad, L.y[i]); ctx.arc(L.x[i], L.y[i], rad, 0, 6.2832) }
  }
  batch.forEach((ids, s) => {
    if (!ids.length) return
    const lk = LOOKS[s], col = rgb(lk)
    if (lk[6]) { circles(ids, r * 2.4); ctx.globalAlpha = 0.16; ctx.fillStyle = col; ctx.fill() }
    circles(ids, r * lk[5])
    if (lk[3]) { ctx.globalAlpha = lk[3]; ctx.fillStyle = col; ctx.fill() }
    if (lk[4]) { ctx.globalAlpha = lk[4]; ctx.lineWidth = 1.1; ctx.strokeStyle = col; ctx.stroke() }
    ctx.globalAlpha = 1
  })
  const RED_FULL = [185, 28, 28, 1, 0, 1.35, 0]
  for (let q = 0; q < moving.length; q++) {
    const i = moving[q], p = prog[q], x = L.x[i], y = L.y[i]
    let from: number[] = LOOKS[A[i]], to: number[] = LOOKS[B[i]], u = p
    if (B[i] === 4) { // leaving: flare red, then hollow out
      if (p < 0.5) { to = RED_FULL; u = p * 2 } else { from = RED_FULL; u = p * 2 - 1 }
    }
    const mixv = (j: number) => from[j] + (to[j] - from[j]) * u
    const col = rgb([mixv(0), mixv(1), mixv(2)])
    if (B[i] === 6) { // joining: a line from the neighbour who was already buying, and a pulse
      const pa = L.parent[i]
      ctx.strokeStyle = col
      if (pa >= 0) {
        ctx.globalAlpha = 0.5 * (1 - p); ctx.lineWidth = 1
        ctx.beginPath(); ctx.moveTo(L.x[pa], L.y[pa]); ctx.lineTo(x, y); ctx.stroke()
      }
      ctx.globalAlpha = 0.7 * (1 - p); ctx.lineWidth = 1.2
      ctx.beginPath(); ctx.arc(x, y, r * (1 + 3.5 * p), 0, 6.2832); ctx.stroke()
    }
    const halo = mixv(6)
    if (halo > 0.01) { ctx.globalAlpha = 0.16 * halo; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r * 2.4, 0, 6.2832); ctx.fill() }
    ctx.beginPath(); ctx.arc(x, y, r * mixv(5), 0, 6.2832)
    const fa = mixv(3), ra = mixv(4)
    if (fa > 0.01) { ctx.globalAlpha = fa; ctx.fillStyle = col; ctx.fill() }
    if (ra > 0.01) { ctx.globalAlpha = ra; ctx.lineWidth = 1.1; ctx.strokeStyle = col; ctx.stroke() }
  }
  ctx.globalAlpha = 1

  // labels: name, then live buyer count for this mindset
  ctx.textBaseline = 'alphabetic'
  L.blobs.forEach((b, i) => {
    const sm = spread.mindsets[i]
    const c0 = sm.frames[k].buyers, c1 = sm.frames[Math.min(W, k + 1)].buyers
    const sub = `${fmtInt(c0 + (c1 - c0) * f)} BUYING${L.w < 640 ? '' : ` · ${Math.round(sm.share * 100)}% OF MARKET`}`
    const top = b.cy - edge(b, -Math.PI / 2)
    const name = labelText(sm.name, L.w)
    ctx.font = `600 12px ${font}`
    const wn = ctx.measureText(name).width + 12
    ctx.font = `10px ${MONO}`
    const ws = ctx.measureText(sub).width
    const cx = clamp(b.cx, Math.max(wn, ws) / 2 + 4, L.w - Math.max(wn, ws) / 2 - 4)
    ctx.textAlign = 'center'
    ctx.fillStyle = '#78716c'
    ctx.fillText(sub, cx, top - 7)
    ctx.font = `600 12px ${font}`
    ctx.fillStyle = '#1c1917'
    ctx.fillText(name, cx + 6, top - 20)
    ctx.fillStyle = colors[i]
    ctx.beginPath(); ctx.arc(cx - wn / 2 + 4, top - 24, 3.5, 0, 6.2832); ctx.fill()
  })
}

type Props = {
  spread: Spread
  colors: string[]
  week: number
  height: number
  /** Parent clock: registers a draw(tau) callback, draws once immediately, returns unsubscribe. */
  subscribe: (draw: (tau: number) => void) => () => void
  hover: number | null
  onHover: (i: number | null) => void
  /** Reports how many dots the layout produced, so the parent can state the scale. */
  onDots?: (n: number) => void
}

export function SpreadMap({ spread, colors, week, height, subscribe, hover, onHover, onDots }: Props) {
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const tip = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  const [inside, setInside] = useState(false)

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(Math.round(el.clientWidth)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // layout depends only on the mindsets (shares, names), not on the variant or week
  const shapeKey = JSON.stringify(spread.mindsets.map(m => [m.name, +m.share.toFixed(4), +(m.base / m.reachable).toFixed(3)]))
  const layout = useMemo(() => {
    if (w < 80) return null
    const parts = JSON.parse(shapeKey) as [string, number, number][]
    return buildLayout(parts.map(p => p[1]), parts.map(p => p[2]), parts.map(p => p[0]), w, height)
  }, [shapeKey, w, height])
  const frames = useMemo(() => (layout ? buildFrames(layout, spread) : null), [layout, spread])
  const nDots = layout?.x.length ?? 0
  useEffect(() => { if (nDots) onDots?.(nDots) }, [nDots, onDots])

  useEffect(() => {
    const el = canvas.current
    if (!el || !layout || !frames) return
    const dpr = window.devicePixelRatio || 1
    el.width = Math.round(layout.w * dpr); el.height = Math.round(layout.h * dpr)
    const ctx = el.getContext('2d')!
    const font = getComputedStyle(el).fontFamily || 'system-ui, sans-serif'
    return subscribe(tau => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      paint(ctx, layout, frames, spread, colors, tau, hover, font)
    })
  }, [layout, frames, spread, colors, hover, subscribe])

  const move = (e: React.MouseEvent) => {
    if (!layout) return
    const box = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - box.left, y = e.clientY - box.top
    let hit: number | null = null
    layout.blobs.forEach((b, i) => { if (Math.hypot(x - b.cx, y - b.cy) < edge(b, Math.atan2(y - b.cy, x - b.cx))) hit = i })
    if (hit !== hover) onHover(hit)
    if (!inside) setInside(true)
    if (tip.current) tip.current.style.transform = `translate(${Math.min(x + 16, layout.w - 248)}px, ${y > layout.h - 190 ? y - 180 : y + 16}px)`
  }

  const m = hover != null ? spread.mindsets[hover] : null
  const c = m?.frames[Math.min(week, spread.weeks)]
  const row = (kx: string, v: string, tone = 'text-ink') => (
    <div className="flex items-baseline justify-between gap-4"><span className="text-muted">{kx}</span><span className={`font-medium tabular-nums ${tone}`}>{v}</span></div>
  )
  return (
    <div ref={wrap} className="relative" style={{ height }} onMouseMove={move} onMouseLeave={() => { setInside(false); onHover(null) }}>
      <canvas ref={canvas} className="block" style={{ width: w || '100%', height }} />
      <div ref={tip} className={`pointer-events-none absolute left-0 top-0 z-10 w-[232px] rounded-md border border-line bg-[#ffffff] px-3 py-2.5 text-[11.5px] leading-relaxed shadow-[0_8px_24px_-12px_rgba(28,25,23,.25)] transition-opacity duration-150 ${m && c && inside ? 'opacity-100' : 'opacity-0'}`}>
        {m && c && hover != null && (
          <>
            <div className="mb-1 flex items-center gap-1.5 text-[12px] font-semibold text-ink"><i className="inline-block h-2 w-2 rounded-full" style={{ background: colors[hover] }} />{m.name}</div>
            <div className="label mb-1.5 !text-[10px]">Week {Math.min(week, spread.weeks)} · {Math.round(m.share * 100)}% of market</div>
            {row('Buying now', `${fmtInt(c.buyers)} · ${((100 * c.buyers) / m.size).toFixed(1)}% of them`)}
            {row("Of today's buyers, still buying", `${(100 * c.kept).toFixed(0)}%`)}
            {row('Left so far', fmtInt(m.base - c.cohort), 'text-[#b91c1c]')}
            {row('New buyers so far', `+${fmtInt(c.adopters)}`, 'text-accent')}
            {row('This week', `+${fmtInt(c.newAdopters)} / −${fmtInt(c.lost)}`)}
            <div className="mt-1.5 border-t border-line pt-1.5 text-[10.5px] leading-snug text-faint">Simulator switch rate for this mindset: {(m.switchRate * 100).toFixed(1)}%</div>
          </>
        )}
      </div>
    </div>
  )
}
