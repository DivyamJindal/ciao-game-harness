'use client'
// Command-center panels for the run view: telemetry, swimlane timeline, source map, heatmaps, live feed.
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ExternalLink, Filter, X } from 'lucide-react'
import type { DecisionQ, Evidence, Mindset, PanelCell } from '@/lib/types'
import { LANES } from '@/lib/types'
import { cx, domain, laneMeta } from '@/components/ui'
import type { AgentView, RunState, TStep } from './useRun'
import { LAND_PATH } from './land'

// ---------- shared ----------
export const fmtT = (ms = 0) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}
export function useNow(live: boolean, every = 500) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!live) return
    const t = setInterval(() => setNow(Date.now()), every)
    return () => clearInterval(t)
  }, [live, every])
  return now
}
export function elapsedOf(s: RunState, now: number) {
  const live = !s.finished && !s.interrupted && s.t0 !== undefined
  return live ? now - (s.t0 ?? now) : s.lastAt ?? 0
}
const hash = (str: string) => {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619)
  return ((h >>> 0) % 10000) / 10000
}
export function Fav({ url, size = 14 }: { url?: string; size?: number }) {
  const d = domain(url)
  if (!d) return <span className="inline-block shrink-0 rounded-sm bg-white/10" style={{ width: size, height: size }} />
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`https://www.google.com/s2/favicons?domain=${d}&sz=32`} alt="" width={size} height={size} className="shrink-0 rounded-[3px] bg-white/10" />
}

function CountUp({ value, fmt = (n: number) => String(Math.round(n)) }: { value: number; fmt?: (n: number) => string }) {
  const [v, setV] = useState(value)
  const cur = useRef(value)
  useEffect(() => {
    let raf = 0
    const from = cur.current, t0 = performance.now()
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / 500)
      cur.current = from + (value - from) * (1 - Math.pow(1 - k, 3))
      setV(cur.current)
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value])
  return <>{fmt(v)}</>
}

// ---------- telemetry ----------
export const Telemetry = memo(function Telemetry({ s, elapsed }: { s: RunState; elapsed: number }) {
  const ags = s.order.map((id) => s.agents[id])
  const active = ags.filter((a) => a.status === 'working' || a.status === 'waiting').length
  const sum = (k: 'searches' | 'reads' | 'clips' | 'rejects') => ags.reduce((n, a) => n + a[k], 0)
  const acc = s.evidence.length, rej = s.rejected.length
  const rate = acc + rej ? (acc / (acc + rej)) * 100 : 0
  const live = !s.finished && !s.interrupted
  const cells: { k: string; v: React.ReactNode; c?: string }[] = [
    { k: 'Elapsed', v: <span className="text-zinc-100">{fmtT(elapsed)}</span> },
    { k: 'Stage', v: <span className="capitalize">{s.stage}</span> },
    { k: 'Agents', v: <><CountUp value={active} /><span className="text-zinc-600">/</span><span className="text-zinc-500"><CountUp value={ags.length} /></span></> },
    { k: 'Searches', v: <CountUp value={sum('searches')} /> },
    { k: 'Pages read', v: <CountUp value={sum('reads')} /> },
    { k: 'Clips', v: <CountUp value={acc} />, c: '' },
    { k: 'Rejected', v: <CountUp value={rej} />, c: rej ? 'text-rose-300' : '' },
    { k: 'Verify rate', v: <><CountUp value={rate} fmt={(n) => n.toFixed(0)} />%</>, c: rate >= 70 ? '' : 'text-amber-300' },
    { k: 'Mindsets', v: <CountUp value={s.mindsets.length} /> },
    { k: 'Panel cells', v: <CountUp value={s.panel.length} /> },
    { k: 'Spend', v: <>$<CountUp value={s.cost} fmt={(n) => n.toFixed(3)} /></> }
  ]
  return (
    <div className="grid shrink-0 grid-cols-11 gap-px px-2 pt-2">
      {cells.map((c) => (
        <div key={c.k} className="px-2 py-1">
          <div className="label">{c.k}</div>
          <div className={cx('mt-0.5 font-mono text-[15px] leading-tight tabular-nums text-zinc-100', c.c)}>{c.v}</div>
        </div>
      ))}
    </div>
  )
})

// ---------- swimlane timeline ----------
const LANE_ORDER = ['voice', 'pricing', 'market', 'analogs', 'science', 'critic', 'mindsets', 'panel']
const TOP = 30, LABEL = 190

function Marker({ k, x, y, color }: { k: TStep['kind']; x: number; y: number; color: string }) {
  switch (k) {
    case 'search': return <rect x={x - 3.5} y={y - 3.5} width={7} height={7} transform={`rotate(45 ${x} ${y})`} fill="none" stroke={color} strokeWidth={1.4} />
    case 'read': return <circle cx={x} cy={y} r={3.6} fill="#1c2a30" stroke={color} strokeWidth={1.4} />
    case 'clip': return <><circle cx={x} cy={y} r={7} fill="#5cc596" opacity={0.18} /><circle cx={x} cy={y} r={4.2} fill="#5cc596" /></>
    case 'reject': return <path d={`M${x - 3.5} ${y - 3.5}L${x + 3.5} ${y + 3.5}M${x + 3.5} ${y - 3.5}L${x - 3.5} ${y + 3.5}`} stroke="#e5788a" strokeWidth={2} />
    case 'report': return <rect x={x - 4} y={y - 4} width={8} height={8} fill={color} />
    case 'steer': return <path d={`M${x} ${y - 5}L${x + 5} ${y + 4}L${x - 5} ${y + 4}Z`} fill="#e2b55c" />
    case 'error': return <circle cx={x} cy={y} r={4} fill="#e5788a" />
    default: return <circle cx={x} cy={y} r={1.6} fill={color} opacity={0.7} />
  }
}

