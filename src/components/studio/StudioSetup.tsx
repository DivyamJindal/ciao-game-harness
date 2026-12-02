'use client'
import { useEffect, useState } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { motion } from 'motion/react'
import { ArrowLeft, Check, Wand2, Play, Plus, X, AlertTriangle, CircleDashed, Lock, Clock, ArrowRight } from 'lucide-react'
import { MARKET_FIELDS, type DecisionQ, type Field, type Market, type Product, type Studio, type Variant } from '@/lib/types'
import { sampleDecisions, getAccepted, saveStudio, setAccepted, templateDecision, uid, useStudio, saveRun, parsePrice } from '@/lib/store'
import { suggest } from '@/lib/client'
import { mockSuggest } from '@/lib/mock'
import { Catalogue } from './Catalogue'
import { Button, Chip, Empty, LinkButton, SourceChip, Spinner, Wordmark, cx } from '@/components/ui'

const inputCls = 'w-full rounded-md bg-zinc-950/70 px-3 py-2 text-[13.5px] text-ink outline-none ring-1 ring-inset ring-white/[0.08] transition placeholder:text-faint focus:bg-zinc-900 focus:ring-1 focus:ring-cyan-400/60'
const DTYPES: DecisionQ['type'][] = ['price', 'launch', 'pack', 'promo', 'channel', 'creative', 'feature', 'other']

