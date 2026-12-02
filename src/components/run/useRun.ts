'use client'
import { useCallback, useEffect, useReducer, useRef } from 'react'
import type {
  AgentInfo, AgentStep, Evidence, Mindset, PanelCell, Recipe, RunEvent, RunRecord, SimOutput, Stage, Studio, Variant, Verdict
} from '@/lib/types'
import { streamRun, steer as apiSteer } from '@/lib/client'
import { startMockRun, type MockRun } from '@/lib/mock'
import { loadRunSnapshot, saveRun, saveRunSnapshot } from '@/lib/store'

export type TStep = AgentStep & { at?: number } // at: ms since run start (client-stamped; optional for old snapshots)
export type AgentView = AgentInfo & {
  steps: TStep[]
  spawnAt?: number
  searches: number
  reads: number
  clips: number
  rejects: number
  pulse: number // increments when the agent reports something (drives edge pulses)
  note?: string
}
export type ChatMsg = { id: number; kind: 'manager' | 'user' | 'stage' | 'critique' | 'error'; text: string; extra?: string[] }

export type RunState = {
  serverRunId?: string
  stage: Stage | 'idle'
  stages: Stage[]
  chat: ChatMsg[]
  agents: Record<string, AgentView>
  order: string[]
  evidence: Evidence[]
  rejected: (Evidence & { reason: string })[]
  mindsets: Mindset[]
  recipe?: Recipe
  panel: PanelCell[]
  variants?: Variant[]
  cost: number
  finished: boolean
  interrupted?: boolean
  mock: boolean
  sim?: SimOutput
  verdict?: Verdict
  t0?: number // wall-clock ms of first event
  lastAt?: number // ms since t0 of latest event
  evAt?: Record<string, number> // evidence/rejected id -> ms since t0
  stageAt?: Record<string, number>
}

export const initialRun = (mock: boolean): RunState => ({
  stage: 'idle', stages: [], chat: [], agents: {}, order: [], evidence: [], rejected: [], mindsets: [], panel: [], cost: 0, finished: false, mock
})

type Action =
  | { type: 'event'; e: RunEvent; at?: number }
  | { type: 'user'; text: string; agentId?: string }
  | { type: 'load'; s: RunState }
  | { type: 'mock' }
  | { type: 'sim'; sim: SimOutput }
  | { type: 'verdict'; v: Verdict }

let seq = 0
const msg = (kind: ChatMsg['kind'], text: string, extra?: string[]): ChatMsg => ({ id: ++seq, kind, text, extra })

function upsertAgent(s: RunState, a: Partial<AgentView> & { id: string }): RunState {
  const prev = s.agents[a.id]
  const base: AgentView = prev ?? { id: a.id, lane: 'voice', title: a.id, goal: '', status: 'queued', steps: [], searches: 0, reads: 0, clips: 0, rejects: 0, pulse: 0 }
  return { ...s, agents: { ...s.agents, [a.id]: { ...base, ...a } }, order: prev ? s.order : [...s.order, a.id] }
}

export function reduce(s: RunState, a: Action): RunState {
  switch (a.type) {
    case 'load': return a.s
    case 'mock': return { ...s, mock: true }
    case 'sim': return { ...s, sim: a.sim }
    case 'verdict': return { ...s, verdict: a.v }
    case 'user': {
      if (!a.agentId) return { ...s, chat: [...s.chat, msg('user', a.text)] }
      const ag = s.agents[a.agentId]
      if (!ag) return s
      return upsertAgent(s, { id: a.agentId, steps: [...ag.steps, { agentId: a.agentId, kind: 'steer', text: a.text, at: s.lastAt }] })
    }
    case 'event': {
      const t0 = s.t0 ?? a.at
      const rel = a.at !== undefined && t0 !== undefined ? a.at - t0 : undefined
      const r = stampless(s, a.e)
      if (a.at === undefined) return r
      const e = a.e
      let evAt = r.evAt, stageAt = r.stageAt
      if ((e.t === 'evidence' || e.t === 'rejected') && rel !== undefined) evAt = { ...(evAt ?? {}), [e.item.id + (e.t === 'rejected' ? ':r' + r.rejected.length : '')]: rel }
      if (e.t === 'stage' && rel !== undefined && !(stageAt ?? {})[e.stage]) stageAt = { ...(stageAt ?? {}), [e.stage]: rel }
      let agents = r.agents
      if (e.t === 'spawn' && rel !== undefined && agents[e.agent.id] && agents[e.agent.id].spawnAt === undefined) agents = { ...agents, [e.agent.id]: { ...agents[e.agent.id], spawnAt: rel } }
      if (e.t === 'step' && rel !== undefined) {
        const ag = agents[e.step.agentId]
        const steps = ag.steps.slice()
        steps[steps.length - 1] = { ...steps[steps.length - 1], at: rel }
        agents = { ...agents, [ag.id]: { ...ag, steps, spawnAt: ag.spawnAt ?? rel } }
      }
      return { ...r, t0, lastAt: rel, evAt, stageAt, agents }
    }
  }
}