export const Swimlanes = memo(function Swimlanes({ s, elapsed, selected, onSelect, onStep }: {
  s: RunState; elapsed: number; selected?: string; onSelect: (id: string) => void; onStep: (st: TStep) => void
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(900)
  const [hgt, setHgt] = useState(400)
  const [hover, setHover] = useState<{ st: TStep; x: number; y: number } | null>(null)
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(() => { setW(el.clientWidth); setHgt(el.clientHeight) })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const rows = useMemo(() => {
    const ids = [...s.order]
    return ids.sort((a, b) => {
      const la = LANE_ORDER.indexOf(s.agents[a].lane), lb = LANE_ORDER.indexOf(s.agents[b].lane)
      return la - lb || (s.agents[a].spawnAt ?? 0) - (s.agents[b].spawnAt ?? 0)
    })
  }, [s.order, s.agents])
  const ROW = Math.max(22, Math.min(36, Math.floor((hgt - TOP - 10) / (rows.length + 1))))
  const span = Math.max(45000, elapsed * 1.08 + 3000)
  const plotW = Math.max(200, w - LABEL - 16)
  const X = (ms = 0) => LABEL + (Math.min(ms, span) / span) * plotW
  const H = TOP + ROW * (rows.length + 1) + 8
  const mgrY = TOP + ROW / 2
  const tickEvery = span > 240000 ? 60000 : span > 100000 ? 20000 : 10000
  const ticks = Array.from({ length: Math.floor(span / tickEvery) + 1 }, (_, i) => i * tickEvery)
  const mgrMarks = s.chat.length
  const live = !s.finished && !s.interrupted

  return (
    <div ref={wrap} className="relative h-full overflow-y-auto overflow-x-hidden scroll-thin">
      <svg width={w} height={H} className="block select-none">
        <defs>
          <linearGradient id="nowg" x1="0" x2="1"><stop offset="0" stopColor="#3fd9a8" stopOpacity="0" /><stop offset="1" stopColor="#3fd9a8" stopOpacity=".18" /></linearGradient>
        </defs>
        {/* time grid */}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={X(t)} x2={X(t)} y1={TOP - 6} y2={H} stroke="rgba(255,255,255,.05)" />
            <text x={X(t) + 3} y={12} className="fill-zinc-600 font-mono" fontSize={9.5}>{fmtT(t)}</text>
          </g>
        ))}
        {/* stage markers */}
        {Object.entries(s.stageAt ?? {}).map(([st, t], i) => (
          <g key={st}>
            <line x1={X(t)} x2={X(t)} y1={14} y2={H} stroke="#3fd9a8" strokeOpacity={0.35} strokeDasharray="2 3" />
            <text x={X(t) + 3} y={i % 2 ? 27 : 20} fontSize={8.5} className="font-mono uppercase" fill="#93ebcd">{st}</text>
          </g>
        ))}
        {/* row stripes */}
        {rows.map((id, i) => (
          <rect key={id} x={0} y={TOP + ROW * (i + 1)} width={w} height={ROW} fill={selected === id ? 'rgba(63,217,168,.08)' : i % 2 ? 'rgba(255,255,255,.015)' : 'transparent'} />
        ))}
        {/* manager trunk */}
        <rect x={0} y={TOP} width={w} height={ROW} fill="rgba(167,139,250,.06)" />
        <text x={10} y={mgrY + 3.5} fontSize={11} className="font-mono" fill="#e4e4e7">◆ MANAGER</text>
        <line x1={X(0)} x2={X(elapsed)} y1={mgrY} y2={mgrY} stroke="#3fd9a8" strokeWidth={2.5} strokeLinecap="round" />
        <text x={LABEL - 8} y={mgrY + 3.5} fontSize={9} textAnchor="end" className="font-mono" fill="#71717a">{mgrMarks} msg</text>
        {/* branches + lanes */}
        {rows.map((id, i) => {
          const a = s.agents[id]
          const m = laneMeta(a.lane)
          const y = TOP + ROW * (i + 1) + ROW / 2
          const sx = X(a.spawnAt ?? 0)
          const lastStep = a.steps.length ? a.steps[a.steps.length - 1].at ?? a.spawnAt ?? 0 : a.spawnAt ?? 0
          const ended = a.status === 'done' || a.status === 'stopped' || a.status === 'failed' || !live
          const ex = X(ended ? lastStep : elapsed)
          const len = Math.abs(y - mgrY) + 30
          return (
            <g key={id}>
              <path d={`M${sx - 14} ${mgrY} C ${sx - 4} ${mgrY}, ${sx - 8} ${y}, ${sx} ${y}`} fill="none" stroke={m.color} strokeOpacity={0.55} strokeWidth={1.2} className="draw" style={{ ['--len' as string]: len }} />
              <circle cx={sx - 14} cy={mgrY} r={2.5} fill={m.color} />
              <line x1={sx} x2={ex} y1={y} y2={y} stroke={m.color} strokeOpacity={ended ? 0.35 : 0.8} strokeWidth={ended ? 1.5 : 2} className={ended ? '' : 'edge-live'} />
              {!ended && <circle cx={ex} cy={y} r={3} fill={m.color}><animate attributeName="r" values="3;7;3" dur="1.4s" repeatCount="indefinite" /><animate attributeName="opacity" values="1;.3;1" dur="1.4s" repeatCount="indefinite" /></circle>}
              {a.steps.map((st, j) => st.at === undefined ? null : (
                <g key={j} className="cursor-pointer" onMouseEnter={() => setHover({ st, x: X(st.at), y })} onMouseLeave={() => setHover(null)} onClick={() => onStep(st)}>
                  <rect x={X(st.at) - 6} y={y - 8} width={12} height={16} fill="transparent" />
                  <Marker k={st.kind} x={X(st.at)} y={y} color={m.color} />
                </g>
              ))}
              {/* label (click → drawer) */}
              <g className="cursor-pointer" onClick={() => onSelect(id)}>
                <rect x={0} y={y - ROW / 2} width={LABEL - 4} height={ROW} fill="transparent" />
                <rect x={8} y={y - 6} width={3} height={12} rx={1} fill={m.color} />
                <text x={16} y={y + 3.5} fontSize={10} className="font-mono" fill="#71717a">{id}</text>
                <text x={40} y={y + 3.5} fontSize={11} fill={selected === id ? '#fff' : '#d4d4d8'}>{a.title.length > 20 ? a.title.slice(0, 19) + '…' : a.title}</text>
                <text x={LABEL - 8} y={y + 3.5} fontSize={9.5} textAnchor="end" className="font-mono" fill={a.clips ? '#5cc596' : '#52525b'}>{a.clips}✓{a.rejects ? ` ${a.rejects}✕` : ''}</text>
              </g>
            </g>
          )
        })}
        {/* now line */}
        {live && <><rect x={X(elapsed) - 30} y={TOP} width={30} height={H - TOP} fill="url(#nowg)" /><line x1={X(elapsed)} x2={X(elapsed)} y1={TOP - 4} y2={H} stroke="#3fd9a8" strokeOpacity={0.7} /></>}
        <line x1={LABEL - 2} x2={LABEL - 2} y1={TOP} y2={H} stroke="rgba(255,255,255,.08)" />
      </svg>
      {hover && (
        <div className="pointer-events-none absolute z-20 max-w-[340px] rounded-md border border-white/15 bg-zinc-950/95 px-2.5 py-2 text-[11.5px] shadow-2xl" style={{ left: Math.min(hover.x + 12, w - 350), top: hover.y + 10 }}>
          <div className="mb-1 flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-zinc-500"><span>{hover.st.agentId}</span><span className={KIND_C[hover.st.kind]}>{hover.st.kind}</span><span>T+{fmtT(hover.st.at)}</span></div>
          <div className="text-zinc-200">{hover.st.text}</div>
          {hover.st.url && <div className="mt-1 flex items-center gap-1.5 truncate font-mono text-[10.5px] text-accent"><Fav url={hover.st.url} size={12} />{domain(hover.st.url)}</div>}
        </div>
      )}
    </div>
  )
})

