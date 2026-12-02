'use client'
import { useEffect, useRef, useState } from 'react'
import { ChevronRight, ArrowUp, BadgeCheck } from 'lucide-react'
import type { RunState, AgentView, TStep } from './useRun'
import { Favicon, cx, domain, laneMeta } from '@/components/ui'

/** Claude Code / Codex-style research transcript: manager text, nested worker rows, evidence column. */
export function ResearchTranscript({ s, running, onSend, onEvidence, onContinue }: { s: RunState; running: boolean; onSend: (text: string, agentId?: string) => void; onEvidence?: (id: string) => void; onContinue?: () => void }) {
  const chat = s.chat.filter((m) => m.kind !== 'stage')
  const head = chat.slice(0, 2)
  const tail = chat.slice(2)
  const agents = s.order.map((id) => s.agents[id]).filter(Boolean)
  const bottom = useRef<HTMLDivElement>(null)
  const [msg, setMsg] = useState('')
  useEffect(() => { if (running) bottom.current?.scrollIntoView({ block: 'end' }) }, [running, s.chat.length])

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Strip s={s} agents={agents} />
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_360px]">
        <div className="scroll-thin min-h-0 overflow-y-auto">
          <div className="mx-auto max-w-[760px] px-10 py-10">
            <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-zinc-500">Step 4 · Research</div>
            <h1 className="mt-2 text-[28px] font-semibold tracking-[-0.03em] text-ink">{s.finished ? `Research complete: ${s.evidence.length} verified quotes.` : "The swarm is gathering evidence."}</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-muted">A manager plans the research and spawns workers. Each one searches, reads pages and keeps only quotes it can verify. Open any worker to see its log or steer it.</p>
            <div className="mt-10 space-y-5">
              {head.map((m) => <Msg key={m.id} kind={m.kind} text={m.text} />)}
              {agents.length > 0 && (
                <div className="relative ml-2 border-l border-line pl-6">
                  {agents.map((a) => <AgentRow key={a.id} a={a} onSteer={(t) => onSend(t, a.id)} />)}
                </div>
              )}
              {tail.map((m) => <Msg key={m.id} kind={m.kind} text={m.text} />)}
              {running && <div className="text-shimmer text-[14px]">Working…</div>}
              {s.finished && onContinue && (
                <button type="button" onClick={onContinue} className="mt-6 inline-flex h-11 items-center gap-2 rounded-lg bg-ink px-5 text-[14px] font-medium text-[#fafaf9] hover:opacity-90">Continue to mindsets →</button>
              )}
              <div ref={bottom} />
            </div>
          </div>
        </div>
        <aside className="scroll-thin min-h-0 overflow-y-auto border-l border-line bg-[#ffffff] px-5 py-8">
          <div className="flex items-baseline justify-between">
            <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-zinc-500">Evidence</div>
            <div className="font-mono text-[11px] text-zinc-500">{s.evidence.length} verified · {s.rejected.length} rejected</div>
          </div>
          <div className="mt-5 space-y-3">
            {s.evidence.length === 0 && <p className="text-[13px] text-zinc-500">Citations appear here as workers verify them.</p>}
            {[...s.evidence].reverse().map((e) => (
              <button key={e.id} id={`ev-${e.id}`} type="button" onClick={() => onEvidence?.(e.id)} className="block w-full rounded-lg border border-line bg-[#ffffff] p-4 text-left transition hover:border-zinc-600">
                <div className="flex items-center gap-2 text-[12px] text-muted">
                  <Favicon url={e.url} size={14} />
                  <span className="truncate">{domain(e.url)}</span>
                  <span className="flex-1" />
                  <span className="font-mono text-[11px] text-zinc-500">{e.id}</span>
                </div>
                <p className="mt-2.5 text-[13.5px] leading-snug text-ink">“{e.quote}”</p>
                {e.verified && <div className="mt-2.5 inline-flex items-center gap-1 font-mono text-[10.5px] uppercase tracking-wider text-[#15803d]"><BadgeCheck size={12} /> verified</div>}
              </button>
            ))}
          </div>
        </aside>
      </div>
      <form className="border-t border-line bg-[#fafaf9] px-10 py-4" onSubmit={(e) => { e.preventDefault(); if (msg.trim()) { onSend(msg.trim()); setMsg('') } }}>
        <div className="mx-auto flex max-w-[760px] items-center gap-2 rounded-xl border border-line bg-[#ffffff] px-4 py-2">
          <input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Message the manager, e.g. “also check Blinkit reviews”" className="flex-1 bg-transparent py-1.5 text-[14px] outline-none placeholder:text-zinc-600" />
          <button type="submit" aria-label="Send" className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink text-[#fafaf9] disabled:opacity-30" disabled={!msg.trim()}><ArrowUp size={15} /></button>
        </div>
      </form>
    </div>
  )
}