function stampless(s: RunState, e: RunEvent): RunState {
  {
    {
      switch (e.t) {
        case 'run': return { ...s, serverRunId: e.runId }
        case 'manager': return { ...s, chat: [...s.chat, msg('manager', e.text)] }
        case 'stage': {
          if (e.stage === 'done') return { ...s, stage: 'done', stages: [...s.stages, 'done'], finished: true }
          if (e.stage === 'error') return { ...s, stage: 'error', chat: [...s.chat, msg('error', e.note || 'The run hit an error.')] }
          return { ...s, stage: e.stage, stages: s.stages.includes(e.stage) ? s.stages : [...s.stages, e.stage], chat: [...s.chat, msg('stage', e.stage, e.note ? [e.note] : undefined)] }
        }
        case 'spawn': return upsertAgent(s, { ...e.agent })
        case 'agent_status': return upsertAgent(s, { id: e.agentId, status: e.status, note: e.note, ...(e.status === 'done' ? { pulse: (s.agents[e.agentId]?.pulse ?? 0) + 1 } : {}) })
        case 'step': {
          const st = e.step
          const ag = s.agents[st.agentId]
          const n = upsertAgent(s, { id: st.agentId })
          const cur = n.agents[st.agentId]
          return upsertAgent(n, {
            id: st.agentId,
            status: cur.status === 'queued' ? 'working' : cur.status,
            steps: [...(ag?.steps ?? []), st],
            searches: cur.searches + (st.kind === 'search' ? 1 : 0),
            reads: cur.reads + (st.kind === 'read' ? 1 : 0),
            clips: cur.clips + (st.kind === 'clip' ? 1 : 0),
            rejects: cur.rejects + (st.kind === 'reject' ? 1 : 0),
            pulse: cur.pulse + (st.kind === 'clip' || st.kind === 'report' ? 1 : 0)
          })
        }
        // legacy lane-level event: show it as a worker card
        case 'agent': {
          const id = e.id
          const status: AgentInfo['status'] = e.status === 'done' ? 'done' : e.status === 'failed' ? 'failed' : 'working'
          return upsertAgent(s, { id, lane: e.lane, title: e.query, goal: e.query, status })
        }
        case 'evidence': return s.evidence.some((x) => x.id === e.item.id) ? s : { ...s, evidence: [...s.evidence, e.item] }
        case 'rejected': return { ...s, rejected: [...s.rejected, { ...e.item, reason: e.reason }] }
        case 'critique': return { ...s, chat: [...s.chat, msg('critique', 'Coverage critic', [...e.gaps.map((g) => `Gap: ${g}`), ...e.followups.map((f) => `Follow-up: ${f}`)])] }
        case 'variants': return { ...s, variants: e.items }
        case 'mindsets': return { ...s, mindsets: e.items }
        case 'recipe': return { ...s, recipe: e.recipe }
        case 'panel': return { ...s, panel: [...s.panel.filter((c) => !(c.mindsetId === e.cell.mindsetId && c.variantId === e.cell.variantId)), e.cell] }
        case 'cost': return { ...s, cost: e.usd }
        case 'error': return { ...s, chat: [...s.chat, msg('error', e.message)] }
        default: return s // plan, log, unknown
      }
    }
  }
}

