'use client'
import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { ArrowUp, X, Search, FileText, Check, ExternalLink } from 'lucide-react'
import { Button, Favicon, LaneAvatar, StatusPill, cx, domain, laneMeta } from '@/components/ui'
import type { AgentView } from './useRun'
import { STEP_ICON } from './SwarmBoard'

export function AgentDrawer({ a, onClose, onSteer }: { a: AgentView; onClose: () => void; onSteer: (text: string) => void }) {
  const m = laneMeta(a.lane)
  const [text, setText] = useState('')
  const feed = useRef<HTMLDivElement>(null)
  useEffect(() => {
    feed.current?.scrollTo({ top: feed.current.scrollHeight, behavior: 'smooth' })
  }, [a.steps.length])
  const closed = a.status === 'done' || a.status === 'stopped' || a.status === 'failed'
  const send = (t: string) => {
    if (!t.trim()) return
    onSteer(t)
    setText('')
  }

  return (
    <motion.aside
      initial={{ x: 40, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 40, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 32 }}
      className="glass-strong absolute inset-y-2 right-2 z-30 flex w-[440px] flex-col overflow-hidden rounded-md"
      style={{ background: '#0b0c0f' }}
      aria-label={`Agent ${a.title}`}
    >
      <div className="relative border-b hairline p-4">
        <div aria-hidden className="absolute inset-x-0 top-0 h-24 opacity-60" style={{ background: `radial-gradient(ellipse at 20% 0%, ${m.color}22, transparent 70%)` }} />
        <div className="relative flex items-start gap-3">
          <LaneAvatar lane={a.lane} size={40} working={a.status === 'working'} />
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-semibold leading-tight">{a.title}</div>
            <div className="mt-0.5 text-[12px] font-medium" style={{ color: m.color }}>{m.label} · worker {a.id}</div>
          </div>
          <StatusPill status={a.status} />
          <button type="button" onClick={onClose} className="rounded-full p-1.5 text-muted transition hover:bg-white/5 hover:text-ink" aria-label="Close agent drawer">
            <X size={16} />
          </button>
        </div>
        <p className="relative mt-3 text-[13px] leading-relaxed text-ink/80"><span className="text-muted">Goal · </span>{a.goal}</p>
        <div className="relative mt-3 grid grid-cols-4 gap-2">
          {[
            { k: 'Searches', v: a.searches, I: Search, c: 'text-ink' },
            { k: 'Pages', v: a.reads, I: FileText, c: 'text-ink' },
            { k: 'Kept', v: a.clips, I: Check, c: 'text-emerald-400' },
            { k: 'Rejected', v: a.rejects, I: X, c: 'text-rose-500' }
          ].map(({ k, v, I, c }) => (
            <div key={k} className="rounded-md bg-white/[0.03] px-2.5 py-2">
              <div className={cx('flex items-center gap-1 font-mono text-[16px] font-semibold', c)}><I size={12} />{v}</div>
              <div className="text-[10.5px] text-muted">{k}</div>
            </div>
          ))}
        </div>
      </div>

      <div ref={feed} className="scroll-thin flex-1 space-y-2 overflow-y-auto p-4">
        {a.steps.length === 0 && <div className="text-shimmer text-[13px]">Spinning up…</div>}
        {a.steps.map((st, i) => {
          const Icon = STEP_ICON[st.kind]
          if (st.kind === 'steer')
            return (
              <motion.div key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="ml-10 rounded-md rounded-br-md bg-accent0/15 ring-1 ring-accent/30 px-3 py-2 text-[12.5px] text-accent">
                <div className="mb-0.5 text-[10px] uppercase tracking-wider text-white/50">You → {a.id}</div>
                {st.text}
              </motion.div>
            )
          if (st.kind === 'clip')
            return (
              <motion.div key={i} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="rounded-md bg-emerald-500/10 p-3 ring-1 ring-inset ring-emerald-400/25">
                <div className="mb-1 flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-emerald-300"><Check size={11} /> Clipped · verified on page</div>
                <div className="font-serif text-[15px] leading-snug text-ink">{st.text}</div>
                {st.url && <SourceLink url={st.url} />}
              </motion.div>
            )
          if (st.kind === 'reject')
            return (
              <motion.div key={i} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="rounded-md bg-rose-500/10 p-3 ring-1 ring-inset ring-rose-400/25">
                <div className="mb-1 flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-rose-400"><X size={11} /> Rejected</div>
                <div className="text-[12.5px] leading-snug text-rose-200/80">
                  <span className="line-through decoration-rose-400">{st.text.split(' — ')[0]}</span>
                  {st.text.includes(' — ') && <div className="mt-1 text-[11.5px] text-rose-400">{st.text.split(' — ').slice(1).join(' — ')}</div>}
                </div>
                {st.url && <SourceLink url={st.url} />}
              </motion.div>
            )
          return (
            <motion.div key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/[0.04] text-muted" style={st.kind === 'report' ? { color: m.color, background: `${m.color}14` } : undefined}>
                {st.kind === 'read' && st.url ? <Favicon url={st.url} size={13} /> : <Icon size={12} />}
              </span>
              <div className="min-w-0 flex-1 pt-0.5 text-[12.5px] leading-snug">
                {st.kind === 'search' ? (
                  <span className="inline-block rounded-md bg-white/[0.04] px-1.5 py-0.5 font-mono text-[11.5px] text-ink">{st.text}</span>
                ) : st.kind === 'read' ? (
                  <a href={st.url} target="_blank" rel="noreferrer" className="group block">
                    <span className="text-ink group-hover:underline">{st.text}</span>
                    <span className="ml-1 text-[11px] text-muted">{domain(st.url)}</span>
                  </a>
                ) : (
                  <span className={st.kind === 'think' ? 'italic text-muted' : st.kind === 'report' ? 'font-medium text-ink' : st.kind === 'error' ? 'text-rose-400' : 'text-ink'}>{st.text}</span>
                )}
              </div>
            </motion.div>
          )
        })}
        {a.status === 'working' && <div className="text-shimmer pl-8 text-[12px]">working…</div>}
      </div>

      <div className="border-t hairline p-3">
        {closed ? (
          <p className="px-1 py-2 text-[12px] text-muted">This worker has {a.status === 'done' ? 'finished' : a.status}. Ask the manager to spawn a follow-up.</p>
        ) : (
          <>
            <div className="no-scrollbar mb-2 flex gap-1.5 overflow-x-auto">
              {['Go deeper', 'Focus on negatives', 'Only sources from 2025', 'Stop'].map((q) => (
                <button key={q} type="button" onClick={() => send(q)} className={cx('shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-medium ring-1 ring-inset transition', q === 'Stop' ? 'text-rose-400 ring-rose-500/30 hover:bg-rose-500/10' : 'text-ink ring-white/10 hover:bg-white/[0.04]')}>
                  {q}
                </button>
              ))}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); send(text) }} className="flex items-center gap-2 rounded-md bg-white/[0.035] p-1.5 pl-3 ring-1 ring-inset ring-white/[0.05] focus-within:ring-sky-300">
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder={`Tell ${a.id} what to do differently…`} className="flex-1 bg-transparent text-[13px] outline-none placeholder:text-faint" />
              <Button type="submit" size="sm" className="!h-8 !w-8 !px-0" aria-label="Send to agent" disabled={!text.trim()}><ArrowUp size={15} /></Button>
            </form>
          </>
        )}
      </div>
    </motion.aside>
  )
}

function SourceLink({ url }: { url: string }) {
  return (
    <a href={url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-muted hover:text-ink">
      <Favicon url={url} size={12} /> {domain(url)} <ExternalLink size={10} />
    </a>
  )
}