function Msg({ kind, text }: { kind: string; text: string }) {
  if (kind === 'user') return <div className="ml-auto max-w-[80%] rounded-xl bg-[#f5f5f4] px-4 py-2.5 text-[14px] text-ink">{text}</div>
  return (
    <div className="flex gap-3">
      <span className={cx('mt-2 h-1.5 w-1.5 shrink-0 rounded-full', kind === 'error' ? 'bg-[#b91c1c]' : kind === 'critique' ? 'bg-[#a16207]' : 'bg-ink')} />
      <p className={cx('whitespace-pre-wrap text-[15px] leading-relaxed', kind === 'error' ? 'text-[#b91c1c]' : 'text-ink')}>{text}</p>
    </div>
  )
}

const DOT: Record<string, string> = { working: 'bg-[#1d4ed8] animate-pulse', waiting: 'bg-[#a16207]', done: 'bg-[#15803d]', failed: 'bg-[#b91c1c]', stopped: 'bg-zinc-600', queued: 'bg-zinc-700' }

function AgentRow({ a, onSteer }: { a: AgentView; onSteer: (t: string) => void }) {
  const [open, setOpen] = useState(false)
  const [t, setT] = useState('')
  const last = [...a.steps].reverse().find((x) => x.kind !== 'think') ?? a.steps[a.steps.length - 1]
  return (
    <div className="relative py-1.5">
      <span className="absolute -left-6 top-[19px] h-px w-4 bg-line" />
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left hover:bg-[#f5f5f4]">
        <ChevronRight size={14} className={cx('shrink-0 text-zinc-500 transition-transform', open && 'rotate-90')} />
        <span className={cx('h-2 w-2 shrink-0 rounded-full', DOT[a.status] ?? 'bg-zinc-600')} />
        <span className="shrink-0 font-mono text-[12px] text-zinc-500">{a.id}</span>
        <span className="shrink-0 text-[14px] font-medium text-ink">{a.title}</span>
        <span className="min-w-0 flex-1 truncate text-[13px] text-zinc-500">{last ? `· ${stepLabel(last)}` : `· ${a.goal}`}</span>
        <span className="shrink-0 font-mono text-[11.5px] text-zinc-500">{a.clips} clip{a.clips === 1 ? '' : 's'}</span>
      </button>
      {open && (
        <div className="ml-9 mt-1 border-l border-line pb-2 pl-5">
          <p className="mb-2 text-[13px] text-muted">{a.goal}</p>
          <ul className="space-y-1.5 font-mono text-[12px] leading-relaxed">
            {a.steps.map((st, i) => (
              <li key={i} className={cx('flex gap-2', st.kind === 'clip' ? 'text-[#15803d]' : st.kind === 'reject' || st.kind === 'error' ? 'text-[#b91c1c]' : st.kind === 'steer' ? 'text-[#a16207]' : 'text-muted')}>
                <span className="w-14 shrink-0 text-zinc-600">{st.kind}</span>
                <span className="min-w-0 break-words">{st.kind === 'clip' ? '✓ ' : st.kind === 'reject' ? '✕ ' : ''}{st.kind === 'read' && st.url ? domain(st.url) : st.text}</span>
              </li>
            ))}
          </ul>
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (t.trim()) { onSteer(t.trim()); setT('') } }}>
            <input value={t} onChange={(e) => setT(e.target.value)} placeholder={`Steer ${a.id}…`} className="flex-1 rounded-md border border-line bg-[#ffffff] px-3 py-1.5 text-[13px] outline-none focus:border-zinc-500" />
            <button type="submit" className="rounded-md border border-line px-3 text-[12.5px] text-muted hover:text-ink">Steer</button>
          </form>
        </div>
      )}
    </div>
  )
}

function stepLabel(st: TStep) {
  if (st.kind === 'search') return `searching “${st.text}”`
  if (st.kind === 'read') return `reading ${st.url ? domain(st.url) : st.text}`
  if (st.kind === 'clip') return `clipped a quote`
  if (st.kind === 'reject') return `rejected: ${st.text}`
  return st.text
}

/** Subtle timeline: each worker as a thin bar from spawn to now/last step. */
function Strip({ s, agents }: { s: RunState; agents: AgentView[] }) {
  const span = Math.max(30000, (s.lastAt ?? 0) * 1.05)
  return (
    <div className="scroll-thin max-h-[76px] overflow-y-auto border-b border-line bg-[#fafaf9] px-10 py-2.5">
      <div className="space-y-[3px]">
        {agents.map((a) => {
          const start = a.spawnAt ?? 0
          const end = a.steps.length ? (a.steps[a.steps.length - 1].at ?? s.lastAt ?? start) : start
          return (
            <div key={a.id} className="flex items-center gap-3">
              <span className="w-8 font-mono text-[10px] text-zinc-500">{a.id}</span>
              <div className="relative h-[3px] flex-1 rounded-full bg-[#f5f5f4]">
                <span className="absolute inset-y-0 rounded-full" style={{ left: `${(start / span) * 100}%`, width: `${Math.max(1, ((end - start) / span) * 100)}%`, background: laneMeta(a.lane).color, opacity: a.status === 'done' ? 0.45 : 0.9 }} />
              </div>
            </div>
          )
        })}
        {agents.length === 0 && <div className="font-mono text-[11px] text-zinc-500">Planning…</div>}
      </div>
    </div>
  )
}