export const KIND_C: Record<TStep['kind'], string> = {
  think: 'text-zinc-400', search: 'text-sky-300', read: 'text-zinc-200', clip: 'text-emerald-300', reject: 'text-rose-300', report: 'text-violet-300', steer: 'text-amber-300', error: 'text-rose-400'
}
const KIND_G: Record<TStep['kind'], string> = { think: '·', search: '◇', read: '○', clip: '●', reject: '✕', report: '■', steer: '▲', error: '!' }

// ---------- source map ----------
const GEO: Record<string, [number, number, string]> = {
  IN: [22, 79, 'India'], US: [39, -98, 'United States'], GB: [54, -2, 'United Kingdom'], DE: [51, 10, 'Germany'], SG: [1.35, 103.8, 'Singapore'],
  AU: [-25, 134, 'Australia'], CA: [56, -106, 'Canada'], FR: [46, 2, 'France'], JP: [36, 138, 'Japan'], CN: [35, 103, 'China'], NL: [52, 5, 'Netherlands'],
  AE: [24, 54, 'UAE'], GL: [8, -30, 'Global / unknown']
}
const KNOWN: [RegExp, string][] = [
  [/zomato|swiggy|blinkit|zepto|indiatimes|livemint|inc42|the-ken|imarc|bluetokai|subko|thirdwave|moneycontrol|ndtv|thehindu|hindustantimes|business-standard|yourstory|entrackr|financialexpress|chaayos|bigbasket|flipkart/, 'IN'],
  [/reddit|nytimes|wsj|bloomberg|forbes|hbr\.org|mckinsey|informs\.org|apha|doi\.org|jstor|nber|sciencedirect|springer|wiley|sagepub|cnbc|reuters|techcrunch|nielsen|starbucks\.com|ssrn|google\.com|youtube|wikipedia|medium\.com|harvard|stanford|mit\.edu/, 'US'],
  [/bbc|ft\.com|theguardian|economist|mintel|euromonitor|kantar/, 'GB'],
  [/statista/, 'DE']
]
export function countryOf(url?: string) {
  const d = domain(url)
  if (!d) return 'GL'
  for (const [re, c] of KNOWN) if (re.test(d)) return c
  const tld: [RegExp, string][] = [[/\.(in|co\.in|gov\.in|ac\.in)$/, 'IN'], [/\.(uk|co\.uk|ac\.uk)$/, 'GB'], [/\.(gov|edu|us)$/, 'US'], [/\.sg$/, 'SG'], [/\.au$/, 'AU'], [/\.ca$/, 'CA'], [/\.de$/, 'DE'], [/\.fr$/, 'FR'], [/\.jp$/, 'JP'], [/\.cn$/, 'CN'], [/\.nl$/, 'NL'], [/\.ae$/, 'AE']]
  for (const [re, c] of tld) if (re.test(d)) return c
  return 'GL'
}
const CITIES: [RegExp, number, number, string][] = [
  [/bengaluru|bangalore/i, 12.97, 77.59, 'Bengaluru'], [/mumbai|bombay/i, 19.07, 72.87, 'Mumbai'], [/delhi|gurgaon|gurugram|noida/i, 28.6, 77.2, 'Delhi NCR'],
  [/pune/i, 18.52, 73.85, 'Pune'], [/hyderabad/i, 17.38, 78.48, 'Hyderabad'], [/chennai/i, 13.08, 80.27, 'Chennai'], [/kolkata/i, 22.57, 88.36, 'Kolkata'],
  [/london|uk\b/i, 51.5, -0.12, 'London'], [/new york|nyc/i, 40.7, -74, 'New York'], [/san francisco|bay area/i, 37.77, -122.4, 'San Francisco'],
  [/singapore/i, 1.35, 103.8, 'Singapore'], [/dubai/i, 25.2, 55.27, 'Dubai'], [/\bus\b|united states|usa/i, 39, -98, 'United States'], [/india/i, 22, 79, 'India']
]
export function homeOf(geo?: string): [number, number, string] {
  for (const [re, la, lo, n] of CITIES) if (geo && re.test(geo)) return [la, lo, n]
  return [12.97, 77.59, 'Bengaluru']
}
const P = (lat: number, lon: number): [number, number] => [((lon + 180) / 360) * 1000, ((90 - lat) / 180) * 500]

