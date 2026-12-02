'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, Check, Network, Brain, BookOpen, Sparkles, Gavel, RotateCcw, Radar } from 'lucide-react'
import { useStudio } from '@/lib/store'
import { AgoraMark, Button, Chip, Empty, LinkButton, ProductRail, Spinner, cx } from '@/components/ui'
import { useRun, type RunState } from './useRun'
import { AgentDrawer } from './AgentDrawer'
import { ManagerChat } from './ManagerChat'
import { EvidenceHeat, Feed, Panel, ReactionHeat, SourceMap, Swimlanes, Telemetry, elapsedOf, useNow, type EvFilter } from './Command'
import type { TStep } from './useRun'
import { DecisionTab, MethodTab, MindsetsTab, SimulateTab, buildSimInput } from './Insights'

type Tab = 'swarm' | 'mindsets' | 'method' | 'simulate' | 'decision'

const STEPS: { key: string; label: string; tab: Tab }[] = [
  { key: 'plan', label: 'Plan', tab: 'swarm' },
  { key: 'research', label: 'Research', tab: 'swarm' },
  { key: 'critique', label: 'Critique', tab: 'swarm' },
  { key: 'mindsets', label: 'Mindsets', tab: 'mindsets' },
  { key: 'recipe', label: 'Method', tab: 'method' },
  { key: 'panel', label: 'Crowd panel', tab: 'mindsets' },
  { key: 'simulate', label: 'Simulate', tab: 'simulate' },
  { key: 'decide', label: 'Decide', tab: 'decision' }
]

function stepState(s: RunState, key: string): 'done' | 'active' | 'todo' {
  if (key === 'simulate') return s.sim ? 'done' : s.finished ? 'active' : 'todo'
  if (key === 'decide') return s.verdict ? 'done' : s.sim ? 'active' : 'todo'
  if (s.finished) return 'done'
  const order = STEPS.map((x) => x.key)
  const cur = order.indexOf(s.stage)
  const me = order.indexOf(key)
  if (cur < 0) return 'todo'
  return me < cur ? 'done' : me === cur ? 'active' : 'todo'
}
function stepCount(s: RunState, key: string, variants: number) {
  switch (key) {
    case 'research': return s.order.length ? `${s.evidence.length} clips` : ''
    case 'mindsets': return s.mindsets.length ? `${s.mindsets.length}` : ''
    case 'panel': return s.panel.length ? `${s.panel.length}/${(s.mindsets.length || 5) * variants}` : ''
    case 'recipe': return s.recipe ? `${s.recipe.citations.length} papers` : ''
    default: return ''
  }
}

