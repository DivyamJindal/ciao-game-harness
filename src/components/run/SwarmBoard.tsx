'use client'
import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Search, FileText, Check, X, Sparkles, MessageCircle, CornerDownRight, AlertCircle } from 'lucide-react'
import type { AgentStep } from '@/lib/types'
import { AgoraMark, LaneAvatar, StatusPill, cx, laneMeta, domain } from '@/components/ui'
import type { AgentView, RunState } from './useRun'

const RESEARCH = new Set(['voice', 'pricing', 'market', 'analogs', 'science'])
const CARD_W = 248
const CARD_H = 150
const GAP_X = 18
const GAP_Y = 22
const MGR_W = 340
const TOP = 132 // y where worker rows start

export const STEP_ICON: Record<AgentStep['kind'], typeof Search> = {
  think: Sparkles, search: Search, read: FileText, clip: Check, reject: X, report: CornerDownRight, steer: MessageCircle, error: AlertCircle
}

export function stepLine(st?: AgentStep) {
  if (!st) return 'Waiting to start…'
  if (st.kind === 'read') return `Reading ${domain(st.url) || st.text}`
  if (st.kind === 'search') return `Searching “${st.text}”`
  if (st.kind === 'steer') return `You: ${st.text}`
  return st.text
}

export function SwarmBoard({ state, selected, onSelect }: { state: RunState; selected?: string; onSelect: (id: string) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(900)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const agents = state.order.map((id) => state.agents[id])
  const cols = Math.max(1, Math.floor((w - 32 + GAP_X) / (CARD_W + GAP_X)))
  const rowW = (n: number) => n * CARD_W + (n - 1) * GAP_X
  const pos = agents.map((_, i) => {
    const r = Math.floor(i / cols)
    const inRow = Math.min(cols, agents.length - r * cols)
    const x0 = (w - rowW(inRow)) / 2
    return { x: x0 + (i % cols) * (CARD_W + GAP_X), y: TOP + r * (CARD_H + GAP_Y) }
  })
  const rows = Math.ceil(agents.length / cols)
  const height = Math.max(420, TOP + rows * (CARD_H + GAP_Y) + 16)
  const mx = w / 2
  const my = 84
  const working = agents.filter((a) => a.status === 'working').length

  const path = (i: number) => {
    const p = pos[i]
    const cx0 = p.x + CARD_W / 2
    const midY = (my + p.y) / 2
    return `M ${cx0} ${p.y} C ${cx0} ${midY}, ${mx} ${midY}, ${mx} ${my}`
  }

  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      {/* dotted canvas */}
      <div aria-hidden className="absolute inset-0 rounded-lg opacity-60" style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,.08) 1px, transparent 1px)', backgroundSize: '20px 20px', maskImage: 'radial-gradient(ellipse at 50% 30%, black 40%, transparent 85%)' }} />

      <svg className="pointer-events-none absolute inset-0" width={w} height={height}>
        {agents.map((a, i) => {
          const c = laneMeta(a.lane).color
          const live = a.status === 'working'
          return (
            <g key={a.id}>
              <path d={path(i)} fill="none" stroke={c} strokeOpacity={live ? 0.12 : 0.1} strokeWidth={live ? 6 : 0} />
              <path d={path(i)} fill="none" stroke={c} strokeOpacity={live ? 0.75 : a.status === 'done' ? 0.35 : 0.18} strokeWidth={1.4} className={live ? 'edge-live' : ''} />
            </g>
          )
        })}
      </svg>

      {/* report pulses travel worker → manager */}
      {agents.map((a, i) =>
        a.pulse > 0 ? (
          <div
            key={`${a.id}-${a.pulse}`}
            className="pulse-dot pointer-events-none"
            style={{ offsetPath: `path('${path(i)}')`, background: laneMeta(a.lane).color, boxShadow: `0 0 0 4px ${laneMeta(a.lane).color}33, 0 0 16px ${laneMeta(a.lane).color}` }}
          />
        ) : null
      )}

      {/* manager node */}
      <div className="absolute" style={{ left: mx - MGR_W / 2, top: 16, width: MGR_W }}>
        <div className="glass-strong flex items-center gap-3 rounded-md px-4 py-3">
          <span className="relative flex h-10 w-10 items-center justify-center rounded-md bg-gradient-to-br from-emerald-500/10 via-sky-500/10 to-violet-500/10 ring-1 ring-white/5">
            {!state.finished && state.stage !== 'idle' && <span className="ping-soft absolute inset-0 rounded-md bg-sky-200/50" />}
            <AgoraMark size={24} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[14px] font-semibold">Manager</div>
            <div className={cx('truncate text-[12px]', state.finished ? 'text-emerald-400' : 'text-muted')}>
              {state.finished ? `Finished · ${agents.length} workers · ${state.evidence.length} clippings` : state.stage === 'idle' ? 'Starting…' : `${working} working · ${agents.length} spawned · ${state.evidence.length} clippings`}
            </div>
          </div>
        </div>
      </div>

      {agents.map((a, i) => (
        <motion.div
          key={a.id}
          initial={{ opacity: 0, scale: 0.85, y: -24 }}
          animate={{ opacity: 1, scale: 1, y: 0, left: pos[i].x, top: pos[i].y }}
          transition={{ type: 'spring', stiffness: 260, damping: 26 }}
          className="absolute"
          style={{ width: CARD_W, height: CARD_H }}
        >
          <WorkerCard a={a} active={selected === a.id} onClick={() => onSelect(a.id)} />
        </motion.div>
      ))}

      {agents.length === 0 && (
        <div className="absolute inset-x-0 text-center text-[13px] text-muted" style={{ top: TOP + 30 }}>
          <span className="text-shimmer">The manager is writing a research plan. Workers will appear here as they spawn.</span>
        </div>
      )}
    </div>
  )
}