type Src = { id: string; url: string; lane: string; rejected?: boolean; title: string }
export const SourceMap = memo(function SourceMap({ evidence, rejected, geography, onPick }: { evidence: Evidence[]; rejected: RunState['rejected']; geography?: string; onPick: (id: string) => void }) {
  const [hov, setHov] = useState<string>()
  const home = homeOf(geography)
  const [hx, hy] = P(home[0], home[1])
  const srcs: Src[] = useMemo(() => [...evidence.map((e) => ({ id: e.id, url: e.url, lane: e.lane, title: e.title })), ...rejected.map((e, i) => ({ id: `${e.id}:r${i}`, url: e.url, lane: e.lane, title: e.title, rejected: true }))], [evidence, rejected])
  const pts = srcs.map((s) => {
    const c = countryOf(s.url)
    const [la, lo] = GEO[c]
    const spread = c === 'GL' ? 10 : c === 'IN' ? 9 : 6
    const [x, y] = P(la + (hash(s.id + 'a') - 0.5) * spread, lo + (hash(s.id + 'b') - 0.5) * spread * 1.4)
    return { ...s, c, x, y }
  })
  const counts = Object.entries(pts.reduce<Record<string, number>>((m, p) => ((m[p.c] = (m[p.c] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1])
  // zoom to where the action is (home + sources), keeping ~16:10
  const xs = [hx, ...pts.map((p) => p.x)], ys = [hy, ...pts.map((p) => p.y)]
  let x0 = Math.min(...xs) - 40, x1 = Math.max(...xs) + 40, y0 = Math.min(...ys) - 50, y1 = Math.max(...ys) + 30
  if (x1 - x0 < 220) { const c = (x0 + x1) / 2; x0 = c - 110; x1 = c + 110 }
  const wantH = (x1 - x0) * 0.62
  if (y1 - y0 < wantH) { const c = (y0 + y1) / 2; y0 = c - wantH / 2; y1 = c + wantH / 2 }
  const vb = `${x0} ${y0} ${x1 - x0} ${y1 - y0}`
  const k = (x1 - x0) / 600 // keep marks a constant on-screen size
  return (
    <div className="relative h-full">
      <svg viewBox={vb} preserveAspectRatio="xMidYMid meet" className="h-full w-full transition-all">
        <defs>
           <pattern id="dots" width="3" height="3" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".8" fill="rgba(148,163,184,.55)" /></pattern>
          <radialGradient id="homeglow"><stop offset="0" stopColor="#3fd9a8" stopOpacity=".45" /><stop offset="1" stopColor="#3fd9a8" stopOpacity="0" /></radialGradient>
        </defs>
        <path d={LAND_PATH} fill="url(#dots)" stroke="rgba(148,163,184,.35)" strokeWidth={0.4} />
        {[...Array(7)].map((_, i) => <line key={i} x1={0} x2={1000} y1={(i + 1) * 62.5} y2={(i + 1) * 62.5} stroke="rgba(255,255,255,.03)" />)}
        {pts.map((p) => {
          const mx = (hx + p.x) / 2, my = Math.min(hy, p.y) - 30 - Math.abs(hx - p.x) * 0.12
          const col = p.rejected ? '#e5788a' : laneMeta(p.lane).color
          const len = Math.hypot(p.x - hx, p.y - hy) * 1.4 + 20
          return <path key={'a' + p.id} d={`M${hx} ${hy} Q ${mx} ${my} ${p.x} ${p.y}`} fill="none" stroke={col} strokeOpacity={hov === p.id ? 0.9 : 0.35} strokeWidth={(hov === p.id ? 1.4 : 0.8) * k} className="draw" style={{ ['--len' as string]: len }} />
        })}
        <circle cx={hx} cy={hy} r={26 * k} fill="url(#homeglow)" />
        <circle cx={hx} cy={hy} r={3 * k} fill="#3fd9a8" />
        <circle cx={hx} cy={hy} r={6 * k} fill="none" stroke="#3fd9a8" strokeWidth={k} opacity={0.6} />
        <text x={hx + 7 * k} y={hy + 14 * k} fontSize={9 * k} className="font-mono" fill="#93ebcd">{home[2].toUpperCase()}</text>
        {pts.map((p) => {
          const col = p.rejected ? '#e5788a' : laneMeta(p.lane).color
          return (
            <motion.g key={p.id} initial={{ opacity: 0, scale: 1.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.2, delay: 0.35 }} style={{ transformOrigin: `${p.x}px ${p.y}px` }}
              className="cursor-pointer" onMouseEnter={() => setHov(p.id)} onMouseLeave={() => setHov(undefined)} onClick={() => !p.rejected && onPick(p.id)}>
              {!p.rejected && <circle cx={p.x} cy={p.y} r={2} fill="none" stroke={col} className="blip" />}
              <circle cx={p.x} cy={p.y} r={(hov === p.id ? 4 : 2.6) * k} fill={p.rejected ? 'none' : col} stroke={col} strokeWidth={p.rejected ? k : 0} />
            </motion.g>
          )
        })}
      </svg>
      {hov && (() => {
        const p = pts.find((x) => x.id === hov)
        if (!p) return null
        return (
          <div className="pointer-events-none absolute left-2 top-2 max-w-[260px] rounded border border-white/15 bg-zinc-950/95 px-2 py-1.5 text-[11px]">
            <div className="flex items-center gap-1.5 font-mono text-[10px] text-zinc-500"><Fav url={p.url} size={12} />{domain(p.url)} · {GEO[p.c][2]}</div>
            <div className={cx('mt-0.5 line-clamp-2', p.rejected ? 'text-rose-300 line-through' : 'text-zinc-200')}>{p.title}</div>
          </div>
        )
      })()}
      <div className="absolute bottom-1.5 right-2 flex flex-col items-end gap-0.5">
        {counts.slice(0, 5).map(([c, n]) => (
          <div key={c} className="flex items-center gap-2 rounded bg-black/60 px-1.5 font-mono text-[10px] text-zinc-400"><span>{GEO[c][2]}</span><span className="text-zinc-100">{n}</span></div>
        ))}
      </div>
    </div>
  )
})

// ---------- heatmaps ----------
export type EvFilter = { lane?: string; stance?: Evidence['stance']; bucket?: number } | null
const STANCES: Evidence['stance'][] = ['supports', 'neutral', 'against']
const ST_C: Record<string, string> = { supports: '92,197,150', neutral: '148,163,184', against: '229,120,138' }

export const EvidenceHeat = memo(function EvidenceHeat({ evidence, evAt, span, filter, onFilter }: { evidence: Evidence[]; evAt?: Record<string, number>; span: number; filter: EvFilter; onFilter: (f: EvFilter) => void }) {
  const B = 12
  const grid = LANES.map((l) => STANCES.map((st) => evidence.filter((e) => e.lane === l.id && e.stance === st).length))
  const time = LANES.map((l) => {
    const row = Array(B).fill(0)
    evidence.filter((e) => e.lane === l.id).forEach((e) => { row[Math.min(B - 1, Math.floor(((evAt?.[e.id] ?? 0) / Math.max(span, 1)) * B))]++ })
    return row
  })
  const max = Math.max(1, ...grid.flat()), tmax = Math.max(1, ...time.flat())
  const on = (f: EvFilter) => onFilter(filter && JSON.stringify(filter) === JSON.stringify(f) ? null : f)
  return (
    <div className="flex h-full flex-col gap-1 p-2">
      <div className="grid grid-cols-[96px_repeat(3,1fr)_8px_repeat(12,1fr)] items-center gap-[3px] font-mono text-[9px] uppercase tracking-wider text-zinc-600">
        <span />
        {STANCES.map((s) => <span key={s} className="text-center">{s === 'supports' ? 'for' : s === 'against' ? 'agst' : 'neut'}</span>)}
        <span />
        {Array.from({ length: B }, (_, i) => <span key={i} className="text-center">{i % 3 === 0 ? fmtT((span / B) * i).slice(1) : ''}</span>)}
      </div>
      {LANES.map((l, i) => (
        <div key={l.id} className="grid flex-1 grid-cols-[96px_repeat(3,1fr)_8px_repeat(12,1fr)] items-stretch gap-[3px]">
          <button type="button" onClick={() => on({ lane: l.id })} className={cx('flex items-center gap-1.5 truncate text-left text-[10.5px] hover:text-white', filter?.lane === l.id && !filter.stance && filter.bucket === undefined ? 'text-white' : 'text-zinc-400')}>
            <span className="h-2 w-2 shrink-0 rounded-sm" style={{ background: laneMeta(l.id).color }} />{l.label.split(' ')[0]}
          </button>
          {STANCES.map((st, j) => {
            const n = grid[i][j]
            const sel = filter?.lane === l.id && filter?.stance === st
            return (
              <button key={st} type="button" title={`${l.label} · ${st}: ${n}`} onClick={() => on({ lane: l.id, stance: st })}
                className={cx('min-h-[18px] rounded-[2px] font-mono text-[10px] transition hover:ring-1 hover:ring-white/50', sel && 'ring-1 ring-white')}
                style={{ background: n ? `rgba(${ST_C[st]},${0.15 + 0.75 * (n / max)})` : 'rgba(255,255,255,.03)', color: n / max > 0.5 ? '#1c2a30' : '#d4d4d8' }}>{n || ''}</button>
            )
          })}
          <span />
          {time[i].map((n, b) => (
            <button key={b} type="button" title={`${l.label} · ${fmtT((span / B) * b)}–${fmtT((span / B) * (b + 1))}: ${n}`} onClick={() => on({ lane: l.id, bucket: b })}
              className={cx('min-h-[18px] rounded-[2px] transition hover:ring-1 hover:ring-white/50', filter?.lane === l.id && filter?.bucket === b && 'ring-1 ring-white')}
              style={{ background: n ? laneMeta(l.id).color : 'rgba(255,255,255,.03)', opacity: n ? 0.3 + 0.7 * (n / tmax) : 1 }} />
          ))}
        </div>
      ))}
    </div>
  )
})

export const ReactionHeat = memo(function ReactionHeat({ mindsets, panel, decision }: { mindsets: Mindset[]; panel: PanelCell[]; decision: DecisionQ }) {
  const [hov, setHov] = useState<PanelCell>()
  const vs = decision.variants
  if (!mindsets.length) return <div className="flex h-full items-center justify-center font-mono text-[11px] text-zinc-600">awaiting mindsets…</div>
  return (
    <div className="relative flex h-full flex-col gap-[3px] p-2">
      <div className="grid gap-[3px] font-mono text-[9px] uppercase text-zinc-500" style={{ gridTemplateColumns: `110px repeat(${vs.length},1fr)` }}>
        <span />{vs.map((v) => <span key={v.id} className="truncate text-center" title={v.label}>{v.label}</span>)}
      </div>
      {mindsets.map((m) => (
        <div key={m.id} className="grid flex-1 gap-[3px]" style={{ gridTemplateColumns: `110px repeat(${vs.length},1fr)` }}>
          <span className="flex items-center truncate text-[10.5px] text-zinc-300" title={m.name}><span className="mr-1 font-mono text-[9px] text-zinc-600">{Math.round(m.share * 100)}%</span>{m.name}</span>
          {vs.map((v) => {
            const c = panel.find((p) => p.mindsetId === m.id && p.variantId === v.id)
            if (!c) return <span key={v.id} className="shimmer min-h-[20px] rounded-[2px]" />
            const net = c.probs.more - c.probs.less - c.probs.switch
            const g = net >= 0
            const a = Math.min(1, Math.abs(net) * 1.6 + 0.12)
            return (
              <motion.button key={v.id} type="button" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} onMouseEnter={() => setHov(c)} onMouseLeave={() => setHov(undefined)}
                className="relative flex min-h-[20px] overflow-hidden rounded-[2px] hover:ring-1 hover:ring-white/60" style={{ background: g ? `rgba(92,197,150,${a * 0.5})` : `rgba(229,120,138,${a * 0.55})` }}>
                {/* stacked reaction bar */}
                <span className="absolute inset-x-0 bottom-0 flex h-[4px]">
                  <span style={{ flex: c.probs.more, background: '#5cc596' }} /><span style={{ flex: c.probs.same, background: '#71717a' }} /><span style={{ flex: c.probs.less, background: '#e2b55c' }} /><span style={{ flex: c.probs.switch, background: '#e5788a' }} />
                </span>
                <span className="m-auto font-mono text-[10px] text-white/90">{(net * 100).toFixed(0)}</span>
              </motion.button>
            )
          })}
        </div>
      ))}
      {hov && (
        <div className="pointer-events-none absolute bottom-2 left-2 right-2 z-10 rounded border border-white/15 bg-zinc-950/95 p-2 text-[11px]">
          <div className="flex gap-3 font-mono text-[10px]">
            <span className="text-emerald-300">more {(hov.probs.more * 100).toFixed(0)}%</span><span className="text-zinc-400">same {(hov.probs.same * 100).toFixed(0)}%</span>
            <span className="text-amber-300">less {(hov.probs.less * 100).toFixed(0)}%</span><span className="text-rose-300">switch {(hov.probs.switch * 100).toFixed(0)}%</span>
            <span className="ml-auto text-zinc-500">n={hov.samples} · spread {hov.spread.toFixed(2)}</span>
          </div>
          {hov.quotes[0] && <div className="mt-1 italic text-zinc-300">“{hov.quotes[0]}” <span className="not-italic text-zinc-600">(simulated)</span></div>}
        </div>
      )}
    </div>
  )
})

// ---------- live feed: clips + interactive log ----------
type Rej = RunState['rejected'][number]
export function ClipCard({ e, rejected, flash, onClick }: { e: Evidence | Rej; rejected?: boolean; flash?: boolean; onClick?: () => void }) {
  const m = laneMeta(e.lane)
  return (
    <motion.div layout initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18, ease: 'easeOut' }}
      id={`ev-${e.id}`} onClick={onClick}
      className={cx('group relative cursor-pointer border-b border-white/[0.06] py-2 pl-3 pr-2 transition hover:bg-white/[0.03]', flash && 'fill-flash', rejected && 'opacity-70')}>
      <span className="absolute inset-y-2 left-0 w-[2px] rounded" style={{ background: rejected ? '#e5788a' : m.color }} />
      <div className="flex items-center gap-1.5 font-mono text-[10px] text-zinc-500">
        <Fav url={e.url} size={13} />
        <span className="truncate">{domain(e.url)}</span>
        <span className="text-zinc-700">·</span>
        <span>{rejected ? '—' : e.id}</span>
        <span className="flex-1" />
        {rejected ? <span className="inline-flex items-center gap-0.5 rounded-sm bg-rose-500/15 px-1 text-rose-300"><X size={9} />REJECTED</span>
          : e.verified ? <span className="inline-flex items-center gap-0.5 rounded-sm bg-emerald-500/15 px-1 text-emerald-300"><Check size={9} />VERIFIED</span>
          : <span className="rounded-sm bg-amber-500/15 px-1 text-amber-300">SNIPPET</span>}
        {!rejected && <span className={cx('rounded-sm px-1 uppercase', e.stance === 'supports' ? 'text-emerald-300' : e.stance === 'against' ? 'text-rose-300' : 'text-zinc-400')}>{e.stance === 'supports' ? '▲ for' : e.stance === 'against' ? '▼ agst' : '◆ neut'}</span>}
      </div>
      <div className={cx('mt-1 text-[12px] leading-snug', rejected ? 'text-rose-300/80 line-through decoration-rose-400/70' : 'text-zinc-100')}>“{e.quote}”</div>
      <div className="mt-0.5 text-[11px] text-zinc-500">{rejected ? (e as Rej).reason : e.claim}</div>
    </motion.div>
  )
}