export function RunView() {
  const { id, runId } = useParams<{ id: string; runId: string }>()
  const sp = useSearchParams()
  const mock = sp.get('mock') === '1'
  const qtab = sp.get('tab') as Tab | null
  const studio = useStudio(id)
  const record = studio?.runs.find((r) => r.id === runId)
  const { state, send, restart, setSim, setVerdict } = useRun(studio, record, mock)
  const [tab, setTab] = useState<Tab>(qtab ?? 'swarm')
  useEffect(() => { if (qtab) setTab(qtab) }, [qtab])
  const [sel, setSel] = useState<string>()
  const [flash, setFlash] = useState<string>()
  const [filter, setFilter] = useState<EvFilter>(null)
  const [feedMode, setFeedMode] = useState<'clips' | 'log'>('clips')
  const [focusStep, setFocusStep] = useState<TStep>()
  const [heatMode, setHeatMode] = useState<'evidence' | 'reactions'>('evidence')
  const running = !state.finished && !state.interrupted
  const now = useNow(running && state.t0 !== undefined)
  const elapsed = elapsedOf(state, now)
  const hasPanel = state.panel.length > 0
  useEffect(() => { if (hasPanel) setHeatMode('reactions') }, [hasPanel])
  // stage banner: each stage announces itself as it begins
  const [banner, setBanner] = useState<string>()
  useEffect(() => {
    if (state.stage === 'idle') return
    setBanner(state.stage)
    const t = setTimeout(() => setBanner(undefined), 2600)
    return () => clearTimeout(t)
  }, [state.stage])

  const simInput = useMemo(
    () => (studio && record && state.recipe && state.mindsets.length && state.finished ? buildSimInput(studio.product, studio.market, record.decision, state.mindsets, state.panel, state.recipe) : null),
    [studio, record, state.recipe, state.mindsets, state.panel, state.finished]
  )
  const avail: Record<Tab, boolean> = {
    swarm: true,
    mindsets: state.mindsets.length > 0,
    method: !!state.recipe || state.stages.includes('recipe'),
    simulate: !!simInput || !!state.sim,
    decision: !!state.sim || !!state.verdict
  }
  const TABS: { id: Tab; label: string; Icon: typeof Network; badge?: string | number }[] = [
    { id: 'swarm', label: 'Command center', Icon: Radar, badge: state.order.length || undefined },
    { id: 'mindsets', label: 'Mindsets', Icon: Brain, badge: state.mindsets.length || undefined },
    { id: 'method', label: 'Method', Icon: BookOpen, badge: state.recipe ? state.recipe.citations.length : undefined },
    { id: 'simulate', label: 'Simulate', Icon: Sparkles, badge: simInput && !state.sim ? '●' : state.sim ? '2k' : undefined },
    { id: 'decision', label: 'Decision', Icon: Gavel, badge: state.verdict ? '✓' : undefined }
  ]
  const onKey = useCallback((e: KeyboardEvent) => {
    const t = e.target as HTMLElement
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
    const i = Number(e.key) - 1
    if (i >= 0 && i < 5) setTab((['swarm', 'mindsets', 'method', 'simulate', 'decision'] as Tab[])[i])
    if (e.key === 'Escape') { setSel(undefined); setFilter(null) }
    if (e.key === 'l') setFeedMode((m) => (m === 'log' ? 'clips' : 'log'))
  }, [])
  useEffect(() => {
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onKey])
  const onSelect = useCallback((a: string) => setSel((x) => (x === a ? undefined : a)), [])
  const onStep = useCallback((st: TStep) => setFocusStep({ ...st }), [])

  if (studio === undefined) return <div className="flex flex-1 items-center justify-center"><Spinner /></div>
  if (!studio || !record)
    return (
      <Empty title="Run not found" body="This run isn’t in this browser’s storage. Runs are saved locally per studio.">
        <LinkButton href={studio ? `/studio/${studio.id}` : '/'} variant="secondary">Back</LinkButton>
      </Empty>
    )

  const focusEvidence = (eid: string) => {
    setTab('swarm')
    setSel(undefined)
    setFilter(null)
    setFeedMode('clips')
    setFlash(eid)
    setTimeout(() => document.getElementById(`ev-${eid}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120)
    setTimeout(() => setFlash(undefined), 2400)
  }
  const agent = sel ? state.agents[sel] : undefined
  const span = Math.max(45000, (state.lastAt ?? 0) * 1.08 + 3000)

  return (
    <div className="flex h-screen min-w-0 flex-col overflow-hidden">
      {/* header */}
      <header className="flex h-12 shrink-0 items-center gap-3 border-b hairline px-3">
        <LinkButton href={`/studio/${studio.id}${mock ? '?mock=1' : ''}`} variant="ghost" size="sm" className="!px-2" aria-label="Back to studio"><ArrowLeft size={16} /></LinkButton>
        <AgoraMark size={20} />
        
        <div className="min-w-0 max-w-[420px]">
          <div className="truncate text-[13px] font-semibold leading-tight">{studio.product.name}</div>
          <div className="truncate font-mono text-[10.5px] leading-tight text-zinc-500">Q: {record.decision.question}</div>
        </div>
        <ProductRail product={studio.product} />
        <span className="flex-1" />
        <div className="hidden items-center gap-1 xl:flex">
          {record.decision.variants.map((v) => (
            <span key={v.id} className={cx('whitespace-nowrap rounded-md bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10.5px]', v.isStatusQuo ? 'text-zinc-500' : 'text-zinc-300', state.verdict?.recommendedVariantId === v.id && '!bg-accent/20 !text-zinc-100')}>{v.label}</span>
          ))}
        </div>
        {state.mock && <span className="kbd !h-5 !px-1.5">mock</span>}
        <span className={cx('inline-flex w-[84px] items-center gap-1.5 text-[12px]', running ? 'text-zinc-200' : 'text-zinc-500')}>
          <span className={cx('h-1.5 w-1.5 rounded-full', running ? 'animate-pulse bg-accent' : 'bg-zinc-500')} />{running ? 'Live' : state.interrupted ? 'Interrupted' : 'Complete'}
        </span>
        {state.interrupted && <Button size="sm" variant="secondary" onClick={restart}><RotateCcw size={13} /> Restart</Button>}
      </header>

      <Telemetry s={state} elapsed={elapsed} />

      {/* tabs + stage pipeline */}
      <nav className="flex h-10 shrink-0 items-center gap-1 px-2" role="tablist">
        <AnimatePresence initial={false}>
          {TABS.filter((t) => avail[t.id] || t.id === 'swarm').map((t, i) => (
            <motion.button key={t.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }} role="tab" aria-selected={tab === t.id} type="button" onClick={() => setTab(t.id)}
              className={cx('relative inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-[12.5px] font-medium transition', tab === t.id ? 'text-white' : 'text-zinc-500 hover:text-zinc-200')}>
              {tab === t.id && <motion.span layoutId="tabpill" className="absolute inset-0 rounded-md bg-white/[0.07]" transition={{ duration: 0.15, ease: 'easeOut' }} />}
              <span className="kbd relative !h-4 !min-w-4 !text-[9.5px]">{['1', '2', '3', '4', '5'][TABS.findIndex((x) => x.id === t.id)] ?? i}</span>
              
              <span className="relative">{t.label}</span>
              {t.badge !== undefined && <span className={cx('relative min-w-[18px] text-center font-mono text-[10.5px] tabular-nums', t.badge === '●' ? 'text-accent' : 'text-zinc-500')}>{t.badge}</span>}
            </motion.button>
          ))}
        </AnimatePresence>
        <span className="flex-1" />
        <div className="flex shrink-0 items-center gap-0.5">
          {STEPS.map((st, i) => {
            const ss = stepState(state, st.key)
            const c = stepCount(state, st.key, record.decision.variants.length)
            return (
              <div key={st.key} className="flex items-center gap-0.5">
                <button type="button" onClick={() => avail[st.tab] && setTab(st.tab)} title={c || st.label}
                  className={cx('flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px]', ss === 'todo' ? 'text-zinc-600' : ss === 'active' ? 'text-zinc-100' : 'text-zinc-500')}>
                  <span className={cx('relative flex h-3.5 w-3.5 items-center justify-center rounded-full border text-[8px]', ss === 'done' ? 'border-zinc-500 bg-zinc-500/30' : ss === 'active' ? 'border-accent' : 'border-zinc-700')}>
                    {ss === 'active' && <span className="absolute inset-[3px] rounded-full bg-accent" />}
                    {ss === 'done' ? <Check size={8} strokeWidth={3} /> : null}
                  </span>
                  <span className={cx('whitespace-nowrap', ss !== 'active' && 'hidden 2xl:inline')}>{st.label}</span>
                </button>
                {i < STEPS.length - 1 && <span className={cx('h-px w-3', ss === 'done' ? 'bg-zinc-600' : 'bg-white/10')} />}
              </div>
            )
          })}
        </div>
        {state.finished && !state.sim && tab !== 'simulate' && <Button size="sm" variant="accent" className="!h-7 ml-2" onClick={() => setTab('simulate')}><Sparkles size={13} /> Simulate 2,000 futures</Button>}
        {state.sim && !state.verdict && tab !== 'decision' && <Button size="sm" variant="accent" className="!h-7 ml-2" onClick={() => setTab('decision')}><Gavel size={13} /> Get the decision</Button>}
      </nav>

      <div className="relative min-h-0 flex-1">
        {/* command center */}
        <div className={cx('absolute inset-0 grid gap-2 px-2 pb-2', tab === 'swarm' ? 'grid' : 'hidden')} style={{ gridTemplateColumns: '256px minmax(0,1fr) 340px', gridTemplateRows: 'minmax(0,1fr) 290px' }}>
          <Panel title="Manager channel" hotkey="M" className="row-span-2">
            <ManagerChat state={state} onSend={(t) => send(t)} />
          </Panel>
          <Panel title={<>Swarm timeline <span className="ml-2 normal-case tracking-normal text-zinc-600">◇ search ○ read <span className="text-emerald-400">●</span> clip <span className="text-rose-400">✕</span> reject ■ report <span className="text-amber-400">▲</span> steer</span></>}
            right={<span className="font-mono text-[10px] normal-case tracking-normal text-zinc-600">click lane → steer · marker → inspect</span>}>
            <Swimlanes s={state} elapsed={elapsed} selected={sel} onSelect={onSelect} onStep={onStep} />
          </Panel>
          <Panel title="Live intel" className="row-span-2" right={<span className="font-mono text-[10px] text-zinc-600">L toggles</span>}>
            <Feed s={state} filter={filter} onFilter={setFilter} flash={flash} mode={feedMode} setMode={setFeedMode} focusStep={focusStep} />
          </Panel>
          <div className="grid min-h-0 grid-cols-2 gap-2">
            <Panel title="Source geography" right={<span className="font-mono text-[10px] text-zinc-500">{state.evidence.length + state.rejected.length} sources</span>}>
              <SourceMap evidence={state.evidence} rejected={state.rejected} geography={String(studio.market.geography.value ?? '')} onPick={focusEvidence} />
            </Panel>
            <Panel title={heatMode === 'evidence' ? 'Heatmap · lane × stance / time' : 'Reaction · mindset × option'}
              right={
                <div className="flex gap-0.5">
                  {(['evidence', 'reactions'] as const).map((m) => (
                    <button key={m} type="button" onClick={() => setHeatMode(m)} className={cx('rounded-sm px-1.5 py-0.5 font-mono text-[9.5px] uppercase', heatMode === m ? 'bg-white/10 text-white' : 'text-zinc-500 hover:text-zinc-200')}>{m}</button>
                  ))}
                </div>
              }>
              {heatMode === 'evidence'
                ? <EvidenceHeat evidence={state.evidence} evAt={state.evAt} span={span} filter={filter} onFilter={(f) => { setFilter(f); setFeedMode('clips') }} />
                : <ReactionHeat mindsets={state.mindsets} panel={state.panel} decision={record.decision} />}
            </Panel>
          </div>
        </div>

        <AnimatePresence>
          {banner && tab === 'swarm' && (
            <motion.div key={banner} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16, ease: 'easeOut' }}
              className="glass-strong pointer-events-none absolute bottom-[304px] left-1/2 z-40 -translate-x-1/2 rounded-lg px-3 py-1.5 text-[12px] text-zinc-200">
              {banner === 'done' ? '■ Research complete · simulate unlocked' : banner === 'error' ? '✕ Run error' : `▸ Stage ${String(STEPS.findIndex((x) => x.key === banner) + 1).padStart(2, '0')} · ${STEPS.find((x) => x.key === banner)?.label ?? banner} engaged`}
            </motion.div>
          )}
        </AnimatePresence>
        {tab === 'swarm' && (
          <AnimatePresence>
            {agent && <AgentDrawer key={agent.id} a={agent} onClose={() => setSel(undefined)} onSteer={(t) => send(t, agent.id)} />}
          </AnimatePresence>
        )}
        {tab !== 'swarm' && (
          <motion.div key={tab} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="scroll-thin absolute inset-0 overflow-y-auto px-6 pb-10 pt-4">
            <div className="mx-auto max-w-[1280px]">
              {tab === 'mindsets' && <MindsetsTab mindsets={state.mindsets} panel={state.panel} decision={record.decision} onEvidence={focusEvidence} running={running} />}
              {tab === 'method' && <MethodTab state={{ recipe: state.recipe, running }} />}
              {tab === 'decision' && (
                <DecisionTab
                  product={studio.product} market={studio.market} decision={record.decision} evidence={state.evidence} mindsets={state.mindsets}
                  sim={state.sim} verdict={state.verdict} mock={state.mock} onVerdict={setVerdict} onEvidence={focusEvidence} goSimulate={() => setTab('simulate')}
                />
              )}
            </div>
          </motion.div>
        )}
        {/* keep the playground mounted once opened so the sim result persists */}
        {(tab === 'simulate' || state.sim) && (
          <div className={cx('scroll-thin absolute inset-0 overflow-y-auto px-6 pb-10 pt-4', tab === 'simulate' ? 'block' : 'hidden')}>
            <div className="mx-auto max-w-[1280px]">
              <SimulateTab input={simInput} onResult={setSim} waiting={running ? `Waiting on the crowd panel (${state.panel.length} cells so far).` : 'This run has no panel results.'} />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
