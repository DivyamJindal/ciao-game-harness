'use client'
import { useEffect, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import { ArrowLeft, Upload } from 'lucide-react'
import { useStudio } from '@/lib/store'
import { Button, LinkButton, cx } from '@/components/ui'

type Result = {
  seconds: number
  regions: Record<string, number[]>
  overall: number[]
  peaks: number[]
  dips: number[]
  reading: string[]
  brain_png: string | null
  caveat: string
  ms: number
}
type Cut = { key: 'A' | 'B'; src?: string; file?: File; name?: string; status: 'empty' | 'ready' | 'running' | 'done' | 'error'; t0?: number; res?: Result; err?: string }

const CAVEAT = 'Predicted average-brain cortical response (Meta TRIBE v2, CC BY-NC) — not liking or purchase intent.'
const short = (k: string) => k.split(' (')[0]

async function analyse(file: File): Promise<Result> {
  const fd = new FormData()
  fd.append('file', file)
  const r = await fetch('/api/creative', { method: 'POST', body: fd })
  if (!r.ok) throw new Error((await r.text()).slice(0, 200) || `HTTP ${r.status}`)
  return r.json()
}

export function CreativeLab() {
  const { id } = useParams<{ id: string }>()
  const studio = useStudio(id)
  const [cuts, setCuts] = useState<Cut[]>([{ key: 'A', status: 'empty' }, { key: 'B', status: 'empty' }])
  const [health, setHealth] = useState<{ ok?: boolean; cuda?: boolean; loaded?: boolean } | null>(null)
  const [t, setT] = useState(0) // shared scrub second
  const [now, setNow] = useState(() => Date.now())
  const busy = cuts.some((c) => c.status === 'running')
  useEffect(() => {
    fetch('/api/creative').then((r) => r.json()).then(setHealth).catch(() => setHealth({ ok: false }))
  }, [])
  useEffect(() => {
    if (!busy) return
    const i = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(i)
  }, [busy])

  const set = (k: Cut['key'], patch: Partial<Cut>) => setCuts((cs) => cs.map((c) => (c.key === k ? { ...c, ...patch } : c)))
  const pick = (k: Cut['key'], f?: File) => f && set(k, { file: f, name: f.name, src: URL.createObjectURL(f), status: 'ready', res: undefined, err: undefined })
  const samples = async () => {
    for (const k of ['A', 'B'] as const) {
      const url = `/samples/cut-${k.toLowerCase()}.mp4`
      const b = await fetch(url).then((r) => r.blob())
      pick(k, new File([b], `cut-${k.toLowerCase()}.mp4`, { type: 'video/mp4' }))
    }
  }
  const run = () => {
    for (const c of cuts) {
      if (!c.file) continue
      set(c.key, { status: 'running', t0: Date.now(), err: undefined })
      analyse(c.file).then((res) => set(c.key, { status: 'done', res })).catch((e) => set(c.key, { status: 'error', err: String(e.message || e) }))
    }
  }
  const [a, b] = cuts
  const verdict = a.res && b.res ? compare(a.res, b.res) : []

  return (
    <div className="mx-auto w-full max-w-[1280px] px-6 pb-16">
      <nav className="flex h-14 items-center gap-3">
        <LinkButton href={`/studio/${id}`} variant="ghost" size="sm" className="!px-2" aria-label="Back to studio"><ArrowLeft size={16} /></LinkButton>
        <span className="text-[13px] text-zinc-500">{studio?.product.name ?? 'Studio'}</span>
        <span className="text-zinc-700">/</span>
        <span className="text-[13px] font-medium text-zinc-100">Creative lab</span>
        <span className="flex-1" />
        <span className="flex items-center gap-1.5 text-[12px] text-zinc-500">
          <span className={cx('h-1.5 w-1.5 rounded-full', health === null ? 'bg-zinc-600' : health.ok ? (health.loaded ? 'bg-emerald-400' : 'bg-amber-400') : 'bg-rose-400')} />
          {health === null ? 'Checking model…' : health.ok ? (health.loaded ? 'Model warm' : 'Model cold · first run takes a few minutes') : 'Model offline'}
        </span>
      </nav>

      <div className="mt-2 flex items-end justify-between gap-6">
        <div>
          <h1 className="text-[28px] font-semibold tracking-[-0.03em]">Compare two cuts</h1>
          <p className="mt-1 max-w-2xl text-[13px] text-zinc-500">Upload two versions of an ad. We predict, second by second, how strongly an average brain responds to visuals, motion, faces, language and sound, and show where each cut holds or loses attention.</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button variant="secondary" size="sm" onClick={samples} disabled={busy}>Use sample ads</Button>
          <Button size="sm" onClick={run} disabled={busy || !cuts.some((c) => c.file)}>{busy ? 'Analysing…' : 'Analyse cuts'}</Button>
        </div>
      </div>
      <p className="mt-3 rounded-md bg-white/[0.03] px-3 py-2 text-[12px] text-zinc-400">{CAVEAT}</p>

      {verdict.length > 0 && (
        <div className="mt-4 rounded-lg border border-accent/30 bg-accent/[0.06] px-4 py-3">
          <div className="text-[12px] font-medium text-zinc-400">Verdict</div>
          {verdict.map((v, i) => <div key={i} className="mt-1 text-[14px] text-zinc-100">{v}</div>)}
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {cuts.map((c) => <CutPanel key={c.key} c={c} t={t} setT={setT} now={now} onPick={(f) => pick(c.key, f)} />)}
      </div>
    </div>
  )
}

function compare(a: Result, b: Result): string[] {
  const out: string[] = []
  const mean = (x: number[]) => (x.length ? x.reduce((s, v) => s + v, 0) / x.length : 0)
  const oa = mean(a.overall), ob = mean(b.overall)
  const lead = ob > oa ? 'B' : 'A'
  out.push(`Cut ${lead} drives a stronger overall response (mean ${Math.max(oa, ob).toFixed(2)} vs ${Math.min(oa, ob).toFixed(2)} z).`)
  for (const k of Object.keys(a.regions).filter((k) => b.regions[k])) {
    const ra = a.regions[k], rb = b.regions[k]
    const n = Math.min(ra.length, rb.length)
    // longest window where one cut stays ahead
    let best = { s: 0, e: -1, who: '' }, cur = { s: 0, who: '' }
    for (let i = 0; i <= n; i++) {
      const who = i < n ? (rb[i] > ra[i] ? 'B' : 'A') : ''
      if (who !== cur.who) {
        if (cur.who && i - 1 - cur.s > best.e - best.s) best = { s: cur.s, e: i - 1, who: cur.who }
        cur = { s: i, who }
      }
    }
    if (best.e - best.s >= 3) out.push(`Cut ${best.who} holds ${short(k).toLowerCase()} through ${best.s}–${best.e + 1}s; cut ${best.who === 'A' ? 'B' : 'A'} drops.`)
    if (out.length >= 4) break
  }
  return out
}

function CutPanel({ c, t, setT, now, onPick }: { c: Cut; t: number; setT: (s: number) => void; now: number; onPick: (f?: File) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [drag, setDrag] = useState(false)
  const res = c.res
  const secs = res?.seconds ?? Math.max(1, Math.round(video.current?.duration || 15))
  useEffect(() => {
    const v = video.current
    if (v && Math.abs(v.currentTime - t) > 0.6 && v.paused) v.currentTime = t
  }, [t])
  const elapsed = c.t0 ? Math.floor((now - c.t0) / 1000) : 0
  return (
    <section className="rounded-lg border border-white/[0.06] bg-[oklch(0.255_0.024_230)] p-4">
      <div className="mb-3 flex items-center gap-2">
        <span className="kbd !h-5 !min-w-5">{c.key}</span>
        <span className="truncate text-[13px] font-medium text-zinc-200">{c.name ?? `Cut ${c.key}`}</span>
        <span className="flex-1" />
        <span className="font-mono text-[11px] tabular-nums text-zinc-500">
          {c.status === 'running' ? `analysing · ${elapsed}s${elapsed > 60 ? ' (cold start can take minutes)' : ''}` : c.status === 'done' ? `${res?.seconds}s · ${((res?.ms ?? 0) / 1000).toFixed(1)}s compute` : c.status === 'error' ? 'failed' : ''}
        </span>
      </div>
      {c.src ? (
        <video ref={video} src={c.src} controls muted playsInline className="aspect-video w-full rounded-md bg-black" onTimeUpdate={(e) => setT(Math.floor(e.currentTarget.currentTime))} />
      ) : (
        <label onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); onPick(e.dataTransfer.files[0]) }}
          className={cx('flex aspect-video w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed text-[12.5px] transition', drag ? 'border-accent bg-accent/10 text-zinc-100' : 'border-white/12 text-zinc-500 hover:text-zinc-200')}>
          <Upload size={18} /> Drop a video or click to upload
          <input type="file" accept="video/*" hidden onChange={(e) => onPick(e.target.files?.[0])} />
        </label>
      )}
      {c.status === 'running' && <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/[0.05]"><div className="h-full w-1/3 animate-[shimmer_1.6s_linear_infinite] rounded-full bg-accent/60" style={{ marginLeft: `${(elapsed * 7) % 70}%`, transition: 'margin .9s linear' }} /></div>}
      {c.err && <div className="mt-3 rounded-md bg-rose-500/10 px-3 py-2 text-[12px] text-rose-300">{c.err}</div>}

      {res && (
        <div className="mt-4 space-y-4">
          <Curve label="Overall" data={res.overall} secs={secs} t={t} setT={setT} peaks={res.peaks} dips={res.dips} tall />
          <div>
            <div className="label mb-1.5">Region × second</div>
            <Heat regions={res.regions} secs={secs} t={t} setT={setT} />
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2">
            {Object.entries(res.regions).map(([k, v]) => <Curve key={k} label={short(k)} data={v} secs={secs} t={t} setT={setT} />)}
          </div>
          <div className="flex gap-4">
            {res.brain_png && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`data:image/png;base64,${res.brain_png}`} alt="Predicted cortical response map" className="h-36 w-36 shrink-0 rounded-md bg-black object-contain" />
            )}
            <ul className="space-y-1.5 text-[12.5px] leading-snug text-zinc-300">
              {res.reading.map((r, i) => <li key={i} className="flex gap-2"><span className="text-zinc-600">—</span>{r}</li>)}
            </ul>
          </div>
          {res.caveat && <p className="text-[11px] text-zinc-600">{res.caveat}</p>}
        </div>
      )}
    </section>
  )
}

