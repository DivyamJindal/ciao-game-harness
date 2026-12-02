'use client'
import { Fragment, useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { Brain, BookOpen, FlaskConical, Gavel, Target, AlertTriangle, RefreshCcw, ListChecks, OctagonX, ExternalLink, Sparkles } from 'lucide-react'
import type { DecisionQ, Market, Mindset, PanelCell, Product, SimInput, SimOutput, Verdict, Evidence } from '@/lib/types'
import { parseCount, parsePrice } from '@/lib/store'
import { decide } from '@/lib/client'
import { mockDecide } from '@/lib/mock'
import { Playground } from '@/components/sim'
import { Button, Chip, Empty, EvidenceChip, Gauge, Spinner, cx } from '@/components/ui'

const MCOL = ['#0ea5e9', '#10b981', '#8b5cf6', '#f59e0b', '#f43f5e', '#14b8a6', '#6366f1']

/** Render text with [E#] citations as clickable chips. */
export function Cite({ text, onEvidence }: { text: string; onEvidence: (id: string) => void }) {
  const parts = text.split(/\[(E\d+)\]/g)
  return (
    <>
      {parts.map((p, i) => (i % 2 ? <Fragment key={i}> <EvidenceChip id={p} onClick={onEvidence} /></Fragment> : <Fragment key={i}>{p}</Fragment>))}
    </>
  )
}

// ---------- Mindsets ----------
export function MindsetsTab({ mindsets, panel, decision, onEvidence, running }: { mindsets: Mindset[]; panel: PanelCell[]; decision: DecisionQ; onEvidence: (id: string) => void; running: boolean }) {
  if (!mindsets.length)
    return <Empty icon={<Brain size={18} />} title={running ? 'Mindsets are built after the research' : 'No mindsets'} body="Mindsets are defined by behaviour — habits, reference prices, triggers — never by demographics. Each trait cites the clippings behind it." />
  return (
    <div className="space-y-6">
      <div className="glass flex h-3 overflow-hidden rounded-full p-0">
        {mindsets.map((m, i) => (
          <motion.div key={m.id} initial={{ width: 0 }} animate={{ width: `${m.share * 100}%` }} transition={{ duration: 0.3, delay: i * 0.04 }} style={{ background: MCOL[i % MCOL.length] }} title={`${m.name} ${Math.round(m.share * 100)}%`} />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        {mindsets.map((m, i) => (
          <motion.div key={m.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} className="glass rounded-md p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-md bg-white/[0.04] text-[14px] font-semibold text-zinc-200"><span className="mr-0.5 h-1.5 w-1.5 rounded-full" style={{ background: MCOL[i % MCOL.length] }} />{m.name[0]}</div>
              <div className="min-w-0 flex-1">
                <div className="text-[16px] font-semibold leading-tight">{m.name}</div>
                <div className="mt-0.5 text-[12px] text-muted">{m.channel}</div>
              </div>
              <div className="text-right">
                <div className="font-mono text-[24px] leading-none tabular-nums">{Math.round(m.share * 100)}<span className="text-[16px] text-muted">%</span></div>
                <div className="text-[10.5px] text-muted">of buyers</div>
              </div>
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-ink/80">{m.description}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {m.jobs.map((j) => <Chip key={j} tone="sky">{j}</Chip>)}
              {m.triggers.map((t) => <Chip key={t} tone="amber">⚡ {t}</Chip>)}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Gauge label="Loss aversion λ" value={m.psych.lossAversion} min={1} max={3} display={m.psych.lossAversion.toFixed(2)} color="#f43f5e" hint="Price rises hurt λ× more than equal cuts help (Kahneman–Tversky)" />
              <Gauge label="Elasticity band" value={-(m.psych.elasticity[0] + m.psych.elasticity[1]) / 2} min={0} max={2.5} display={`${m.psych.elasticity[0]}…${m.psych.elasticity[1]}`} color="#f59e0b" hint="% change in demand per % change in price" />
              <Gauge label="Habit" value={m.psych.habit} min={0} max={1} display={`${Math.round(m.psych.habit * 100)}%`} color="#0ea5e9" hint="Probability of sticking with the status quo" />
              <Gauge label="Bass p / q" value={m.psych.bassQ} min={0} max={0.6} display={`${m.psych.bassP} / ${m.psych.bassQ}`} color="#8b5cf6" hint="Diffusion: innovation (p) and imitation (q)" />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t hairline pt-3">
              <span className="text-[11px] text-muted">Evidence</span>
              {m.evidence.map((e) => <EvidenceChip key={e} id={e} onClick={onEvidence} />)}
              <span className="flex-1" />
              <Chip tone={m.confidence === 'high' ? 'green' : m.confidence === 'medium' ? 'sky' : 'amber'}>{m.confidence} confidence</Chip>
              {m.psych.refPrice > 0 && <Chip>ref ₹{m.psych.refPrice}</Chip>}
            </div>
          </motion.div>
        ))}
      </div>
      {panel.length > 0 && <PanelGrid mindsets={mindsets} panel={panel} decision={decision} />}
    </div>
  )
}

function PanelGrid({ mindsets, panel, decision }: { mindsets: Mindset[]; panel: PanelCell[]; decision: DecisionQ }) {
  const [hover, setHover] = useState<PanelCell | null>(null)
  const seg = [
    { k: 'more', c: '#10b981', l: 'Buy more' },
    { k: 'same', c: '#d4d4d8', l: 'Same' },
    { k: 'less', c: '#f59e0b', l: 'Less' },
    { k: 'switch', c: '#f43f5e', l: 'Switch' }
  ] as const
  return (
    <div className="glass rounded-md p-5">
      <div className="flex items-baseline justify-between">
        <div>
          <div className="text-[15px] font-semibold">Crowd panel</div>
          <div className="text-[12px] text-muted">Stated reactions, each mindset × option, {panel[0]?.samples ?? 8} samples per cell. Quotes are simulated.</div>
        </div>
        <div className="flex gap-3 text-[11px] text-muted">{seg.map((s) => <span key={s.k} className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm" style={{ background: s.c }} />{s.l}</span>)}</div>
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-separate border-spacing-y-1.5 text-[12px]">
          <thead>
            <tr>
              <th className="w-40 text-left font-medium text-muted" />
              {decision.variants.map((v) => <th key={v.id} className="px-2 text-left font-medium text-muted">{v.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {mindsets.map((m) => (
              <tr key={m.id}>
                <td className="pr-3 font-medium">{m.name}</td>
                {decision.variants.map((v) => {
                  const c = panel.find((x) => x.mindsetId === m.id && x.variantId === v.id)
                  return (
                    <td key={v.id} className="px-2">
                      {c ? (
                        <div onMouseEnter={() => setHover(c)} onMouseLeave={() => setHover(null)} className="flex h-6 cursor-default overflow-hidden rounded-md ring-1 ring-white/5">
                          {seg.map((s) => <motion.div key={s.k} initial={{ width: 0 }} animate={{ width: `${c.probs[s.k] * 100}%` }} style={{ background: s.c }} />)}
                        </div>
                      ) : (
                        <div className="shimmer h-6 rounded-md" />
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-2 min-h-[22px] text-[12.5px] text-muted">
        {hover ? (
          <span>
            <b className="text-ink">{mindsets.find((m) => m.id === hover.mindsetId)?.name}</b> · more {pct(hover.probs.more)} · same {pct(hover.probs.same)} · less {pct(hover.probs.less)} · switch {pct(hover.probs.switch)} — <i className="text-[13px] text-ink">“{hover.quotes[0]}”</i>
          </span>
        ) : (
          'Hover a cell to hear that mindset.'
        )}
      </div>
    </div>
  )
}
const pct = (x: number) => `${Math.round(x * 100)}%`

// ---------- Method ----------
export function MethodTab({ state }: { state: { recipe?: import('@/lib/types').Recipe; running: boolean } }) {
  const r = state.recipe
  if (!r) return <Empty icon={<BookOpen size={18} />} title="The method is chosen after the mindsets" body="The science lane finds the mechanism behind this kind of decision. The manager then picks a simulation recipe and cites every parameter." />
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.3fr_1fr]">
      <div className="glass rounded-md p-6">
        <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-muted"><FlaskConical size={14} /> How we simulate this decision</div>
        <p className="mt-3 text-[16px] leading-[1.55] text-zinc-200">{r.summary}</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Gauge label="Intent → action discount" value={r.intentToAction} min={0} max={1} display={`${Math.round(r.intentToAction * 100)}%`} color="#0ea5e9" hint="Stated intent overstates action; this fraction of stated changes is assumed to happen" />
          <Gauge label="Competitor responds" value={r.competitorMatchProb} min={0} max={1} display={`${Math.round(r.competitorMatchProb * 100)}% of worlds`} color="#f43f5e" />
        </div>
      </div>
      <div className="glass rounded-md p-6">
        <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-muted"><BookOpen size={14} /> Cited research</div>
        <ol className="mt-3 space-y-3">
          {r.citations.map((c, i) => (
            <li key={c.id} className="flex gap-3">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 font-mono text-[11px] font-semibold text-emerald-300">{i + 1}</span>
              <div>
                <a href={c.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[13px] font-medium text-ink hover:underline">{c.title}<ExternalLink size={10} /></a>
                <div className="text-[12px] text-muted">{c.why}</div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}

// ---------- Simulate ----------
export function buildSimInput(product: Product, market: Market, decision: DecisionQ, mindsets: Mindset[], panel: PanelCell[], recipe: import('@/lib/types').Recipe): SimInput {
  return {
    mindsets,
    panel,
    variants: decision.variants,
    recipe,
    marketSize: parseCount(market.marketSize.value) || 1_000_000,
    basePrice: parsePrice(product.prices) || 100,
    weeks: Number(market.horizonWeeks.value) || 12,
    worlds: 2000
  }
}

export function SimulateTab({ input, onResult, waiting }: { input: SimInput | null; onResult: (s: SimOutput) => void; waiting: string }) {
  if (!input) return <Empty icon={<Sparkles size={18} />} title="The simulation unlocks when the crowd panel finishes" body={waiting} />
  return <Playground input={input} onResult={onResult} />
}

// ---------- Decision ----------
export function DecisionTab(p: {
  product: Product; market: Market; decision: DecisionQ; evidence: Evidence[]; mindsets: Mindset[]; sim?: SimOutput; verdict?: Verdict; mock: boolean
  onVerdict: (v: Verdict) => void; onEvidence: (id: string) => void; goSimulate: () => void
}) {
  const { sim, verdict, onVerdict } = p
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState<string>()
  const run = async () => {
    if (!sim) return
    setLoading(true)
    setErr(undefined)
    try {
      const v = p.mock ? (await new Promise((r) => setTimeout(r, 1400)), mockDecide(p.decision, sim)) : await decide({ product: p.product, market: p.market, decision: p.decision, evidence: p.evidence, mindsets: p.mindsets, sim })
      onVerdict(v)
    } catch (e) {
      setErr(String((e as Error)?.message || e))
      onVerdict(mockDecide(p.decision, sim))
    } finally {
      setLoading(false)
    }
  }
  // auto-write once a simulation exists
  useEffect(() => {
    if (sim && !verdict && !loading) void run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!sim])

  if (!sim)
    return (
      <Empty icon={<Gavel size={18} />} title="Run the simulation first" body="The decision is written from the simulated futures plus the evidence, so it needs a simulation result.">
        <Button onClick={p.goSimulate}>Open Simulate</Button>
      </Empty>
    )
  if (!verdict || loading)
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24">
        <Spinner size={22} />
        <div className="text-shimmer text-[14px]">Weighing {sim.variants.length} options across 2,000 futures against the evidence…</div>
      </div>
    )
  const v = verdict
  const vs = sim.variants.find((x) => x.variantId === v.recommendedVariantId)
  const rec = p.decision.variants.find((x) => x.id === v.recommendedVariantId)
  const conf = { low: 0.33, medium: 0.66, high: 1 }[v.confidence]
  return (
    <div className="space-y-4">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="glass-strong relative overflow-hidden rounded-lg p-8">
        <div aria-hidden className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-gradient-to-br from-emerald-500/15 via-sky-500/15 to-violet-500/15 opacity-50 blur-3xl" />
        <div className="relative flex flex-wrap items-start gap-8">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-emerald-400"><Gavel size={14} /> Recommendation</div>
            <h2 className="mt-3 max-w-3xl text-[34px] font-semibold leading-[1.1] tracking-[-0.03em] text-ink">{v.headline}</h2>
            {rec && <div className="mt-4 flex flex-wrap gap-2"><Chip tone="green" className="!text-[12px]">{rec.label}</Chip><Chip className="!text-[12px]">{rec.description}</Chip></div>}
            {err && <div className="mt-3 text-[12px] text-amber-300">Backend decision failed ({err}); showing a templated verdict from the simulation.</div>}
          </div>
          <div className="grid w-[280px] grid-cols-2 gap-3">
            <Stat label="Beats today" value={vs ? `${Math.round(vs.winProb * 100)}%` : '—'} sub="of futures" />
            <Stat label="Revenue index" value={vs ? `${Math.round(vs.revenueIndex.p50)}` : '—'} sub={vs ? `P10 ${Math.round(vs.revenueIndex.p10)} · P90 ${Math.round(vs.revenueIndex.p90)}` : ''} />
            <div className="col-span-2 rounded-md bg-white/[0.03] p-3">
              <div className="flex justify-between text-[11px] text-muted"><span>Confidence</span><span className="font-semibold capitalize text-ink">{v.confidence}</span></div>
              <div className="mt-2 flex gap-1">{[0.33, 0.66, 1].map((t) => <div key={t} className={cx('h-1.5 flex-1 rounded-full', conf >= t ? 'bg-emerald-500' : 'bg-white/10')} />)}</div>
            </div>
          </div>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <ListCard icon={<Target size={14} />} title="Why" tone="text-emerald-400" items={v.why} onEvidence={p.onEvidence} />
        <ListCard icon={<AlertTriangle size={14} />} title="Risks" tone="text-amber-400" items={v.risks} onEvidence={p.onEvidence} />
        <ListCard icon={<RefreshCcw size={14} />} title="What would change this call" tone="text-sky-400" items={v.whatWouldChangeThis} onEvidence={p.onEvidence} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[2fr_1fr]">
        <div className="glass rounded-md p-5">
          <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-muted"><ListChecks size={14} /> Real-world test plan</div>
          <table className="mt-3 w-full text-left text-[13px]">
            <thead><tr className="text-[11px] uppercase tracking-wider text-faint"><th className="pb-2 font-medium">#</th><th className="pb-2 font-medium">Step</th><th className="pb-2 font-medium">Metric</th><th className="pb-2 font-medium">Duration</th></tr></thead>
            <tbody>
              {v.testPlan.map((t, i) => (
                <tr key={i} className="border-t hairline align-top">
                  <td className="py-2.5 pr-3 font-mono text-[12px] text-muted">{i + 1}</td>
                  <td className="py-2.5 pr-4">{t.step}</td>
                  <td className="py-2.5 pr-4 text-muted">{t.metric}</td>
                  <td className="py-2.5 whitespace-nowrap"><Chip>{t.duration}</Chip></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="glass rounded-md p-5">
          <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-rose-400"><OctagonX size={14} /> Kill criteria</div>
          <ul className="mt-3 space-y-2">
            {v.killCriteria.map((k, i) => <li key={i} className="flex gap-2 rounded-md bg-rose-500/10 px-3 py-2 text-[13px] text-rose-200/90 ring-1 ring-inset ring-rose-400/25"><span className="text-rose-500">✕</span>{k}</li>)}
          </ul>
        </div>
      </div>
      <div className="flex justify-end"><Button variant="ghost" size="sm" onClick={run}><RefreshCcw size={13} /> Rewrite from latest simulation</Button></div>
    </div>
  )
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-md bg-white/[0.03] p-3">
      <div className="text-[11px] text-muted">{label}</div>
      <div className="font-mono text-[26px] leading-none tabular-nums">{value}</div>
      <div className="mt-1 text-[10.5px] text-muted">{sub}</div>
    </div>
  )
}
function ListCard({ icon, title, items, tone, onEvidence }: { icon: React.ReactNode; title: string; items: string[]; tone: string; onEvidence: (id: string) => void }) {
  return (
    <div className="glass rounded-md p-5">
      <div className={cx('flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider', tone)}>{icon} {title}</div>
      <ul className="mt-3 space-y-2.5">
        {items.map((x, i) => <li key={i} className="text-[13px] leading-relaxed text-ink/85"><Cite text={x} onEvidence={onEvidence} /></li>)}
      </ul>
    </div>
  )
}
