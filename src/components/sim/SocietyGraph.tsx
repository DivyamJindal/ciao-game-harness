'use client'
import { useEffect, useMemo, useRef } from 'react'
import type { Mindset, PanelCell, SimOutput } from '@/lib/types'
import { Glass, Meaning, MINDSET_COLORS } from './ui'

type Props = {
  sim: SimOutput
  variantId: string
  mindsets: Mindset[]
  /** Optional: lets nodes split the non-switchers into buy more / same / less using the panel. */
  panel?: PanelCell[]
  intentToAction?: number
  nodes?: number
  explanation?: string
}

const H = 360
const OUTCOME = { more: '#10b981', same: '#d4d4d8', less: '#f59e0b', switch: '#ef4444' }
type Outcome = keyof typeof OUTCOME

type Node = { x: number; y: number; m: number; u: number; d: number }

function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
}

/** Precomputed clustered layout in unit space (0..1), no physics needed. */
function layout(mindsets: Mindset[], total: number) {
  const r = rng(42)
  const M = mindsets.length
  const nodes: Node[] = [], edges: [number, number][] = []
  const centers = mindsets.map((_, i) => {
    const a = (i / M) * Math.PI * 2 - Math.PI / 2
    return { x: 0.5 + 0.3 * Math.cos(a), y: 0.52 + 0.27 * Math.sin(a) }
  })
  mindsets.forEach((ms, m) => {
    const n = Math.max(8, Math.round(ms.share * total))
    const spread = 0.045 + 0.09 * Math.sqrt(n / total)
    const start = nodes.length
    for (let k = 0; k < n; k++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r())
      nodes.push({ x: centers[m].x + Math.cos(a) * d * spread, y: centers[m].y + Math.sin(a) * d * spread, m, u: r(), d })
    }
    for (let k = start; k < nodes.length; k++) {
      for (let e = 0; e < 2; e++) edges.push([k, start + Math.floor(r() * n)])
      if (r() < 0.08) edges.push([k, Math.floor(r() * total)])
    }
  })
  return { nodes, edges: edges.filter(([a, b]) => a !== b && b < nodes.length), centers }
}

export function SocietyGraph({ sim, variantId, mindsets, panel, intentToAction = 1, nodes: total = 260, explanation }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const graph = useMemo(() => layout(mindsets, total), [mindsets, total])
  const v = sim.variants.find(x => x.variantId === variantId)

  // Outcome per node: stable u-ordering inside each cluster, thresholds from this variant's results.
  const outcomes = useMemo<Outcome[]>(() => graph.nodes.map(n => {
    const ms = mindsets[n.m], r = v?.perMindset.find(p => p.mindsetId === ms.id)
    const sw = r?.switchRate ?? 0
    const cell = panel?.find(c => c.mindsetId === ms.id && c.variantId === variantId)
    const more = (cell?.probs.more ?? 0) * intentToAction, less = (cell?.probs.less ?? 0) * intentToAction
    if (n.u < sw) return 'switch'
    if (n.u < sw + less) return 'less'
    if (n.u > 1 - more) return 'more'
    return 'same'
  }), [graph, v, mindsets, panel, variantId, intentToAction])

  const prev = useRef<Outcome[] | null>(null)
  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const from = prev.current ?? graph.nodes.map(() => 'same' as Outcome)
    prev.current = outcomes
    const t0 = performance.now()
    let raf = 0
    const draw = () => {
      const w = el.clientWidth, dpr = window.devicePixelRatio || 1
      if (el.width !== Math.round(w * dpr)) { el.width = Math.round(w * dpr); el.height = Math.round(H * dpr) }
      const ctx = el.getContext('2d')!
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, H)
      const t = (performance.now() - t0) / 1000
      const wave = t * 0.9 // ripple radius in normalised cluster units per second
      const sx = (x: number) => x * w, sy = (y: number) => y * H
      ctx.lineWidth = 0.6
      ctx.strokeStyle = 'rgba(24,24,27,0.07)'
      ctx.beginPath()
      for (const [a, b] of graph.edges) { const A = graph.nodes[a], B = graph.nodes[b]; ctx.moveTo(sx(A.x), sy(A.y)); ctx.lineTo(sx(B.x), sy(B.y)) }
      ctx.stroke()
      // ripple rings from each cluster centre
      if (wave < 1.6) graph.centers.forEach((c, i) => {
        ctx.beginPath()
        ctx.strokeStyle = MINDSET_COLORS[i % MINDSET_COLORS.length]
        ctx.globalAlpha = Math.max(0, 0.35 * (1 - wave / 1.6))
        ctx.lineWidth = 1.5
        ctx.arc(sx(c.x), sy(c.y), 12 + wave * 90, 0, Math.PI * 2)
        ctx.stroke()
        ctx.globalAlpha = 1
      })
      graph.nodes.forEach((n, i) => {
        const reached = wave > n.d
        const o = reached ? outcomes[i] : from[i]
        const pop = reached ? Math.max(0, 1 - (wave - n.d) * 4) : 0
        ctx.beginPath()
        ctx.arc(sx(n.x), sy(n.y), 3.2 + pop * 2.5, 0, Math.PI * 2)
        ctx.fillStyle = OUTCOME[o]
        ctx.fill()
        ctx.lineWidth = 1.2
        ctx.strokeStyle = MINDSET_COLORS[n.m % MINDSET_COLORS.length]
        ctx.stroke()
      })
      ctx.font = '600 11px ui-sans-serif, system-ui'
      ctx.textAlign = 'center'
      graph.centers.forEach((c, i) => {
        const yOff = c.y < 0.4 ? -0.16 : c.y > 0.64 ? 0.17 : c.y < 0.52 ? -0.15 : 0.17
        ctx.fillStyle = '#27272a'
        ctx.fillText(mindsets[i].name, sx(c.x), sy(c.y + yOff))
      })
      if (wave < 1.7) raf = requestAnimationFrame(draw)
    }
    draw()
    const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); draw() })
    ro.observe(el)
    return () => { cancelAnimationFrame(raf); ro.disconnect() }
  }, [graph, outcomes, mindsets])

  return (
    <Glass title="Society" subtitle={`${graph.nodes.length} representative buyers, clustered by mindset (ring colour). Fill shows what they do.`}>
      <canvas ref={canvas} className="block w-full" style={{ height: H }} />
      <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-zinc-400">
        {(Object.keys(OUTCOME) as Outcome[]).map(k => (
          <span key={k} className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: OUTCOME[k] }} />{k === 'more' ? 'buys more' : k === 'same' ? 'same' : k === 'less' ? 'buys less' : 'switched'}</span>
        ))}
      </div>
      <Meaning>{explanation ?? (() => {
        const n = (o: Outcome) => outcomes.filter(x => x === o).length
        return `Out of ${outcomes.length} representative buyers, ${n('switch')} switch away, ${n('less')} cut back and ${n('more')} buy more; the rest carry on as before.`
      })()}</Meaning>
    </Glass>
  )
}
