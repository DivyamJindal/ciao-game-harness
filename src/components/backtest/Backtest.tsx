'use client'
import { byokHeaders } from '@/lib/byok'
import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { ArrowLeft, EyeOff, Play, ShieldQuestion, Target, Check, X, Minus } from 'lucide-react'
import type { BacktestCase, BacktestScore, Mindset, PanelCell, Recipe } from '@/lib/types'
import { CASES } from '@/lib/cases'
import { streamRun } from '@/lib/client'
import { briefText, score as scoreCase } from '@/lib/backtest'
import { simulate } from '@/lib/sim'
import { buildSimInput } from '@/components/run/Insights'

const KEY = 'agora:backtest:scores'

/** Blind run: leakage probe -> anonymised research swarm with evidence cutoff -> simulate -> score vs reality. */
async function runBlind(c: BacktestCase, onStatus: (s: string) => void): Promise<BacktestScore> {
  onStatus('Leakage probe…')
  const leak = (await fetch('/api/leak', { method: 'POST', headers: { 'content-type': 'application/json', ...byokHeaders() }, body: JSON.stringify({ brief: briefText(c) }) }).then((r) => r.json())) as { leaked: boolean; guess?: string }
  let mindsets: Mindset[] = []
  const panel: PanelCell[] = []
  let recipe: Recipe | undefined
  let clips = 0
  await streamRun({ ...c.brief, cutoffDate: c.cutoffDate, anonymized: true }, (e) => {
    if (e.t === 'evidence') onStatus(`Researching (pre-${c.cutoffDate.slice(0, 4)} sources)… ${++clips} clippings`)
    if (e.t === 'stage' && e.stage === 'mindsets') onStatus('Building mindsets…')
    if (e.t === 'stage' && e.stage === 'panel') onStatus('Crowd panel reacting…')
    if (e.t === 'mindsets') mindsets = e.items
    if (e.t === 'recipe') recipe = e.recipe
    if (e.t === 'panel') panel.push(e.cell)
    if (e.t === 'error') throw new Error(e.message)
  })
  if (!recipe || !mindsets.length) throw new Error('Run ended without mindsets')
  onStatus('Simulating 2,000 futures…')
  const sim = simulate(buildSimInput(c.brief.product, c.brief.market, c.brief.decision, mindsets, panel, recipe))
  return scoreCase(c, sim, leak)
}
import { Button, Chip, Empty, LinkButton, Wordmark, cx } from '@/components/ui'