export function StudioSetup() {
  const { id } = useParams<{ id: string }>()
  const mock = useSearchParams().get('mock') === '1'
  const stored = useStudio(id)
  const [s, setS] = useState<Studio>()
  const [accepted, setAcc] = useState<string[]>([])
  const [decision, setDecision] = useState<DecisionQ>()
  const [filling, setFilling] = useState(false)
  const [flashKeys, setFlashKeys] = useState<Record<string, number>>({})
  const [note, setNote] = useState<string>()
  const router = useRouter()

  // hydrate once from storage
  useEffect(() => {
    if (stored && !s) {
      setS(stored)
      setAcc(getAccepted(stored.id))
      setDecision(stored.runs[0]?.decision ?? sampleDecisions(stored.id)[0] ?? templateDecision(stored.product))
    }
  }, [stored, s])
  // persist edits
  useEffect(() => {
    if (s) saveStudio(s)
  }, [s])

  if (stored === undefined || (stored && !s)) return <div className="flex flex-1 items-center justify-center"><Spinner /></div>
  if (stored === null || !s || !decision)
    return (
      <Empty title="Studio not found" body="Studios live in this browser’s storage.">
        <LinkButton href="/" variant="secondary">Back to studios</LinkButton>
      </Empty>
    )

  const setProduct = (k: keyof Product, v: string) => setS({ ...s, product: { ...s.product, [k]: v } })
  const setField = (k: keyof Market, v: string) => {
    const val = k === 'horizonWeeks' ? Number(v.replace(/\D/g, '')) || 0 : v
    setS({ ...s, market: { ...s.market, [k]: { value: val, source: 'user' } as Field<never> } })
  }
  const isDefined = (k: keyof Market) => {
    const f = s.market[k]
    return String(f.value ?? '').trim() !== '' && f.value !== 0 && (f.source !== 'assumed' || accepted.includes(k))
  }
  const defined = MARKET_FIELDS.filter((f) => isDefined(f.key)).length
  const ready = defined === MARKET_FIELDS.length && !!s.product.name.trim() && decision.question.trim() && decision.variants.length >= 2
  const accept = (k: string) => {
    const n = [...new Set([...accepted, k])]
    setAcc(n)
    setAccepted(s.id, n)
  }

  const fillGaps = async () => {
    setFilling(true)
    setNote(undefined)
    const partial = Object.fromEntries(Object.entries(s.market).filter(([, f]) => String(f.value ?? '').trim() && f.value !== 0)) as Partial<Market>
    let m: Market
    try {
      m = mock ? await mockSuggest(s.product, partial) : await suggest({ product: s.product, market: partial })
    } catch (e) {
      setNote(`Research backend unavailable (${(e as Error).message}); filled from the demo research instead.`)
      m = await mockSuggest(s.product, partial)
    }
    // reveal one field at a time
    let cur = s
    for (const f of MARKET_FIELDS) {
      const was = cur.market[f.key]
      const next = m[f.key]
      if (!next || (String(was.value ?? '').trim() && was.value !== 0)) continue
      cur = { ...cur, market: { ...cur.market, [f.key]: next } }
      setS(cur)
      setFlashKeys((x) => ({ ...x, [f.key]: (x[f.key] ?? 0) + 1 }))
      await new Promise((r) => setTimeout(r, 280))
    }
    setFilling(false)
  }

  const start = () => {
    const rid = uid('r_')
    saveStudio(s)
    saveRun(s.id, { id: rid, at: Date.now(), decision, evidence: [], rejected: [], mindsets: [], panel: [] })
    router.push(`/studio/${s.id}/run/${rid}${mock ? '?mock=1' : ''}`)
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-8 pb-24 pt-6">
      <nav className="hidden">
        <LinkButton href="/" variant="ghost" size="sm" className="!px-2" aria-label="Back to studios"><ArrowLeft size={16} /></LinkButton>
        <Wordmark />
        <span className="text-faint">/</span>
        <span className="truncate text-[14px] font-medium">{s.product.name || 'New studio'}</span>
        <span className="flex-1" />
        {mock && <Chip tone="violet">Demo mode</Chip>}
      </nav>

      <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-10">
          {/* product */}
          <Section n={1} title="Product card" sub="What you sell, how it’s priced, and where it’s bought.">
            <div className="grid grid-cols-2 gap-3">
              <L label="Name"><input className={inputCls} value={s.product.name} onChange={(e) => setProduct('name', e.target.value)} placeholder="e.g. Northside Cold Brew" /></L>
              <L label="Category"><input className={inputCls} value={s.product.category} onChange={(e) => setProduct('category', e.target.value)} placeholder="e.g. Specialty coffee" /></L>
              <L label="One-line description" wide><input className={inputCls} value={s.product.description} onChange={(e) => setProduct('description', e.target.value)} placeholder="What it is and who buys it" /></L>
              <L label="Prices & pack sizes"><input className={inputCls} value={s.product.prices} onChange={(e) => setProduct('prices', e.target.value)} placeholder="₹240 regular, ₹320 large" /></L>
              <L label="Channels"><input className={inputCls} value={s.product.channels} onChange={(e) => setProduct('channels', e.target.value)} placeholder="Own cafés 45%, Swiggy 40%…" /></L>
              <L label="Key claims & features" wide><input className={inputCls} value={s.product.claims} onChange={(e) => setProduct('claims', e.target.value)} placeholder="What you promise" /></L>
              <L label="Stage">
                <div className="flex gap-1 rounded-md bg-white/[0.04] p-1">
                  {(['idea', 'launched', 'scaling'] as const).map((st) => (
                    <button key={st} type="button" onClick={() => setS({ ...s, product: { ...s.product, stage: st } })} className={cx('flex-1 rounded-lg py-1.5 text-[12.5px] font-medium capitalize transition', s.product.stage === st ? 'bg-zinc-900 text-ink shadow-sm' : 'text-muted hover:text-ink')}>{st}</button>
                  ))}
                </div>
              </L>
              <L label="Known numbers (optional — calibrates the sim)"><input className={inputCls} value={s.product.knownNumbers ?? ''} onChange={(e) => setProduct('knownNumbers', e.target.value)} placeholder="~9k cups/week, 38% repeat" /></L>
            </div>
            <Catalogue product={s.product} onChange={(product) => setS({ ...s, product })} />
          </Section>

          {/* market */}
          <Section
            n={2}
            title="Market definition"
            sub="You define every detail. Nothing is assumed silently: each field shows where it came from."
            right={<Button variant="accent" size="sm" onClick={fillGaps} disabled={filling || defined === MARKET_FIELDS.length}>{filling ? <Spinner size={13} /> : <Wand2 size={13} />} {filling ? 'Researching gaps…' : 'Fill gaps with research'}</Button>}
          >
            {note && <div className="mb-3 rounded-md bg-amber-500/10 px-3 py-2 text-[12px] text-amber-200 ring-1 ring-inset ring-amber-400/25">{note}</div>}
            <div className="divide-y divide-black/[0.06]">
              {MARKET_FIELDS.map((f) => {
                const fld = s.market[f.key]
                const empty = !String(fld.value ?? '').trim() || fld.value === 0
                const needsAccept = !empty && fld.source === 'assumed' && !accepted.includes(f.key)
                return (
                  <div key={f.key + (flashKeys[f.key] ?? 0)} className={cx('grid grid-cols-[180px_1fr] items-start gap-4 py-3', !!flashKeys[f.key] && 'fill-flash rounded-md')}>
                    <div className="pt-1.5">
                      <div className="flex items-center gap-1.5 text-[13px] font-medium">
                        {empty ? <CircleDashed size={13} className="text-rose-400" /> : needsAccept ? <AlertTriangle size={13} className="text-amber-500" /> : <Check size={13} className="text-emerald-500" />}
                        {f.label}
                      </div>
                      <div className="mt-0.5 pl-[19px] text-[11.5px] leading-snug text-faint">{f.hint}</div>
                    </div>
                    <div>
                      <input
                        className={cx(inputCls, empty && 'ring-rose-500/30')}
                        value={f.key === 'horizonWeeks' ? (fld.value ? String(fld.value) : '') : String(fld.value ?? '')}
                        onChange={(e) => setField(f.key, e.target.value)}
                        placeholder={filling && empty ? 'Researching…' : f.hint}
                        inputMode={f.key === 'horizonWeeks' ? 'numeric' : undefined}
                      />
                      <div className="mt-1.5 flex items-center gap-2">
                        {!empty && <SourceChip source={fld.source} evidence={fld.evidence} />}
                        {empty && <span className="text-[11px] text-rose-500">Needed before running</span>}
                        {needsAccept && <button type="button" onClick={() => accept(f.key)} className="rounded-full px-2 py-0.5 text-[11px] font-medium text-amber-300 ring-1 ring-inset ring-amber-300 transition hover:bg-amber-500/10">Accept assumption</button>}
                        {!empty && fld.source === 'assumed' && accepted.includes(f.key) && <span className="text-[11px] text-muted">Accepted by you</span>}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </Section>

          {/* decision */}
          <DecisionBuilder decision={decision} setDecision={setDecision} product={s.product} presets={sampleDecisions(s.id)} />

          <div className="glass-strong flex items-center gap-4 rounded-lg p-5">
            <div className="flex-1">
              <div className="text-[15px] font-semibold">{ready ? 'Ready to run' : 'Almost there'}</div>
              <div className="text-[12.5px] text-muted">
                {ready ? `A swarm of ~7 research agents, then ${decision.variants.length} options × 2,000 simulated futures. Expected cost under $0.50.` : defined < MARKET_FIELDS.length ? `Define or accept ${MARKET_FIELDS.length - defined} more market field${MARKET_FIELDS.length - defined > 1 ? 's' : ''} to unlock the run.` : 'Add a product name, a question and at least 2 options.'}
              </div>
            </div>
            <Button size="lg" variant={ready ? 'primary' : 'secondary'} disabled={!ready} onClick={start}><Play size={15} /> Run research & simulate</Button>
          </div>
        </div>

        {/* sidebar checklist */}
        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <div className="glass rounded-lg p-5">
            <div className="flex items-baseline justify-between">
              <div className="text-[13px] font-semibold">Market defined</div>
              <div className="font-mono text-[22px] leading-none tabular-nums">{defined}<span className="text-[16px] text-muted">/{MARKET_FIELDS.length}</span></div>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
              <motion.div className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-sky-400 to-violet-400" animate={{ width: `${(defined / MARKET_FIELDS.length) * 100}%` }} />
            </div>
            <ul className="mt-4 space-y-1.5">
              {MARKET_FIELDS.map((f) => {
                const ok = isDefined(f.key)
                const fld = s.market[f.key]
                return (
                  <li key={f.key} className="flex items-center gap-2 text-[12.5px]">
                    <span className={cx('flex h-4 w-4 items-center justify-center rounded-full', ok ? 'bg-emerald-500 text-zinc-950' : 'bg-white/[0.06]')}>{ok && <Check size={10} strokeWidth={3} />}</span>
                    <span className={ok ? 'text-ink' : 'text-muted'}>{f.label}</span>
                    <span className="ml-auto text-[10.5px] text-faint">{ok ? (fld.source === 'user' ? 'You' : fld.source === 'researched' ? 'Researched' : 'Assumed') : ''}</span>
                  </li>
                )
              })}
            </ul>
            <div className="mt-4 flex items-center gap-1.5 rounded-md bg-white/[0.03] px-3 py-2 text-[11.5px] text-muted"><Lock size={11} /> The run stays locked until every field is defined or accepted.</div>
          </div>

          {s.runs.length > 0 && (
            <div className="glass rounded-lg p-5">
              <div className="text-[13px] font-semibold">Previous runs</div>
              <ul className="mt-3 space-y-2">
                {s.runs.slice(0, 5).map((r) => (
                  <li key={r.id}>
                    <LinkButton href={`/studio/${s.id}/run/${r.id}${mock ? '?mock=1' : ''}`} variant="ghost" size="sm" className="!h-auto w-full !justify-start !whitespace-normal !rounded-md !px-2 !py-2 text-left">
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-1 text-[12.5px] text-ink">{r.verdict?.headline ?? r.decision.question}</span>
                        <span className="mt-0.5 flex items-center gap-1 text-[11px] text-faint"><Clock size={10} /> {new Date(r.at).toLocaleString()}</span>
                      </span>
                      <ArrowRight size={13} />
                    </LinkButton>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}

function Section({ n, title, sub, right, children }: { n: number; title: string; sub: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: n * 0.05 }} id={`step-${n}`} className="glass scroll-mt-24 rounded-xl p-8">
      <div className="mb-8 flex items-start gap-4">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-100 font-mono text-[12px] text-zinc-950">{n}</span>
        <div className="flex-1">
          <h2 className="text-[22px] font-semibold tracking-[-0.02em]">{title}</h2>
          <p className="mt-1 text-[14px] text-muted">{sub}</p>
        </div>
        {right}
      </div>
      {children}
    </motion.section>
  )
}
function L({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <label className={cx('block', wide && 'col-span-2')}>
      <span className="mb-1.5 block text-[12px] font-medium text-muted">{label}</span>
      {children}
    </label>
  )
}

const TEMPLATES: Partial<Record<DecisionQ['type'], [string, string][]>> = {
  launch: [['Launch nationally', 'Full launch across all channels'], ['Pilot in one city', 'Soft launch, measure first']],
  pack: [['Smaller pack', 'Lower entry price, smaller size'], ['Bigger value pack', 'Bulk pack with lower unit price']],
  promo: [['10% off for 2 weeks', 'Simple discount'], ['Buy 2 get 1', 'Volume promo']],
  channel: [['Add quick-commerce', 'List on Blinkit / Zepto'], ['Own-site only', 'Pull from marketplaces']],
  creative: [['Message A: quality', 'Lead with origin and taste'], ['Message B: value', 'Lead with price per cup']],
  feature: [['Add the feature', 'Ship it to everyone'], ['Premium tier only', 'Gate behind a higher price']]
}

function DecisionBuilder({ decision, setDecision, product, presets = [] }: { decision: DecisionQ; setDecision: (d: DecisionQ) => void; product: Product; presets?: DecisionQ[] }) {
  const sq = decision.variants.find((v) => v.isStatusQuo)
  const others = decision.variants.filter((v) => !v.isStatusQuo)
  const setV = (id: string, patch: Partial<Variant>) => setDecision({ ...decision, variants: decision.variants.map((v) => (v.id === id ? { ...v, ...patch } : v)) })
  const suggestVariants = () => {
    if (decision.type === 'price') {
      const t = templateDecision(product)
      setDecision({ ...decision, variants: t.variants })
      return
    }
    const tpl = TEMPLATES[decision.type] ?? [['Option A', ''], ['Option B', '']]
    setDecision({ ...decision, variants: [sq ?? { id: 'sq', label: 'Keep as is', description: 'Status quo', isStatusQuo: true }, ...tpl.map(([label, description]) => ({ id: uid('v_'), label, description }))] })
  }
  const base = parsePrice(product.prices)
  return (
    <Section n={3} title="Decision" sub="A question with 2–6 options. The status quo is always included so every option is judged against today." right={<Button variant="secondary" size="sm" onClick={suggestVariants}><Wand2 size={13} /> Suggest options</Button>}>
      {presets.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          <span className="mr-1 self-center text-[12px] text-zinc-500">Sample decisions</span>
          {presets.map((d) => (
            <button key={d.id} type="button" onClick={() => setDecision(d)} className={cx('rounded-md px-2 py-1 text-[12px] transition', decision.id === d.id ? 'bg-accent/20 text-zinc-100' : 'bg-white/[0.04] text-zinc-400 hover:text-zinc-100')}>{d.question}</button>
          ))}
        </div>
      )}
      <label className="block">
        <span className="mb-1.5 block text-[12px] font-medium text-muted">Question</span>
        <input className={cx(inputCls, '!text-[15px] font-medium')} value={decision.question} onChange={(e) => setDecision({ ...decision, question: e.target.value })} />
      </label>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {DTYPES.map((t) => (
          <button key={t} type="button" onClick={() => setDecision({ ...decision, type: t })} className={cx('rounded-full px-3 py-1 text-[12px] font-medium capitalize transition', decision.type === t ? 'bg-zinc-100 text-zinc-950' : 'text-muted ring-1 ring-inset ring-white/10 hover:text-ink')}>{t}</button>
        ))}
      </div>
      <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
        {sq && (
          <div className="rounded-md bg-white/[0.03] p-4 ring-1 ring-inset ring-white/[0.05]">
            <div className="flex items-center gap-2"><Chip><Lock size={10} /> Status quo</Chip></div>
            <input className={cx(inputCls, 'mt-2 font-medium')} value={sq.label} onChange={(e) => setV(sq.id, { label: e.target.value })} />
            <p className="mt-1.5 text-[12px] text-muted">{sq.description}</p>
          </div>
        )}
        {others.map((v, i) => (
          <motion.div key={v.id} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="relative rounded-md bg-zinc-950/70 p-4 ring-1 ring-inset ring-white/[0.07]">
            <div className="flex items-center gap-2">
              <Chip tone="sky">Option {i + 1}</Chip>
              {decision.type === 'price' && (
                <span className="ml-auto flex items-center gap-1 text-[12px] text-muted">
                  <input
                    type="number"
                    className="w-16 rounded-lg bg-white/[0.04] px-2 py-0.5 text-right font-mono text-[12px] outline-none focus:ring-1 focus:ring-cyan-400/60"
                    value={v.priceChangePct ?? 0}
                    onChange={(e) => {
                      const pct = Number(e.target.value)
                      setV(v.id, { priceChangePct: pct, ...(base ? { label: `${pct > 0 ? '+' : pct < 0 ? '−' : ''}${Math.abs(pct)}% · ₹${Math.round(base * (1 + pct / 100))}` } : {}) })
                    }}
                    aria-label="Price change percent"
                  />
                  %
                </span>
              )}
              <button type="button" aria-label="Remove option" onClick={() => setDecision({ ...decision, variants: decision.variants.filter((x) => x.id !== v.id) })} className={cx('rounded-full p-1 text-faint transition hover:bg-rose-500/10 hover:text-rose-400', decision.type !== 'price' && 'ml-auto')}><X size={13} /></button>
            </div>
            <input className={cx(inputCls, 'mt-2 font-medium')} value={v.label} onChange={(e) => setV(v.id, { label: e.target.value })} />
            <input className={cx(inputCls, 'mt-2 !text-[12.5px]')} value={v.description} placeholder="Describe the option" onChange={(e) => setV(v.id, { description: e.target.value })} />
          </motion.div>
        ))}
        {decision.variants.length < 6 && (
          <button type="button" onClick={() => setDecision({ ...decision, variants: [...decision.variants, { id: uid('v_'), label: 'New option', description: '', priceChangePct: decision.type === 'price' ? 5 : undefined }] })} className="flex min-h-[120px] items-center justify-center gap-2 rounded-md border border-dashed border-white/15 text-[13px] text-muted transition hover:border-white/30 hover:text-ink">
            <Plus size={14} /> Add option
          </button>
        )}
      </div>
    </Section>
  )
}
