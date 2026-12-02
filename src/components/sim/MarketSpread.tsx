'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'
import type { SimInput, SimOutput } from '@/lib/types'
import { deriveSpread, type Spread } from '@/lib/spread'
import { fmtInt, money } from '@/lib/sim'
import { Glass, Meaning, MINDSET_COLORS } from './ui'
import { SpreadMap, DOT_COLORS } from './SpreadMap'
import { ReactionMatrix, WeekHeatmap } from './ReactionHeatmap'

type Props = { input: SimInput; sim: SimOutput; variantId: string; currency?: string; onSelect?: (id: string) => void }

const signedInt = (x: number) => `${x >= 0 ? '+' : '−'}${fmtInt(Math.abs(x))}`

function meaning(s: Spread, week: number, label: string, sq: Spread | null, sqLabel: string) {
  const t = s.totals[week], base = s.totals[0].buyers
  if (week === 0) return `Week 0 is today: ${fmtInt(base)} people buy, about one in ten of the market. Press play to watch ${label} work through each mindset.`
  const won = s.mindsets.reduce((a, m) => a + m.frames[week].adopters, 0)
  const gain = [...s.mindsets].sort((a, b) => b.frames[week].adopters / b.base - a.frames[week].adopters / a.base)[0]
  const lose = [...s.mindsets].sort((a, b) => a.frames[week].kept - b.frames[week].kept)[0]
  const g = gain.frames[week].adopters, gone = 100 * (1 - lose.frames[week].kept)
  const net = t.buyers - base
  return `By week ${week}, ${label} has won ${fmtInt(won)} new buyers, spreading fastest through ${gain.name} (+${fmtInt(g)}, ${((100 * g) / gain.base).toFixed(0)}% on top of those buying today). ${lose.name} are leaving fastest: ${gone.toFixed(0)}% of today's buyers gone. Net ${signedInt(net)} buyers vs today${sq ? `; ${sqLabel} would be at ${signedInt(sq.totals[week].buyers - base)}` : ''}.`
}

function Kpi({ k, v, sub, tone = '' }: { k: string; v: string; sub?: string; tone?: string }) {
  return (
    <div className="min-w-0 px-4 py-3 first:pl-0">
      <div className="label !text-[10px]">{k}</div>
      <div className={`mt-0.5 truncate text-[22px] font-semibold leading-tight tracking-tight tabular-nums ${tone || 'text-ink'}`}>{v}</div>
      <div className="mt-0.5 h-4 truncate text-[11px] tabular-nums text-muted">{sub}</div>
    </div>
  )
}

const LEGEND: { k: string; c: string; ring?: boolean; halo?: boolean; small?: boolean }[] = [
  { k: 'not buying yet', c: DOT_COLORS.empty, small: true },
  { k: 'buying as before', c: DOT_COLORS.same },
  { k: 'buying more', c: DOT_COLORS.more },
  { k: 'buying less', c: DOT_COLORS.less },
  { k: 'switched away (bold: this week)', c: DOT_COLORS.gone, ring: true },
  { k: 'new buyer (halo: joined this week)', c: DOT_COLORS.joined, halo: true }
]