export function StepCard({ st, a, s, open, onToggle }: { st: TStep; a?: AgentView; s: RunState; open: boolean; onToggle: () => void }) {
  const m = laneMeta(a?.lane ?? 'voice')
  const ev = st.url && (st.kind === 'clip' || st.kind === 'read') ? s.evidence.find((e) => e.url === st.url) : undefined
  const rj = st.url && (st.kind === 'reject' || st.kind === 'read') ? s.rejected.find((e) => e.url === st.url) : undefined
  return (
    <div className={cx('border-b border-white/[0.05] transition', open ? 'bg-white/[0.04]' : 'hover:bg-white/[0.02]')}>
      <button type="button" onClick={onToggle} className="flex w-full items-center gap-2 px-2 py-1 text-left">
        <span className="w-9 shrink-0 font-mono text-[9.5px] text-zinc-600">{fmtT(st.at)}</span>
        <span className="w-5 shrink-0 rounded-sm text-center font-mono text-[9.5px]" style={{ color: m.color, background: `${m.color}18` }}>{st.agentId.replace(/^A/, '')}</span>
        <span className={cx('w-3 shrink-0 text-center text-[11px]', KIND_C[st.kind])}>{KIND_G[st.kind]}</span>
        {st.url && <Fav url={st.url} size={12} />}
        <span className={cx('truncate text-[11.5px]', st.kind === 'think' ? 'text-zinc-500' : st.kind === 'reject' ? 'text-rose-300/80 line-through' : 'text-zinc-300')}>{st.text}</span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="space-y-1.5 px-3 pb-2 pl-[60px] text-[11.5px]">
              <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">{a?.title} · <span className={KIND_C[st.kind]}>{st.kind}</span></div>
              <div className="text-zinc-200">{st.text}</div>
              {st.url && <a href={st.url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 truncate font-mono text-[10.5px] text-accent hover:underline"><Fav url={st.url} size={12} />{st.url.slice(0, 70)}<ExternalLink size={10} /></a>}
              {ev && <div className="rounded border border-emerald-400/25 bg-emerald-500/[0.06] p-1.5"><div className="font-mono text-[9.5px] text-emerald-300">✓ QUOTE VERIFIED ON PAGE · {ev.id}</div><div className="mt-0.5 text-zinc-200">“{ev.quote}”</div></div>}
              {rj && <div className="rounded border border-rose-400/25 bg-rose-500/[0.06] p-1.5"><div className="font-mono text-[9.5px] text-rose-300">✕ VERIFICATION FAILED — {rj.reason}</div><div className="mt-0.5 text-rose-200/70 line-through">“{rj.quote}”</div></div>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export const Feed = memo(function Feed({ s, filter, onFilter, flash, mode, setMode, focusStep }: {
  s: RunState; filter: EvFilter; onFilter: (f: EvFilter) => void; flash?: string; mode: 'clips' | 'log'; setMode: (m: 'clips' | 'log') => void; focusStep?: TStep
}) {
  const [open, setOpen] = useState<string>()
  const span = Math.max(45000, (s.lastAt ?? 0) * 1.08 + 3000)
  const B = 12
  const match = (e: Evidence) => !filter || ((!filter.lane || e.lane === filter.lane) && (!filter.stance || e.stance === filter.stance) &&
    (filter.bucket === undefined || Math.min(B - 1, Math.floor(((s.evAt?.[e.id] ?? 0) / span) * B)) === filter.bucket))
  const clips = [...s.evidence].filter(match).reverse()
  const rej = filter ? [] : [...s.rejected].reverse()
  const log = useMemo(() => {
    const all: (TStep & { k: string })[] = []
    for (const id of s.order) s.agents[id].steps.forEach((st, i) => all.push({ ...st, k: `${id}-${i}` }))
    return all.sort((a, b) => (b.at ?? 0) - (a.at ?? 0)).slice(0, 250)
  }, [s.order, s.agents])
  useEffect(() => {
    if (!focusStep) return
    setMode('log')
    const hit = log.find((x) => x.agentId === focusStep.agentId && x.at === focusStep.at && x.text === focusStep.text)
    if (hit) {
      setOpen(hit.k)
      setTimeout(() => document.getElementById(`st-${hit.k}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 80)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusStep])
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-8 shrink-0 items-center gap-1 px-2">
        {(['clips', 'log'] as const).map((m) => (
          <button key={m} type="button" onClick={() => setMode(m)} className={cx('rounded-md px-2 py-0.5 text-[12px]', mode === m ? 'bg-white/[0.07] text-zinc-100' : 'text-zinc-500 hover:text-zinc-200')}>
            {m === 'clips' ? 'Clippings' : 'Agent log'} <span className="ml-1 inline-block min-w-[20px] font-mono text-[10.5px] tabular-nums text-zinc-500">{m === 'clips' ? s.evidence.length : log.length}</span>
          </button>
        ))}
        <span className="flex-1" />
        {filter && mode === 'clips' && (
          <button type="button" onClick={() => onFilter(null)} className="inline-flex items-center gap-1 rounded-sm bg-accent0/15 px-1.5 py-0.5 font-mono text-[10px] text-accent">
            <Filter size={10} />{[filter.lane && laneMeta(filter.lane).label.split(' ')[0], filter.stance, filter.bucket !== undefined && `t${filter.bucket}`].filter(Boolean).join(' · ')}<X size={10} />
          </button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto scroll-thin">
        {mode === 'clips' ? (
          <>
            {clips.length === 0 && rej.length === 0 && <div className="p-4 font-mono text-[11px] text-zinc-600">{filter ? 'No clippings match this cell.' : 'Verified quotes stream in here as agents clip them…'}</div>}
            <AnimatePresence initial={false}>
              {clips.map((e) => <ClipCard key={e.id} e={e} flash={flash === e.id} />)}
            </AnimatePresence>
            {rej.length > 0 && <div className="label px-3 pb-1 pt-3">Rejected — quote not found on page</div>}
            {rej.map((e, i) => <ClipCard key={'r' + i + e.id} e={e} rejected />)}
          </>
        ) : (
          log.map((st) => <div key={st.k} id={`st-${st.k}`}><StepCard st={st} a={s.agents[st.agentId]} s={s} open={open === st.k} onToggle={() => setOpen(open === st.k ? undefined : st.k)} /></div>)
        )}
      </div>
    </div>
  )
})

export function Panel({ title, right, children, className, hotkey }: { title: React.ReactNode; right?: React.ReactNode; children: React.ReactNode; className?: string; hotkey?: string }) {
  return (
    <section className={cx('panel flex min-h-0 flex-col overflow-hidden', className)}>
      <div className="panel-h shrink-0">
        <span className="text-zinc-300">{title}</span>
        {hotkey && <span className="kbd">{hotkey}</span>}
        <span className="flex-1" />
        {right}
      </div>
      <div className="relative min-h-0 flex-1">{children}</div>
    </section>
  )
}
