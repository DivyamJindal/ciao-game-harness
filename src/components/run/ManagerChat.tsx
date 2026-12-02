'use client'
import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { ArrowUp, ShieldAlert, AlertCircle } from 'lucide-react'
import { AgoraMark, Button } from '@/components/ui'
import type { RunState } from './useRun'

const STAGE_LABEL: Record<string, string> = { plan: 'Planning', research: 'Research swarm', critique: 'Coverage critique', mindsets: 'Building mindsets', recipe: 'Choosing the method', panel: 'Crowd panel', done: 'Done' }

export function ManagerChat({ state, onSend }: { state: RunState; onSend: (t: string) => void }) {
  const [text, setText] = useState('')
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' })
  }, [state.chat.length])
  const send = (t: string) => {
    if (!t.trim()) return
    onSend(t)
    setText('')
  }
  const working = Object.values(state.agents).filter((a) => a.status === 'working').length

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 border-b hairline px-4 py-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-md bg-gradient-to-br from-emerald-500/10 via-sky-500/10 to-violet-500/10 ring-1 ring-white/5"><AgoraMark size={18} /></span>
        <div className="flex-1">
          <div className="text-[13.5px] font-semibold">Manager</div>
          <div className="text-[11.5px] text-muted">Coordinates the swarm · you can talk to it</div>
        </div>
      </div>

      <div ref={box} className="scroll-thin flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {state.chat.length === 0 && <div className="text-shimmer text-[13px]">Connecting to the manager…</div>}
        {state.chat.map((m, i) => {
          if (m.kind === 'stage')
            return (
              <div key={i} className="flex items-center gap-2 pt-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-faint">
                <span className="h-px flex-1 bg-white/[0.07]" />
                {STAGE_LABEL[m.text] ?? m.text}
                <span className="h-px flex-1 bg-white/[0.07]" />
              </div>
            )
          if (m.kind === 'user')
            return (
              <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="ml-8 rounded-md rounded-br-md bg-accent0/15 ring-1 ring-accent/30 px-3.5 py-2.5 text-[13px] leading-relaxed text-accent">
                {m.text}
              </motion.div>
            )
          if (m.kind === 'critique')
            return (
              <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-md bg-amber-500/10 p-3 ring-1 ring-inset ring-amber-400/25">
                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300"><ShieldAlert size={12} /> Coverage critic</div>
                <ul className="space-y-1 text-[12.5px] text-amber-100/80">
                  {m.extra?.map((x, j) => <li key={j}>· {x}</li>)}
                </ul>
              </motion.div>
            )
          if (m.kind === 'error')
            return (
              <div key={i} className="flex gap-2 rounded-md bg-rose-500/10 p-3 text-[12.5px] text-rose-300 ring-1 ring-inset ring-rose-400/25"><AlertCircle size={14} className="mt-0.5 shrink-0" />{m.text}</div>
            )
          return (
            <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="text-[13.5px] leading-relaxed text-ink/90">
              {m.text}
            </motion.div>
          )
        })}
        {!state.finished && state.stage !== 'idle' && !state.interrupted && (
          <div className="flex items-center gap-2 text-[12px]">
            <span className="flex gap-1">
              {[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-sky-400" style={{ animationDelay: `${i * 120}ms` }} />)}
            </span>
            <span className="text-shimmer">{working ? `Coordinating ${working} worker${working > 1 ? 's' : ''}…` : 'Thinking…'}</span>
          </div>
        )}
      </div>

      <div className="border-t hairline p-3">
        <div className="no-scrollbar mb-2 flex gap-1.5 overflow-x-auto">
          {['Also research Blinkit reviews', 'Find more negative evidence', 'Wrap up now'].map((q) => (
            <button key={q} type="button" onClick={() => send(q)} disabled={state.finished} className="shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-medium text-ink ring-1 ring-inset ring-white/10 transition hover:bg-white/[0.04] disabled:opacity-40">
              {q}
            </button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); send(text) }} className="flex items-end gap-2 rounded-md bg-zinc-900 p-1.5 pl-3 shadow-[0_1px_2px_rgba(0,0,0,.04)] ring-1 ring-inset ring-white/[0.08] focus-within:ring-sky-300">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(text) } }}
            rows={1}
            placeholder={state.finished ? 'Run finished. Ask a follow-up…' : 'Talk to the manager, e.g. “also check Zepto”'}
            className="max-h-28 flex-1 resize-none bg-transparent py-1.5 text-[13px] outline-none placeholder:text-faint"
          />
          <Button type="submit" size="sm" className="!h-8 !w-8 !px-0" aria-label="Send to manager" disabled={!text.trim()}><ArrowUp size={15} /></Button>
        </form>
      </div>
    </div>
  )
}