function WorkerCard({ a, active, onClick }: { a: AgentView; active: boolean; onClick: () => void }) {
  const m = laneMeta(a.lane)
  const last = a.steps[a.steps.length - 1]
  const Icon = last ? STEP_ICON[last.kind] : Sparkles
  const live = a.status === 'working'
  return (
    <button
      type="button"
      onClick={onClick}
      data-agent={a.id}
      className={cx(
        'group glass relative flex h-full w-full flex-col overflow-hidden rounded-md p-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-18px_rgba(10,10,11,.3)] focus-visible:outline-none focus-visible:ring-2',
        active && 'ring-2'
      )}
      style={{ ['--tw-ring-color' as string]: m.color }}
    >
      <div className="flex items-start gap-2.5">
        <LaneAvatar lane={a.lane} size={30} working={live} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-semibold leading-tight text-ink">{a.title}</div>
          <div className="mt-0.5 truncate text-[11px] font-medium" style={{ color: m.color }}>{m.label} · {a.id}</div>
        </div>
        <StatusPill status={a.status} />
      </div>
      <p className="mt-2 line-clamp-2 text-[11.5px] leading-snug text-muted">{a.goal}</p>
      {RESEARCH.has(a.lane) ? <div className="mt-auto flex items-center gap-3 text-[11px] text-muted">
        <span className="inline-flex items-center gap-1" title="Searches"><Search size={11} />{a.searches}</span>
        <span className="inline-flex items-center gap-1" title="Pages read"><FileText size={11} />{a.reads}</span>
        <span className="inline-flex items-center gap-1 text-emerald-400" title="Clippings kept"><Check size={11} />{a.clips}</span>
        {a.rejects > 0 && <span className="inline-flex items-center gap-1 text-rose-500" title="Clippings rejected"><X size={11} />{a.rejects}</span>}
      </div> : <div className="mt-auto text-[11px] text-muted">{a.steps.filter((x) => x.kind === 'report').length} findings reported</div>}
      <div className="mt-1.5 flex items-center gap-1.5 rounded-lg bg-white/[0.03] px-2 py-1 text-[11px]">
        <Icon size={11} className="shrink-0" style={{ color: last?.kind === 'reject' ? '#f43f5e' : last?.kind === 'clip' ? '#10b981' : m.color }} />
        <motion.span key={a.steps.length} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className={cx('truncate', live ? 'text-ink' : 'text-muted')}>
          {stepLine(last)}
        </motion.span>
      </div>
      {/* progress hairline */}
      <div className="absolute inset-x-0 bottom-0 h-[2px] overflow-hidden">
        {live ? <div className="shimmer h-full w-full" style={{ backgroundImage: `linear-gradient(90deg, transparent, ${m.color}, transparent)` }} /> : a.status === 'done' ? <div className="h-full w-full" style={{ background: m.color, opacity: 0.5 }} /> : null}
      </div>
    </button>
  )
}