function Curve({ label, data, secs, t, setT, peaks = [], dips = [], tall }: { label: string; data: number[]; secs: number; t: number; setT: (s: number) => void; peaks?: number[]; dips?: number[]; tall?: boolean }) {
  const W = 300, H = tall ? 70 : 34
  const lo = Math.min(-1, ...data), hi = Math.max(1, ...data)
  const x = (i: number) => (i / Math.max(1, secs - 1)) * W
  const y = (v: number) => H - ((v - lo) / (hi - lo)) * H
  const d = data.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('')
  return (
    <div>
      <div className="flex justify-between text-[11px]"><span className="text-zinc-400">{label}</span><span className="font-mono tabular-nums text-zinc-500">{(data[t] ?? 0).toFixed(2)}</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="mt-0.5 w-full cursor-crosshair" style={{ height: H }}
        onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setT(Math.round(((e.clientX - r.left) / r.width) * (secs - 1))) }}>
        <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="#fff" strokeOpacity={0.07} />
        <path d={`${d}L${W},${y(lo)}L0,${y(lo)}Z`} fill="#3fd9a8" fillOpacity={0.08} />
        <path d={d} fill="none" stroke="#93ebcd" strokeWidth={1.4} vectorEffect="non-scaling-stroke" />
        {peaks.map((p) => <line key={'p' + p} x1={x(p)} x2={x(p)} y1={0} y2={H} stroke="#5cc596" strokeOpacity={0.6} vectorEffect="non-scaling-stroke" />)}
        {dips.map((p) => <line key={'d' + p} x1={x(p)} x2={x(p)} y1={0} y2={H} stroke="#e5788a" strokeOpacity={0.6} strokeDasharray="2 2" vectorEffect="non-scaling-stroke" />)}
        <line x1={x(t)} x2={x(t)} y1={0} y2={H} stroke="#fff" strokeOpacity={0.6} vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  )
}

function Heat({ regions, secs, t, setT }: { regions: Record<string, number[]>; secs: number; t: number; setT: (s: number) => void }) {
  return (
    <div className="space-y-[2px]">
      {Object.entries(regions).map(([k, v]) => (
        <div key={k} className="flex items-center gap-2">
          <span className="w-24 shrink-0 truncate text-[11px] text-zinc-500">{short(k)}</span>
          <div className="grid flex-1 gap-[1px]" style={{ gridTemplateColumns: `repeat(${secs}, minmax(0,1fr))` }}>
            {Array.from({ length: secs }, (_, i) => {
              const z = v[i] ?? 0
              return <button key={i} type="button" title={`${short(k)} · ${i}s · ${z.toFixed(2)}`} onClick={() => setT(i)} className={cx('h-3.5 rounded-[1px]', i === t && 'ring-1 ring-white/70')}
                style={{ background: z >= 0 ? `rgba(63,217,168,${Math.min(0.9, 0.08 + z * 0.35)})` : `rgba(229,120,138,${Math.min(0.7, 0.05 - z * 0.25)})` }} />
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