export function MarketSpread({ input, sim, variantId, currency = '₹', onSelect }: Props) {
  const sqId = (input.variants.find(v => v.isStatusQuo) ?? input.variants[0])?.id
  const spread = useMemo(() => deriveSpread(input, sim, variantId), [input, sim, variantId])
  const sqSpread = useMemo(() => (sqId ? deriveSpread(input, sim, sqId) : null), [input, sim, sqId])
  const colors = useMemo(() => input.mindsets.map((_, i) => MINDSET_COLORS[i % MINDSET_COLORS.length]), [input.mindsets])
  const colorById = useMemo(() => Object.fromEntries(input.mindsets.map((m, i) => [m.id, MINDSET_COLORS[i % MINDSET_COLORS.length]])), [input.mindsets])
  const W = spread?.weeks ?? 0

  const [weekState, setWeek] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [wantCompare, setCompare] = useState(false)
  const [hover, setHover] = useState<number | null>(null)
  const [dots, setDots] = useState(0)
  const week = Math.min(weekState, W)
  const canCompare = variantId !== sqId && !!sqSpread
  const compare = wantCompare && canCompare

  // One clock for every canvas: tau is the fractional week. React state changes only when the whole week changes.
  const clock = useRef({ tau: 0, target: 0, playing: false, dragging: false, week: 0, W: 0, raf: 0, last: 0 })
  const drawers = useRef(new Set<(tau: number) => void>())
  const slider = useRef<HTMLInputElement>(null)

  const kick = useCallback(() => {
    const c = clock.current
    if (c.raf) return
    c.last = performance.now()
    const tick = (ts: number) => {
      const dt = Math.min(64, ts - c.last)
      c.last = ts
      c.target = Math.min(c.target, c.W)
      if (c.playing) {
        c.tau = Math.min(c.W, c.tau + dt / Math.min(900, Math.max(450, 9000 / (c.W || 1))))
        c.target = c.tau
        if (c.tau >= c.W) { c.playing = false; setPlaying(false) }
      } else {
        const d = c.target - c.tau
        c.tau = Math.abs(d) < 0.003 ? c.target : c.tau + d * (1 - Math.exp(-dt / 110))
      }
      const el = slider.current
      if (el) {
        if (!c.dragging) el.value = String(c.tau)
        const p = c.W ? (100 * (c.dragging ? c.target : c.tau)) / c.W : 0
        el.style.background = `linear-gradient(to right, #1d4ed8 ${p}%, #e7e5e4 ${p}%)`
      }
      const wk = c.playing ? Math.floor(c.tau + 1e-6) : Math.round(c.target)
      if (wk !== c.week) { c.week = wk; setWeek(wk) }
      drawers.current.forEach(d => d(c.tau))
      c.raf = c.playing || c.tau !== c.target ? requestAnimationFrame(tick) : 0
    }
    c.raf = requestAnimationFrame(tick)
  }, [])

  const subscribe = useCallback((draw: (tau: number) => void) => {
    drawers.current.add(draw)
    draw(clock.current.tau)
    return () => { drawers.current.delete(draw) }
  }, [])

  useEffect(() => { clock.current.W = W; kick() }, [W, kick])
  useEffect(() => { const c = clock.current; return () => { cancelAnimationFrame(c.raf); c.raf = 0 } }, []) // zero it: StrictMode re-mounts

  const goTo = (w: number) => {
    const c = clock.current
    c.playing = false; c.dragging = false; setPlaying(false)
    c.target = Math.min(c.W, Math.max(0, w))
    kick()
  }
  /** End of a drag, however it ends: release the thumb back to the clock and snap to a whole week. */
  const settle = () => { const c = clock.current; if (!c.dragging) return; c.dragging = false; c.target = Math.round(c.target); kick() }
  const toggle = () => {
    const c = clock.current
    c.dragging = false
    if (c.playing) { c.playing = false; c.target = Math.round(c.tau); setPlaying(false) }
    else {
      if (c.target >= c.W - 1e-6) { c.tau = 0; c.target = 0 }
      c.playing = true; setPlaying(true)
    }
    kick()
  }

  if (!spread || !spread.mindsets.length) return null
  const label = input.variants.find(v => v.id === variantId)?.label ?? variantId
  const sqLabel = input.variants.find(v => v.id === sqId)?.label ?? 'Status quo'
  const t = spread.totals[week], sqT = compare ? sqSpread!.totals[week] : null
  const reachable = spread.mindsets.reduce((a, m) => a + m.reachable, 0)
  const perDot = dots ? reachable / dots : 0
  const tickEvery = W <= 13 ? 1 : W <= 20 ? 2 : 4
  const atEnd = week >= W && !playing
  const mapH = compare ? 430 : 470
  const head = (s: Spread, name: string, tag: string) => (
    <div className="mb-1 flex items-baseline justify-between gap-3 border-b border-line pb-1.5">
      <span className="flex items-baseline gap-2 text-xs"><span className="label !text-[10px]">{tag}</span><span className="font-semibold text-ink">{name}</span></span>
      <span className="font-mono text-[11px] tabular-nums text-muted">{fmtInt(s.totals[week].buyers)} buyers · week {week}</span>
    </div>
  )

  return (
    <div className="space-y-5">
      <Glass title="Market spread" subtitle={`How ${label} moves through the market, week by week: who stays, who leaves, and where new buyers appear.`}
        right={
          <div className="flex shrink-0 rounded-md border border-line p-0.5 text-[11px]">
            <button onClick={() => setCompare(false)} className={`rounded px-2.5 py-1 font-medium transition-colors ${!compare ? 'bg-[#1c1917] text-[#ffffff]' : 'text-muted hover:text-ink'}`}>{label}</button>
            <button onClick={() => setCompare(true)} disabled={!canCompare} title={canCompare ? undefined : 'Pick an option other than the status quo to compare'}
              className={`rounded px-2.5 py-1 font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${compare ? 'bg-[#1c1917] text-[#ffffff]' : 'text-muted enabled:hover:text-ink'}`}>Compare with {sqLabel}</button>
          </div>
        }>
        <div className="grid grid-cols-2 divide-line border-y border-line sm:grid-cols-5 sm:divide-x">
          <Kpi k="Week" v={`${week}`} sub={week === 0 ? `today · of ${W}` : `of ${W}`} />
          <Kpi k="Buyers (P50)" v={fmtInt(t.buyers)} sub={sqT ? `${sqLabel}: ${fmtInt(sqT.buyers)}` : t.band ? `P10–P90 ${fmtInt(t.band.p10)}–${fmtInt(t.band.p90)}` : 'before the change'} />
          <Kpi k="New this week" v={week ? `+${fmtInt(t.newAdopters)}` : '—'} tone={week ? 'text-accent' : 'text-faint'} sub={sqT && week ? `${sqLabel}: +${fmtInt(sqT.newAdopters)}` : week ? 'word of mouth + trial' : ''} />
          <Kpi k="Lost this week" v={week ? `−${fmtInt(t.lost)}` : '—'} tone={week ? 'text-[#b91c1c]' : 'text-faint'} sub={sqT && week ? `${sqLabel}: −${fmtInt(sqT.lost)}` : week ? 'switching + natural churn' : ''} />
          <Kpi k="Revenue this week" v={money(t.revenue.p50, currency)} sub={sqT ? `${sqLabel}: ${money(sqT.revenue.p50, currency)}` : week ? `P10–P90 ${money(t.revenue.p10, currency)}–${money(t.revenue.p90, currency)}` : 'before the change'} />
        </div>

        <div className={`mt-3 grid gap-5 ${compare ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'}`}>
          {compare && (
            <div className="min-w-0">
              {head(sqSpread!, sqLabel, 'Status quo')}
              <SpreadMap spread={sqSpread!} colors={colors} week={week} height={mapH} subscribe={subscribe} hover={hover} onHover={setHover} />
            </div>
          )}
          <div className="min-w-0">
            {compare && head(spread, label, 'Selected')}
            <SpreadMap spread={spread} colors={colors} week={week} height={mapH} subscribe={subscribe} hover={hover} onHover={setHover} onDots={setDots} />
          </div>
        </div>

        <div className="mt-2 flex items-center gap-4 rounded-md border border-line bg-[#fafaf9] px-3 py-2.5">
          <button onClick={toggle} className="flex h-8 w-[84px] shrink-0 items-center justify-center gap-1.5 rounded-md bg-[#1d4ed8] text-xs font-medium text-[#ffffff] transition-colors hover:bg-[#1e40af]">
            {playing ? <Pause size={13} fill="currentColor" /> : atEnd ? <RotateCcw size={13} /> : <Play size={13} fill="currentColor" />}
            {playing ? 'Pause' : atEnd ? 'Replay' : 'Play'}
          </button>
          <div className="min-w-0 flex-1 pt-1">
            <input ref={slider} type="range" min={0} max={W} step="any" defaultValue={0} aria-label="Week" aria-valuetext={`Week ${week} of ${W}`}
              onInput={e => { const c = clock.current; c.playing = false; setPlaying(false); c.dragging = true; c.target = Number(e.currentTarget.value); kick() }}
              onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)}
              onPointerUp={settle} onPointerCancel={settle} onLostPointerCapture={settle} onBlur={settle}
              onKeyDown={e => {
                const step = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : e.key === 'PageUp' ? 4 : e.key === 'PageDown' ? -4 : e.key === 'Home' ? -Infinity : e.key === 'End' ? Infinity : 0
                if (!step) return
                e.preventDefault(); clock.current.dragging = false; goTo(Math.round(clock.current.target) + step)
              }}
              className="block h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[#e7e5e4] [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-solid [&::-moz-range-thumb]:border-[#ffffff] [&::-moz-range-thumb]:bg-[#1d4ed8] [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-solid [&::-webkit-slider-thumb]:border-[#ffffff] [&::-webkit-slider-thumb]:bg-[#1d4ed8] [&::-webkit-slider-thumb]:shadow-[0_1px_3px_rgba(28,25,23,.35)]" />
            <div className="mt-1.5 flex justify-between px-[3px]">
              {spread.totals.map((_, f) => (
                <button key={f} onClick={() => goTo(f)} tabIndex={-1} className={`w-4 text-center font-mono text-[9.5px] tabular-nums transition-colors ${f === week ? 'font-semibold text-accent' : 'text-faint hover:text-ink'}`}>
                  {f % tickEvery === 0 || f === week ? f : '·'}
                </button>
              ))}
            </div>
          </div>
          <div className="w-[76px] shrink-0 text-right font-mono text-[11px] uppercase tracking-wide text-muted">Week <span className="font-semibold text-ink">{week}</span>/{W}</div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-muted">
          {LEGEND.map(l => (
            <span key={l.k} className="flex items-center gap-1.5">
              <i className="inline-block rounded-full" style={{
                width: l.small ? 6 : 8, height: l.small ? 6 : 8,
                background: l.ring ? 'transparent' : l.c,
                boxShadow: l.ring ? `inset 0 0 0 1.5px ${l.c}` : l.halo ? `0 0 0 3px rgba(29,78,216,.18)` : undefined
              }} />{l.k}
            </span>
          ))}
          <span className="ml-auto font-mono text-[10.5px] uppercase tracking-wide text-ink">{perDot ? `1 dot ≈ ${perDot >= 10 ? Math.round(perDot) : perDot.toFixed(1)} buyers` : ''}</span>
        </div>
        <p className="mt-2 text-[11px] leading-snug text-faint">
          Illustrative layout: positions are not geography; counts come from the simulation. The {fmtInt(dots)} dots are the {fmtInt(reachable)} people this product could plausibly reach (the simulator&apos;s 40% ceiling), grouped by mindset.
          Each week&apos;s total equals the simulator&apos;s median (P50) weekly buyers; losses among today&apos;s buyers follow its per-mindset switch and retention rates; new buyers are a Bass word-of-mouth reconstruction calibrated to that median. Counts are rounded to whole dots.
        </p>
        <Meaning>{meaning(spread, week, label, compare ? sqSpread : null, sqLabel)}</Meaning>
      </Glass>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <ReactionMatrix input={input} selectedId={variantId} onSelect={onSelect} colors={colorById} />
        <WeekHeatmap spread={spread} week={week} onWeek={goTo} label={label} colors={colorById} />
      </div>
    </div>
  )
}