export function Backtest() {
  const [revealed, setRevealed] = useState<Record<string, boolean>>({})
  const [scores, setScores] = useState<BacktestScore[]>([])
  useEffect(() => {
    try { setScores(JSON.parse(localStorage.getItem(KEY) || '[]')) } catch { /* ignore */ }
  }, [])
  const [status, setStatus] = useState<Record<string, string>>({})
  const run = async (c: BacktestCase): Promise<void> => {
    try {
      const s = await runBlind(c, (msg) => setStatus((x) => ({ ...x, [c.id]: msg })))
      setScores((prev) => {
        const next = [...prev.filter((p) => p.caseId !== c.id), s]
        localStorage.setItem(KEY, JSON.stringify(next))
        return next
      })
      setStatus((x) => ({ ...x, [c.id]: '' }))
      setRevealed((r) => ({ ...r, [c.id]: true }))
    } catch (e) {
      setStatus((x) => ({ ...x, [c.id]: `Failed: ${(e as Error).message}` }))
    }
  }
  const hit = scores.filter((s) => s.directionCorrect).length
  const inBand = scores.filter((s) => s.withinBand).length

  return (
    <div className="mx-auto w-full max-w-6xl px-6 pb-24">
      <nav className="flex h-16 items-center gap-3">
        <LinkButton href="/" variant="ghost" size="sm" className="!px-2" aria-label="Back"><ArrowLeft size={16} /></LinkButton>
        <Wordmark />
        <span className="text-faint">/</span>
        <span className="text-[14px] font-medium">Backtest lab</span>
      </nav>

      <header className="mt-8 max-w-3xl">
        <h1 className="text-[40px] font-semibold leading-[1.05] tracking-[-0.03em]">Proof it works, <em className="text-muted">misses included.</em></h1>
        <p className="mt-4 text-[15px] leading-relaxed text-muted">
          Each case is a real decision with a known outcome, stored as an anonymised brief. Research may only use sources dated before the decision. A leakage probe asks the model to name the company; if it can, the case is reported separately as contaminated.
        </p>
      </header>

      <div className="mt-8 grid grid-cols-3 gap-4">
        {[
          { l: 'Direction correct', v: scores.length ? `${hit}/${scores.length}` : '—', I: Target },
          { l: 'Outcome inside P10–P90', v: scores.length ? `${inBand}/${scores.length}` : '—', I: Check },
          { l: 'Contaminated (leaked)', v: scores.length ? `${scores.filter((s) => s.leaked).length}` : '—', I: ShieldQuestion }
        ].map(({ l, v, I }) => (
          <div key={l} className="glass rounded-lg p-5">
            <div className="flex items-center gap-2 text-[12px] text-muted"><I size={13} />{l}</div>
            <div className="mt-2 font-mono text-[28px] leading-none tabular-nums">{v}</div>
          </div>
        ))}
      </div>

      {!CASES?.length ? (
        <Empty title="Cases coming soon" body="Backtest briefs are being researched." />
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {CASES.map((c, i) => {
            const open = revealed[c.id]
            return (
              <motion.div key={c.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="glass flex flex-col rounded-lg p-5">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-faint">CASE {String(i + 1).padStart(2, '0')}</span>
                  <Chip className="capitalize">{c.brief.decision.type}</Chip>
                  <span className="flex-1" />
                  <Chip tone="violet"><EyeOff size={10} /> cutoff {c.cutoffDate}</Chip>
                </div>
                <div className="mt-3 text-[15px] font-semibold leading-snug">{c.brief.decision.question}</div>
                <p className="mt-1.5 line-clamp-2 text-[12.5px] text-muted">{c.brief.product.description}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {c.brief.decision.variants.map((v) => <Chip key={v.id} tone={v.isStatusQuo ? 'neutral' : 'sky'}>{v.label}</Chip>)}
                </div>
                {status[c.id] && <div className={cx('mt-3 text-[12px]', status[c.id].startsWith('Failed') ? 'text-rose-400' : 'text-muted animate-pulse')}>{status[c.id]}</div>}
                {open && (
                  <div className="mt-3 rounded-md bg-white/[0.03] p-3 text-[12.5px]">
                    <div className="font-semibold">{c.title}</div>
                    <div className="mt-1 text-muted">{c.actual.summary}</div>
                    <div className="mt-2 flex items-center gap-2"><DirIcon d={c.actual.direction} /> Real outcome index <b className="font-mono">{c.actual.revenueIndex}</b></div>
                  </div>
                )}
                <div className="mt-auto flex items-center gap-2 pt-4">
                  <Button size="sm" disabled={!!status[c.id] && !status[c.id].startsWith('Failed')} onClick={() => void run(c)}><Play size={13} /> {scores.some((s) => s.caseId === c.id) ? 'Re-run blind' : 'Run blind'}</Button>
                  <Button size="sm" variant="ghost" onClick={() => setRevealed({ ...revealed, [c.id]: !open })}>{open ? 'Hide answer' : 'Reveal answer'}</Button>
                </div>
              </motion.div>
            )
          })}
        </div>
      )}

      <div className="glass mt-6 overflow-hidden rounded-lg">
        <div className="border-b hairline px-5 py-3 text-[13px] font-semibold">Scorecard</div>
        <table className="w-full text-left text-[13px]">
          <thead className="text-[11px] uppercase tracking-wider text-faint">
            <tr>{['Case', 'Leak probe', 'Predicted', 'P10 · P50 · P90', 'Actual', 'Direction', 'In band'].map((h) => <th key={h} className="px-5 py-2.5 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody>
            {scores.length === 0 ? (
              <tr><td colSpan={7} className="px-5 py-8 text-center text-[12.5px] text-muted">Run a case blind to score it. Hits and misses are both listed here.</td></tr>
            ) : (
              scores.map((s) => (
                <tr key={s.caseId} className="border-t hairline">
                  <td className="px-5 py-2.5">{CASES.find((c) => c.id === s.caseId)?.title ?? s.caseId}</td>
                  <td className="px-5 py-2.5">{s.leaked ? <Chip tone="amber">Leaked: {s.leakGuess}</Chip> : <Chip tone="green">Clean</Chip>}</td>
                  <td className="px-5 py-2.5"><DirIcon d={s.predictedDirection} /></td>
                  <td className="px-5 py-2.5 font-mono">{s.predicted.p10.toFixed(0)} · {s.predicted.p50.toFixed(0)} · {s.predicted.p90.toFixed(0)}</td>
                  <td className="px-5 py-2.5 font-mono">{s.actualIndex}</td>
                  <td className="px-5 py-2.5">{s.directionCorrect ? <Check size={14} className="text-emerald-400" /> : <X size={14} className="text-rose-500" />}</td>
                  <td className="px-5 py-2.5">{s.withinBand ? <Check size={14} className="text-emerald-400" /> : <X size={14} className="text-rose-500" />}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function DirIcon({ d }: { d: 'up' | 'down' | 'flat' }) {
  return <span className={cx('inline-flex items-center gap-1 font-medium', d === 'up' ? 'text-emerald-400' : d === 'down' ? 'text-rose-400' : 'text-muted')}>{d === 'flat' ? <Minus size={12} /> : d === 'up' ? '↑' : '↓'} {d}</span>
}
