// The Agora harness: a manager agent fans out steerable worker agents, verifies every clipping,
// runs a coverage critic, builds identity-blind mindsets, researches the simulation method, and runs a crowd panel.
import 'server-only'
import type {
  AgentInfo, AgentStep, Evidence, Lane, Mindset, PanelCell, Recipe, RunEvent, RunRequest, Variant
} from '../types'
import { ask, askJson, extractJson, type Cost } from './llm'
import { canFetch, domainOf, fetchText, verifyQuote } from './pages'
import { GUARDRAILS, checkRequest } from './guardrails'

// Tuned to finish inside a 300s serverless limit: research phase capped at ~150s, then mindsets/panel.
const LIMITS = { maxAgents: 7, concurrency: 7, queriesPerAgent: 2, budgetUsd: 3, panelSamples: 6, researchMs: 150_000, followupsAfterMs: 120_000 }

// ---------- run registry (in-memory; app runs as one long-lived Node server) ----------
type Run = {
  id: string
  emit: (e: RunEvent) => void
  ac: AbortController
  cost: Cost
  inbox: Map<string, string[]> // agentId -> steering messages
  manager: string[] // user -> manager messages
  agents: Map<string, AgentInfo>
  evidence: Evidence[]
  rejected: Evidence[]
  seenUrls: Set<string>
  nextE: number
  nextA: number
  req: RunRequest
  t0: number
}
const g = globalThis as unknown as { __agoraRuns?: Map<string, Run> }
const RUNS = (g.__agoraRuns ??= new Map())

export function steer(runId: string, text: string, agentId?: string): boolean {
  const run = RUNS.get(runId)
  if (!run) return false
  if (agentId) {
    if (!run.agents.has(agentId)) return false
    run.inbox.set(agentId, [...(run.inbox.get(agentId) ?? []), text])
  } else run.manager.push(text)
  return true
}

// ---------- helpers ----------
const LANE_HINT: Record<Lane, string> = {
  voice: 'real customer reviews, complaints, praise and switching stories (review sites, forums, app stores)',
  pricing: 'competitor prices, promotions, positioning and recent price changes',
  market: 'market size, growth, penetration and category trends (reports, statistics, reputable news)',
  analogs: 'similar past decisions by other brands and what happened after them, with numbers',
  science: 'academic or well-established research on the consumer-behaviour mechanism behind this decision (price elasticity, reference prices and loss aversion, habit, diffusion, framing)'
}

function marketText(r: RunRequest): string {
  const m = r.market
  const line = (k: string, f: { value: unknown; source: string }): string => `- ${k}: ${String(f.value)} [${f.source}]`
  return [
    `PRODUCT: ${r.product.name} (${r.product.category}). ${r.product.description}. Prices: ${r.product.prices}. Channels: ${r.product.channels}. Claims: ${r.product.claims}. Stage: ${r.product.stage}.${r.product.knownNumbers ? ` Known numbers: ${r.product.knownNumbers}.` : ''}${r.product.skus?.length ? ` Models/SKUs: ${r.product.skus.map((k) => `${k.name} ${k.currency ?? '₹'}${k.price}${k.notes ? ` (${k.notes})` : ''}`).join('; ')}.` : ''}`,
    'MARKET:',
    line('Geography', m.geography), line('Target buyer', m.targetBuyer), line('Market size', m.marketSize),
    line('Price anchors', m.priceAnchors), line('Competitors', m.competitors), line('Purchase frequency', m.frequency),
    line('Channel mix', m.channelMix), line('Horizon weeks', m.horizonWeeks), line('Constraints', m.constraints),
    `DECISION: ${r.decision.question}`,
    ...r.decision.variants.map((v) => `- ${v.id}${v.isStatusQuo ? ' (status quo)' : ''}: ${v.label}. ${v.description}${v.priceChangePct ? ` (price ${v.priceChangePct > 0 ? '+' : ''}${v.priceChangePct}%)` : ''}`)
  ].join('\n')
}

async function pool<T>(items: T[], n: number, fn: (t: T) => Promise<void>): Promise<void> {
  const q = [...items]
  await Promise.all(Array.from({ length: Math.min(n, q.length) }, async () => {
    while (q.length) await fn(q.shift() as T)
  }))
}

class Stop extends Error {}

// ---------- worker agent ----------
type Finding = { url: string; title?: string; quote: string; claim: string; stance?: string; date?: string }