const started = new Set<string>() // guards StrictMode double-mount: never POST /api/run twice
const STARTED = (id: string) => `agora:run:started:${id}`

export function useRun(studio: Studio | null | undefined, record: RunRecord | undefined, wantMock: boolean) {
  const [state, dispatch] = useReducer(reduce, wantMock, initialRun)
  const mockRef = useRef<MockRun | null>(null)
  const stateRef = useRef(state)
  useEffect(() => {
    stateRef.current = state
  })

  const begin = useCallback(
    (force = false) => {
      if (!studio || !record) return
      if (!force && started.has(record.id)) return
      started.add(record.id)
      try { localStorage.setItem(STARTED(record.id), '1') } catch {}
      const emit = (e: RunEvent) => dispatch({ type: 'event', e, at: Date.now() })
      const runMock = (note?: string) => {
        dispatch({ type: 'mock' })
        if (note) emit({ t: 'manager', text: note })
        mockRef.current = startMockRun(record.decision, emit, 1)
      }
      if (force) dispatch({ type: 'load', s: initialRun(wantMock) })
      if (wantMock) return runMock()
      let got = false
      streamRun({ product: studio.product, market: studio.market, decision: record.decision }, (e) => {
        got = true
        emit(e)
      }).catch((err) => {
        if (!got) runMock(`The research backend isn’t reachable (${String(err?.message || err)}), so I’m replaying a recorded demo run.`)
        else emit({ t: 'error', message: `Stream interrupted: ${String(err?.message || err)}` })
      })
    },
    [studio, record, wantMock]
  )

  // start once, or restore a snapshot
  useEffect(() => {
    if (!studio || !record) return
    if (started.has(record.id)) return
    const snap = loadRunSnapshot<RunState>(record.id)
    let wasStarted = false
    try { wasStarted = !!localStorage.getItem(STARTED(record.id)) } catch {}
    if (snap) {
      dispatch({ type: 'load', s: { ...snap, interrupted: !snap.finished } })
      started.add(record.id)
      return
    }
    if (wasStarted) {
      dispatch({ type: 'load', s: { ...initialRun(wantMock), interrupted: true } })
      started.add(record.id)
      return
    }
    begin()
  }, [studio, record, wantMock, begin])

  // persist: snapshot on meaningful changes, record when finished
  useEffect(() => {
    if (!record || state.stage === 'idle') return
    saveRunSnapshot(record.id, state)
  }, [record, state])

  useEffect(() => {
    if (!studio || !record || !state.finished) return
    saveRun(studio.id, { ...record, evidence: state.evidence, rejected: state.rejected, mindsets: state.mindsets, panel: state.panel, recipe: state.recipe, verdict: state.verdict })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.finished, state.verdict])

  const send = useCallback(
    (text: string, agentId?: string) => {
      const t = text.trim()
      if (!t) return
      dispatch({ type: 'user', text: t, agentId })
      if (agentId && /^stop\b/i.test(t)) dispatch({ type: 'event', e: { t: 'agent_status', agentId, status: 'stopped', note: 'stopping…' } })
      if (stateRef.current.mock || !stateRef.current.serverRunId) {
        if (mockRef.current) mockRef.current.steer({ agentId, text: t })
        return
      }
      apiSteer({ runId: stateRef.current.serverRunId, agentId, text: t }).catch((err) =>
        dispatch({ type: 'event', e: { t: 'error', message: `Couldn’t deliver that: ${String(err?.message || err)}` } })
      )
    },
    []
  )

  const restart = useCallback(() => begin(true), [begin])
  const setSim = useCallback((sim: SimOutput) => dispatch({ type: 'sim', sim }), []) // stable: Playground calls it from an effect
  const setVerdict = useCallback((v: Verdict) => dispatch({ type: 'verdict', v }), [])
  return { state, send, restart, setSim, setVerdict }
}
