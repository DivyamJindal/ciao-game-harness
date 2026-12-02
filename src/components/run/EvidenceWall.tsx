'use client'
import { useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { BadgeCheck, ExternalLink, X, Quote } from 'lucide-react'
import type { Evidence } from '@/lib/types'
import { LANES } from '@/lib/types'
import { Chip, Empty, Favicon, LaneDot, cx, domain, laneMeta } from '@/components/ui'

type Rej = Evidence & { reason: string }
const STANCE: Record<Evidence['stance'], { label: string; tone: 'green' | 'red' | 'neutral' }> = {
  supports: { label: 'Supports', tone: 'green' },
  against: { label: 'Against', tone: 'red' },
  neutral: { label: 'Neutral', tone: 'neutral' }
}

export function EvidenceCard({ e, flash, compact }: { e: Evidence | Rej; flash?: boolean; compact?: boolean }) {
  const m = laneMeta(e.lane)
  const rejected = 'reason' in e
  return (
    <motion.div
      layout={!compact}
      id={`ev-${e.id}`}
      initial={{ opacity: 0, y: 16, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 300, damping: 28 }}
      className={cx('glass relative mb-3 break-inside-avoid overflow-hidden rounded-md p-4', flash && 'ring-2 ring-emerald-400', rejected && 'opacity-80', compact && 'mb-0 h-full p-3.5')}
    >
      <span aria-hidden className="absolute inset-y-0 left-0 w-[3px]" style={{ background: rejected ? '#f43f5e' : m.color }} />
      <div className="flex items-center gap-1.5">
        <span className="font-mono text-[11px] font-semibold text-ink">{rejected ? '—' : e.id}</span>
        <LaneDot lane={e.lane} />
        <span className="truncate text-[11px] font-medium" style={{ color: m.color }}>{m.label}</span>
        <span className="flex-1" />
        {rejected ? <Chip tone="red"><X size={10} /> Rejected</Chip> : <Chip tone={STANCE[e.stance].tone}>{STANCE[e.stance].label}</Chip>}
        {e.verified && <BadgeCheck size={15} className="text-emerald-500" aria-label="Quote verified on the page" />}
      </div>
      <div className={cx('mt-2.5 font-serif leading-snug text-ink', compact ? 'line-clamp-3 text-[15px]' : 'text-[17px]', rejected && 'text-rose-200/70 line-through decoration-rose-400/80')}>
        <Quote size={12} className="-mt-1 mr-1 inline text-faint" />
        {e.quote}
      </div>
      {!compact && <p className="mt-2 text-[12.5px] leading-snug text-muted">{rejected ? <span className="text-rose-400">{(e as Rej).reason}</span> : e.claim}</p>}
      <a href={e.url} target="_blank" rel="noreferrer" className="mt-3 flex items-center gap-1.5 text-[11.5px] text-muted hover:text-ink">
        <Favicon url={e.url} size={13} />
        <span className="truncate">{domain(e.url)}</span>
        {e.date && <span className="text-faint">· {e.date}</span>}
        <ExternalLink size={10} className="shrink-0" />
      </a>
    </motion.div>
  )
}

export function EvidenceWall({ evidence, rejected, flash, running }: { evidence: Evidence[]; rejected: Rej[]; flash?: string; running: boolean }) {
  const [lane, setLane] = useState<string>('all')
  const [stance, setStance] = useState<string>('all')
  const [showRej, setShowRej] = useState(false)
  const list = [...evidence, ...(showRej ? rejected : [])].filter((e) => (lane === 'all' || e.lane === lane) && (stance === 'all' || e.stance === stance || 'reason' in e))
  const counts = Object.fromEntries(LANES.map((l) => [l.id, evidence.filter((e) => e.lane === l.id).length]))

  if (!evidence.length && !rejected.length)
    return <Empty icon={<Quote size={18} />} title={running ? 'Clippings will land here' : 'No evidence yet'} body="Every clipping is a verbatim quote that was found on the fetched page. Anything that fails that check is shown struck through, never silently used." />

  const pill = (active: boolean) => cx('rounded-full px-3 py-1 text-[12px] font-medium transition', active ? 'bg-zinc-100 text-zinc-950' : 'text-muted hover:bg-white/[0.04] hover:text-ink')
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        <button type="button" className={pill(lane === 'all')} onClick={() => setLane('all')}>All lanes · {evidence.length}</button>
        {LANES.map((l) => (
          <button key={l.id} type="button" className={cx(pill(lane === l.id), 'inline-flex items-center gap-1.5')} onClick={() => setLane(l.id)}>
            <LaneDot lane={l.id} /> {l.label} <span className="opacity-60">{counts[l.id]}</span>
          </button>
        ))}
        <span className="mx-1 h-4 w-px bg-white/10" />
        {(['all', 'supports', 'against', 'neutral'] as const).map((s) => (
          <button key={s} type="button" className={pill(stance === s)} onClick={() => setStance(s)}>{s === 'all' ? 'Any stance' : STANCE[s].label}</button>
        ))}
        <span className="flex-1" />
        <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] text-muted">
          <input type="checkbox" checked={showRej} onChange={(e) => setShowRej(e.target.checked)} className="accent-rose-500" />
          Show rejected ({rejected.length})
        </label>
      </div>
      <div className="columns-1 gap-3 md:columns-2 xl:columns-3">
        <AnimatePresence>
          {list.map((e) => <EvidenceCard key={e.id + ('reason' in e ? 'r' : '')} e={e} flash={flash === e.id} />)}
        </AnimatePresence>
      </div>
    </div>
  )
}