async function worker(run: Run, agent: AgentInfo, queries: string[]): Promise<void> {
  const step = (s: Omit<AgentStep, 'agentId'>): void => run.emit({ t: 'step', step: { agentId: agent.id, ...s } })
  const status = (st: AgentInfo['status'], note?: string): void => {
    agent.status = st
    run.emit({ t: 'agent_status', agentId: agent.id, status: st, note })
  }
  const lane = agent.lane as Lane
  const queue = [...queries]
  let goal = agent.goal
  let accepted = 0
  status('working')
  step({ kind: 'think', text: `Goal: ${goal}` })
  try {
    for (let i = 0; i < LIMITS.queriesPerAgent + 1 && queue.length; i++) {
      if (Date.now() - run.t0 > LIMITS.researchMs) {
        step({ kind: 'think', text: 'Time budget reached: wrapping up with what I have.' })
        break
      }
      // Read steering messages between steps.
      for (const msg of run.inbox.get(agent.id)?.splice(0) ?? []) {
        if (/^\s*(stop|halt|cancel)\b/i.test(msg)) throw new Stop()
        const r = await askJson<{ goal: string; queries: string[] }>({
          instructions: 'You are a research agent being steered by your user. Update your goal and give 1-2 new narrow web search queries that follow the instruction.',
          input: `Current goal: ${goal}\nInstruction: ${msg}\nContext:\n${marketText(run.req)}\nJSON: {"goal": string, "queries": string[]}`,
          signal: run.ac.signal,
          cost: run.cost
        })
        goal = r.goal || goal
        queue.unshift(...(r.queries || []).slice(0, 2))
        step({ kind: 'think', text: `New direction: ${goal}` })
      }
      if (run.ac.signal.aborted) throw new Stop()
      if (run.cost.usd > LIMITS.budgetUsd) throw new Error('budget cap reached')
      const q = queue.shift()!
      step({ kind: 'search', text: q })
      const cutoff = run.req.cutoffDate ? ` Only use sources published before ${run.req.cutoffDate}.` : ''
      const r = await ask({
        search: true,
        effort: 'low',
        signal: run.ac.signal,
        cost: run.cost,
        instructions: `You are a meticulous market-research agent. Search the web and extract evidence about ${LANE_HINT[lane]}.${cutoff}
Copy quotes VERBATIM from the source page (one or two full sentences, no paraphrase). Never invent sources or numbers. Prefer specific, recent, credible sources.
${GUARDRAILS}
Output ONLY JSON: {"summary": "one line", "findings": [{"url": string, "title": string, "quote": "exact sentence copied from the page", "claim": "what this tells us, one line", "stance": "supports"|"against"|"neutral" (relative to the main proposed change), "date": "YYYY-MM or ''"}]} with 2-4 findings.`,
        input: `Query: ${q}\nGoal: ${goal}\n\n${marketText(run.req)}`
      })
      const parsed = extractJson<{ summary?: string; findings?: Finding[] }>(r.text)
      if (parsed?.summary) step({ kind: 'think', text: parsed.summary })
      const findings = (parsed?.findings ?? []).filter((f) => f.url && f.quote && !run.seenUrls.has(f.url + f.quote.slice(0, 40)))
      if (!findings.length) step({ kind: 'think', text: 'Nothing usable from this search.' })
      for (const f of findings.slice(0, 4)) {
        run.seenUrls.add(f.url + f.quote.slice(0, 40))
        const ev: Evidence = {
          id: '',
          lane,
          title: f.title || domainOf(f.url),
          url: f.url,
          quote: f.quote.trim(),
          claim: f.claim || '',
          stance: f.stance === 'supports' || f.stance === 'against' ? f.stance : 'neutral',
          date: f.date || undefined,
          verified: false
        }
        // Only fetch URLs that web_search itself returned (never a model-invented URL).
        const norm = (u: string): string => u.replace(/[#?].*$/, '').replace(/\/$/, '')
        const fromSearch = r.sources.some((x) => norm(x.url) === norm(f.url))
        if (fromSearch && canFetch(f.url)) {
          step({ kind: 'read', text: `Reading ${domainOf(f.url)}`, url: f.url })
          const page = await fetchText(f.url, run.ac.signal)
          if (page) {
            ev.verified = verifyQuote(ev.quote, page)
            if (!ev.verified) {
              ev.id = `R${run.rejected.length + 1}`
              run.rejected.push(ev)
              run.emit({ t: 'rejected', item: ev, reason: 'Quote not found on the page' })
              step({ kind: 'reject', text: `Rejected: quote not found on ${domainOf(f.url)}`, url: f.url })
              continue
            }
          }
        }
        ev.id = `E${run.nextE++}`
        run.evidence.push(ev)
        accepted++
        run.emit({ t: 'evidence', item: ev })
        step({ kind: 'clip', text: `${ev.verified ? 'Verified' : 'Unverified snippet'}: “${ev.quote.slice(0, 140)}”`, url: ev.url })
      }
      run.emit({ t: 'cost', usd: Math.round(run.cost.usd * 1000) / 1000 })
    }
    step({ kind: 'report', text: `Done: ${accepted} clipping${accepted === 1 ? '' : 's'} for “${agent.title}”.` })
    status('done', `${accepted} clippings`)
  } catch (e) {
    if (e instanceof Stop || run.ac.signal.aborted) {
      step({ kind: 'report', text: 'Stopped by you.' })
      status('stopped')
    } else {
      step({ kind: 'error', text: (e as Error).message.slice(0, 200) })
      status('failed', (e as Error).message.slice(0, 120))
    }
  }
}

function spawn(run: Run, lane: AgentInfo['lane'], title: string, goal: string): AgentInfo {
  const agent: AgentInfo = { id: `A${run.nextA++}`, lane, title, goal, status: 'queued' }
  run.agents.set(agent.id, agent)
  run.inbox.set(agent.id, [])
  run.emit({ t: 'spawn', agent })
  return agent
}

type Plan = { message: string; agents: { lane: Lane; title: string; goal: string; queries: string[] }[] }

async function managerTurn(run: Run, msg: string, active: Promise<void>[]): Promise<void> {
  const r = await askJson<{ reply: string; spawn?: Plan['agents']; stopAll?: boolean }>({
    instructions: `You are the research manager coordinating worker agents for a market decision. The user just messaged you. Reply briefly and act: you may spawn up to 2 new workers (lane one of voice|pricing|market|analogs|science) with 2 narrow queries each, or stop everything if asked.
${GUARDRAILS}
JSON: {"reply": string, "spawn": [{"lane","title","goal","queries": string[]}], "stopAll": boolean}`,
    input: `User: ${msg}\n\nWorkers: ${[...run.agents.values()].map((a) => `${a.id} ${a.title} [${a.status}]`).join('; ')}\nEvidence so far: ${run.evidence.length}\n\n${marketText(run.req)}`,
    signal: run.ac.signal,
    cost: run.cost
  })
  run.emit({ t: 'manager', text: r.reply })
  if (r.stopAll) run.ac.abort()
  for (const a of (r.spawn ?? []).slice(0, 2)) {
    if (run.agents.size >= LIMITS.maxAgents + 4) break
    const agent = spawn(run, a.lane, a.title, a.goal)
    active.push(worker(run, agent, a.queries))
  }
}

// ---------- the run ----------
export async function startRun(req: RunRequest, emit: (e: RunEvent) => void): Promise<string> {
  const id = crypto.randomUUID()
  const run: Run = {
    id, emit, ac: new AbortController(), cost: { usd: 0, cap: LIMITS.budgetUsd }, inbox: new Map(), manager: [], agents: new Map(),
    evidence: [], rejected: [], seenUrls: new Set(), nextE: 1, nextA: 1, req, t0: Date.now()
  }
  RUNS.set(id, run)
  emit({ t: 'run', runId: id })
  void execute(run).finally(() => setTimeout(() => RUNS.delete(id), 30 * 60_000))
  return id
}

export function stopRun(runId: string): void {
  RUNS.get(runId)?.ac.abort()
}

async function execute(run: Run): Promise<void> {
  const { emit, req } = run
  try {
    const guard = checkRequest(req)
    if (!guard.ok) {
      emit({ t: 'manager', text: guard.reason })
      emit({ t: 'stage', stage: 'error', note: guard.reason })
      return
    }

    // 1) PLAN: the manager fans out the research.
    emit({ t: 'stage', stage: 'plan' })
    const plan = await askJson<Plan>({
      effort: 'medium',
      signal: run.ac.signal,
      cost: run.cost,
      instructions: `You are the research manager for a consumer-decision simulation. Plan a fan-out of 6-7 worker agents across these lanes: voice (customer voice), pricing (prices & competitors), market (market data), analogs (similar past decisions and outcomes), science (behavioural-science research on the mechanism). At least one agent per lane; give each a specific title, a goal, and 2 narrow, distinct web-search queries tailored to the user's geography and competitors.${req.cutoffDate ? ` IMPORTANT: research must only use sources from before ${req.cutoffDate}.` : ''}${req.anonymized ? ' The brand is anonymised: research the category and market, do not try to identify the company.' : ''}
${GUARDRAILS}
JSON: {"message": "2 sentences to the user: what you're investigating and why", "agents": [{"lane", "title", "goal", "queries": string[]}]}`,
      input: marketText(req)
    })
    emit({ t: 'manager', text: plan.message })
    emit({ t: 'plan', lanes: plan.agents.map((a) => ({ lane: a.lane, queries: a.queries })) })

    // 2) RESEARCH: workers run in parallel; the manager listens to the user meanwhile.
    emit({ t: 'stage', stage: 'research' })
    const agents = plan.agents.slice(0, LIMITS.maxAgents).map((a) => ({ agent: spawn(run, a.lane, a.title, a.goal), queries: a.queries }))
    const extra: Promise<void>[] = []
    let researching = true
    const listener = (async () => {
      while (researching && !run.ac.signal.aborted) {
        const msg = run.manager.shift()
        if (msg) await managerTurn(run, msg, extra).catch((e) => emit({ t: 'log', text: `manager: ${(e as Error).message}` }))
        else await new Promise((r) => setTimeout(r, 400))
      }
    })()
    await pool(agents, LIMITS.concurrency, ({ agent, queries }) => worker(run, agent, queries))
    await Promise.all(extra)

    // 3) CRITIC: coverage check, one follow-up round.
    if (!run.ac.signal.aborted) {
      emit({ t: 'stage', stage: 'critique' })
      const critic = spawn(run, 'critic', 'Coverage critic', 'Find gaps and one-sided evidence')
      run.emit({ t: 'agent_status', agentId: critic.id, status: 'working' })
      const crit = await askJson<{ gaps: string[]; followups: Plan['agents'] }>({
        signal: run.ac.signal,
        cost: run.cost,
        instructions: `You are a research critic. Check the evidence for coverage gaps: lanes with <2 clippings, missing counter-evidence (no "against" stance), missing numbers for market size or prices, stale sources. Propose at most 2 follow-up agents (lane, title, goal, 2 queries) to close the biggest gaps, or none if coverage is good.
JSON: {"gaps": string[], "followups": [{"lane","title","goal","queries": string[]}]}`,
        input: `${marketText(req)}\n\nEVIDENCE:\n${run.evidence.map((e) => `${e.id} [${e.lane}/${e.stance}] ${e.claim}`).join('\n')}`
      })
      emit({ t: 'critique', gaps: crit.gaps ?? [], followups: (crit.followups ?? []).map((f) => f.title) })
      emit({ t: 'step', step: { agentId: critic.id, kind: 'report', text: crit.gaps?.length ? `Gaps: ${crit.gaps.join('; ')}` : 'Coverage looks balanced.' } })
      emit({ t: 'agent_status', agentId: critic.id, status: 'done' })
      if (crit.followups?.length && Date.now() - run.t0 < LIMITS.followupsAfterMs) {
        emit({ t: 'manager', text: `The critic found gaps (${crit.gaps?.length ?? 0}), so I'm sending a follow-up agent to close the biggest one.` })
        await pool(crit.followups.slice(0, 1).map((a) => ({ agent: spawn(run, a.lane, a.title, a.goal), queries: a.queries })), 2, ({ agent, queries }) => worker(run, agent, queries))
      }
    }
    researching = false
    await listener
    if (run.ac.signal.aborted && run.evidence.length < 3) throw new Stop()

    const evText = run.evidence.map((e) => `${e.id} [${e.lane}/${e.stance}${e.verified ? '' : '/unverified'}] ${e.claim} — "${e.quote.slice(0, 220)}" (${domainOf(e.url)}${e.date ? `, ${e.date}` : ''})`).join('\n')

    // 4) MINDSETS: identity-blind, evidence-backed.
    emit({ t: 'stage', stage: 'mindsets' })
    const ma = spawn(run, 'mindsets', 'Mindset builder', 'Turn evidence into behaviour-defined consumer mindsets')
    emit({ t: 'agent_status', agentId: ma.id, status: 'working' })
    const ms = await askJson<{ mindsets: Mindset[] }>({
      effort: 'medium',
      signal: run.ac.signal,
      cost: run.cost,
      instructions: `Build 4-6 consumer MINDSETS for this market from the evidence. Mindsets are defined ONLY by behaviour, needs and motivations — NEVER by gender, age, religion, caste, race, region of origin, or disability (research shows demographic labels make LLM respondents echo stereotypes). Shares must sum to 1 and be justified by evidence. Every mindset cites evidence ids. Psychology parameters must be plausible and grounded: refPrice = the price this mindset compares against (number, local currency), lossAversion ≈ 1.5-2.5 (Kahneman-Tversky ~2.25), elasticity band (negative numbers, e.g. [-1.6,-0.8]), habit 0..1, bassP 0.005-0.05, bassQ 0.1-0.5. Set confidence by evidence strength.
${GUARDRAILS}
JSON: {"mindsets": [{"id":"M1","name","share","description","jobs":[],"triggers":[],"channel","evidence":["E1"],"confidence":"low|medium|high","psych":{"refPrice","lossAversion","elasticity":[lo,hi],"habit","bassP","bassQ"}}]}`,
      input: `${marketText(req)}\n\nEVIDENCE:\n${evText}`
    })
    const mindsets = normaliseMindsets(ms.mindsets)
    emit({ t: 'mindsets', items: mindsets })
    emit({ t: 'step', step: { agentId: ma.id, kind: 'report', text: `Built ${mindsets.length} mindsets: ${mindsets.map((m) => `${m.name} ${(m.share * 100).toFixed(0)}%`).join(', ')}` } })
    emit({ t: 'agent_status', agentId: ma.id, status: 'done' })

    // 5) RECIPE: how to simulate, grounded in the science lane.
    emit({ t: 'stage', stage: 'recipe' })
    const science = run.evidence.filter((e) => e.lane === 'science' || e.lane === 'analogs')
    const recipe = await askJson<{ summary: string; intentToAction: number; competitorMatchProb: number; citations: { id: string; why: string }[] }>({
      signal: run.ac.signal,
      cost: run.cost,
      instructions: `You design the simulation method for this decision. Explain in 2-3 sentences which mechanisms matter (e.g. reference-price loss aversion, elasticity, habit, social diffusion) and why, citing ONLY the provided evidence ids. Set intentToAction (0.3-0.8: how much stated intent turns into action; stated intent overstates behaviour) and competitorMatchProb (0-1) with justification in the summary.
JSON: {"summary": string, "intentToAction": number, "competitorMatchProb": number, "citations": [{"id":"E#","why": string}]}`,
      input: `${marketText(req)}\n\nSCIENCE & ANALOG EVIDENCE:\n${science.map((e) => `${e.id} ${e.claim} — "${e.quote.slice(0, 200)}"`).join('\n') || '(none found)'}`
    })
    const byId = new Map(run.evidence.map((e) => [e.id, e]))
    const rec: Recipe = {
      summary: recipe.summary,
      intentToAction: clamp(recipe.intentToAction, 0.2, 0.9, 0.55),
      competitorMatchProb: clamp(recipe.competitorMatchProb, 0, 1, 0.3),
      citations: (recipe.citations ?? []).filter((c) => byId.has(c.id)).map((c) => ({ id: c.id, title: byId.get(c.id)!.title, url: byId.get(c.id)!.url, why: c.why }))
    }
    emit({ t: 'recipe', recipe: rec })

    // 6) CROWD PANEL: one panel agent per mindset, simulated shoppers react to each variant.
    emit({ t: 'stage', stage: 'panel' })
    emit({ t: 'manager', text: `Evidence is in (${run.evidence.length} clippings, ${run.rejected.length} rejected). Now each mindset's crowd panel reacts to every option.` })
    await pool(mindsets, 6, async (m) => {
      const pa = spawn(run, 'panel', `Crowd panel: ${m.name}`, `Simulate ${LIMITS.panelSamples} shoppers with this mindset reacting to each option`)
      emit({ t: 'agent_status', agentId: pa.id, status: 'working' })
      await Promise.all(req.decision.variants.map(async (v) => {
        const cell = await panelCell(run, m, v)
        emit({ t: 'panel', cell })
        emit({ t: 'step', step: { agentId: pa.id, kind: 'clip', text: `${v.label}: more ${(cell.probs.more * 100) | 0}% · same ${(cell.probs.same * 100) | 0}% · less ${(cell.probs.less * 100) | 0}% · switch ${(cell.probs.switch * 100) | 0}% — “${cell.quotes[0] ?? ''}”` } })
      }))
      emit({ t: 'agent_status', agentId: pa.id, status: 'done' })
    })
    emit({ t: 'cost', usd: Math.round(run.cost.usd * 1000) / 1000 })
    emit({ t: 'manager', text: `Done. ${run.evidence.length} verified-or-flagged clippings, ${mindsets.length} mindsets, ${req.decision.variants.length} options tested. Open Simulate to run thousands of futures.` })
    emit({ t: 'stage', stage: 'done' })
  } catch (e) {
    if (e instanceof Stop || run.ac.signal.aborted) {
      emit({ t: 'manager', text: 'Stopped. Everything gathered so far is kept.' })
      emit({ t: 'stage', stage: 'done', note: 'stopped' })
    } else {
      emit({ t: 'error', message: (e as Error).message })
      emit({ t: 'stage', stage: 'error', note: (e as Error).message })
    }
  }
}

async function panelCell(run: Run, m: Mindset, v: Variant): Promise<PanelCell> {
  const r = await askJson<{ reactions: { choice: string; quote: string }[] }>({
    signal: run.ac.signal,
    cost: run.cost,
    instructions: `Simulate ${LIMITS.panelSamples} independent shoppers who share this behavioural MINDSET (not real people; no demographics). Each reacts to the option compared with what they do today. Vary them realistically — real people disagree. Choices: "more" (buy more/adopt), "same", "less" (buy less often), "switch" (move to a competitor/substitute). Ground reactions in the mindset's triggers, reference price and the evidence.
JSON: {"reactions": [{"choice": "more|same|less|switch", "quote": "<= 18 words, first person"}]}`,
    input: `MINDSET: ${m.name} — ${m.description}\nJobs: ${m.jobs.join('; ')}\nTriggers: ${m.triggers.join('; ')}\nReference price: ${m.psych.refPrice}; habit ${m.psych.habit}\nOPTION: ${v.label}${v.isStatusQuo ? ' (no change, today)' : ''}. ${v.description}${v.priceChangePct ? ` Price change ${v.priceChangePct}%.` : ''}\nPRODUCT: ${run.req.product.name}, ${run.req.product.prices}\nCOMPETITORS: ${run.req.market.competitors.value}; anchors: ${run.req.market.priceAnchors.value}`
  })
  const counts = { more: 0.5, same: 0.5, less: 0.5, switch: 0.5 } // Laplace smoothing
  for (const x of r.reactions ?? []) if (x.choice in counts) counts[x.choice as keyof typeof counts]++
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  const probs = { more: counts.more / total, same: counts.same / total, less: counts.less / total, switch: counts.switch / total }
  const ent = -Object.values(probs).reduce((a, p) => a + p * Math.log(p), 0) / Math.log(4)
  return { mindsetId: m.id, variantId: v.id, probs, spread: Math.round(ent * 100) / 100, samples: r.reactions?.length ?? 0, quotes: (r.reactions ?? []).map((x) => x.quote).filter(Boolean).slice(0, 3) }
}

function clamp(n: unknown, lo: number, hi: number, d: number): number {
  const x = Number(n)
  return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d
}

function normaliseMindsets(list: Mindset[]): Mindset[] {
  const ms = (list ?? []).slice(0, 6).map((m, i) => ({
    ...m,
    id: m.id || `M${i + 1}`,
    share: Math.max(0.02, Number(m.share) || 0.1),
    jobs: m.jobs ?? [],
    triggers: m.triggers ?? [],
    evidence: m.evidence ?? [],
    psych: {
      refPrice: Number(m.psych?.refPrice) || 0,
      lossAversion: clamp(m.psych?.lossAversion, 1, 3, 2.25),
      elasticity: [clamp(m.psych?.elasticity?.[0], -4, 0, -1.4), clamp(m.psych?.elasticity?.[1], -4, 0, -0.7)].sort((a, b) => a - b) as [number, number],
      habit: clamp(m.psych?.habit, 0, 1, 0.5),
      bassP: clamp(m.psych?.bassP, 0.001, 0.1, 0.02),
      bassQ: clamp(m.psych?.bassQ, 0.05, 0.8, 0.3)
    }
  }))
  const sum = ms.reduce((a, m) => a + m.share, 0) || 1
  return ms.map((m) => ({ ...m, share: Math.round((m.share / sum) * 1000) / 1000 }))
}
