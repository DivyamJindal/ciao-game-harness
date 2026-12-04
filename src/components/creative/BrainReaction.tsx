'use client'
import { serviceHeaders } from '@/lib/byok'
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Pause, Play, RefreshCw, Upload, Volume2, VolumeX, X } from 'lucide-react'
import { Button, Spinner, cx } from '@/components/ui'
import { clamp, fetchJson, mean, png, signed } from './util'

export const TRIBE_CAVEAT = 'Predicted average-brain cortical response (Meta TRIBE v2, CC BY-NC) — not liking or purchase intent.'

type Result = {
  seconds: number
  regions: Record<string, number[]>
  overall: number[]
  peaks: number[]
  dips: number[]
  reading: string[]
  brain_png: string | null
  brain_frames?: string[]
  caveat?: string
  ms: number
}
type Key = 'A' | 'B'
type Cut = { key: Key; src?: string; file?: File; sample?: 'a' | 'b'; name?: string; status: 'empty' | 'ready' | 'running' | 'pending' | 'done' | 'error'; t0?: number; res?: Result; err?: string }
type Clock = { total: number; sec: number; seek: (t: number) => void }

/** Region display meta. `at` = indicator anchors on the 690×318 TRIBE brain image (left hemisphere lateral on the left,
 *  right hemisphere lateral on the right, occipital poles facing the centre). Anchors are approximate anatomical
 *  landmarks for orientation, not model output. */
const REGIONS = [
  { id: 'visual', name: 'Visual', color: '#1d4ed8', at: [[268, 168], [422, 168]], labels: [[345, 174]] },
  { id: 'motion', name: 'Motion', color: '#0e7490', at: [[240, 208], [450, 208]], labels: [[345, 216]] },
  { id: 'faces', name: 'Faces', color: '#be185d', at: [[188, 232], [502, 232]], labels: [[188, 267], [502, 267]] },
  { id: 'language', name: 'Language', color: '#6d28d9', at: [[108, 152]], labels: [[108, 124]] },
  { id: 'sound', name: 'Sound', color: '#292524', at: [[166, 188], [524, 188]], labels: [[166, 163], [524, 163]] }
]
const meta = (key: string) => REGIONS.find((r) => key.toLowerCase().startsWith(r.id)) ?? { id: key, name: key.split(' (')[0], color: '#57534e', at: [], labels: [] }
const HOT = '234,88,12', COOL = '71,85,105'
const heat = (z: number) => (z >= 0 ? `rgba(${HOT},${Math.min(0.95, 0.05 + z * 0.4)})` : `rgba(${COOL},${Math.min(0.75, 0.04 - z * 0.3)})`)

function validResult(j: unknown): j is Result {
  const r = j as Result | null
  return !!r && Array.isArray(r.overall) && typeof r.regions === 'object'
}

/** "12s · Faces high · Sound low" — high/low are relative to that region's own average in this cut (z-scores). */
function nowParts(res: Result, sec: number): { text: string; color?: string }[] {
  if (sec >= res.seconds) return [{ text: `cut ended at ${res.seconds}s` }]
  const zs = Object.entries(res.regions).map(([k, v]) => ({ m: meta(k), z: v[sec] ?? 0 })).sort((a, b) => b.z - a.z)
  const hi = zs[0], lo = zs[zs.length - 1]
  const out: { text: string; color?: string }[] = []
  if (hi && hi.z > 0.5) out.push({ text: `${hi.m.name} high`, color: hi.m.color })
  if (lo && lo.z < -0.5) out.push({ text: `${lo.m.name} low`, color: lo.m.color })
  return out.length ? out : [{ text: 'all regions near their average' }]
}

export function BrainReaction({ active }: { active: boolean }) {
  const [cuts, setCuts] = useState<Cut[]>([{ key: 'A', status: 'empty' }, { key: 'B', status: 'empty' }])
  const [durs, setDurs] = useState<Partial<Record<Key, number>>>({})
  const [sec, setSec] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [sound, setSound] = useState<Key | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const root = useRef<HTMLDivElement>(null)
  const timeEl = useRef<HTMLSpanElement>(null)
  const range = useRef<HTMLInputElement>(null)
  const vids = useRef<Partial<Record<Key, HTMLVideoElement | null>>>({})
  const busy = cuts.some((c) => c.status === 'running')
  const pending = cuts.some((c) => c.status === 'pending')
  const total = Math.max(1, ...cuts.map((c) => Math.max(c.src ? durs[c.key] ?? 0 : 0, c.res?.seconds ?? 0)))

  const set = (k: Key, patch: Partial<Cut>) => setCuts((cs) => cs.map((c) => (c.key === k ? { ...c, ...patch } : c)))

  // The fractional clock never enters React state: the playhead is a CSS variable, only the whole second re-renders.
  const paint = (t: number) => {
    root.current?.style.setProperty('--p', String(clamp(t / total, 0, 1)))
    if (timeEl.current) timeEl.current.textContent = t.toFixed(1)
    if (range.current) range.current.value = String(t)
    const s = Math.floor(t)
    setSec((p) => (p === s ? p : s))
  }
  const loaded = () => (Object.values(vids.current).filter((v) => v && v.readyState >= 1 && isFinite(v.duration)) as HTMLVideoElement[])
  const seek = (t: number) => {
    t = clamp(t, 0, total - 0.05)
    for (const v of loaded()) v.currentTime = Math.min(t, v.duration - 0.05)
    paint(t)
  }

  // One shared clock: the longest video leads, the other is nudged back only when it drifts, and holds its last frame once it ends.
  useEffect(() => {
    if (!playing) {
      for (const v of Object.values(vids.current)) v?.pause()
      return
    }
    let raf = 0
    const tick = () => {
      const list = loaded()
      const leader = list.reduce<HTMLVideoElement | null>((a, v) => (!a || v.duration > a.duration ? v : a), null)
      if (leader) {
        if (leader.ended || leader.currentTime >= leader.duration - 0.05) for (const v of list) v.currentTime = 0 // loop
        const t = leader.currentTime
        for (const v of list) {
          if (v === leader || t < v.duration - 0.08) {
            if (v !== leader && Math.abs(v.currentTime - t) > 0.25) v.currentTime = t
            if (v.paused) v.play().catch(() => {})
          } else if (!v.paused) v.pause()
        }
        paint(t)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, total])

  useEffect(() => { if (!active) setPlaying(false) }, [active])
  useEffect(() => {
    if (!busy) return
    const i = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(i)
  }, [busy])

  const loadSample = (k: Key, s: 'a' | 'b') =>
    fetchJson<Result>(`/samples/tribe-cut-${s}.json`).then((j) => (validResult(j) ? set(k, { status: 'done', res: j }) : set(k, { status: 'pending' })))
  // Sample ads never trigger a live GPU run: their TRIBE output is precomputed, so a missing file means "still computing".
  useEffect(() => {
    if (!pending) return
    const i = setInterval(() => cuts.forEach((c) => c.status === 'pending' && c.sample && loadSample(c.key, c.sample)), 15000)
    return () => clearInterval(i)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, cuts])

  const pick = (k: Key, f?: File) => {
    if (!f) return
    set(k, { file: f, sample: undefined, name: f.name, src: URL.createObjectURL(f), status: 'ready', res: undefined, err: undefined })
    setPlaying(true)
  }
  const clear = (k: Key) => { set(k, { file: undefined, sample: undefined, name: undefined, src: undefined, status: 'empty', res: undefined, err: undefined }); if (sound === k) setSound(null) }
  const samples = () => {
    for (const k of ['A', 'B'] as const) {
      const s = k.toLowerCase() as 'a' | 'b'
      set(k, { file: undefined, sample: s, name: `cut-${s}.mp4`, src: `/samples/cut-${s}.mp4`, status: 'ready', res: undefined, err: undefined })
    }
    setPlaying(true)
  }
  const run = () => {
    for (const c of cuts) {
      if (c.sample) { set(c.key, { status: 'running', t0: Date.now(), err: undefined }); loadSample(c.key, c.sample) }
      else if (c.file) {
        set(c.key, { status: 'running', t0: Date.now(), err: undefined })
        const fd = new FormData()
        fd.append('file', c.file)
        fetch('/api/creative', { method: 'POST', body: fd, headers: serviceHeaders() })
          .then(async (r) => { if (!r.ok) throw new Error((await r.text()).slice(0, 200) || `HTTP ${r.status}`); return r.json() })
          .then((res) => { if (!validResult(res)) throw new Error('Unexpected response from the model'); set(c.key, { status: 'done', res }) })
          .catch((e) => set(c.key, { status: 'error', err: String(e.message || e) }))
      }
    }
    setPlaying(true)
  }

  const clock: Clock = { total, sec, seek }
  const any = cuts.some((c) => c.src)
  const results = cuts.filter((c) => c.res)

  return (
    <div ref={root} style={{ ['--p' as string]: 0 }}>
      <Verdict cuts={cuts} />

      <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-line bg-[#ffffff] px-3 py-2">
        <button type="button" onClick={() => setPlaying((p) => !p)} disabled={!any} aria-label={playing ? 'Pause both cuts' : 'Play both cuts'}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink text-[#fafaf9] transition hover:opacity-85 disabled:opacity-30">
          {playing ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" className="ml-0.5" />}
        </button>
        <span className="w-[92px] shrink-0 font-mono text-[12px] tabular-nums text-muted"><span ref={timeEl} className="text-ink">0.0</span> / {Math.round(total)}s</span>
        <input ref={range} type="range" min={0} max={total} step={0.05} defaultValue={0} disabled={!any} aria-label="Scrub both cuts"
          onChange={(e) => seek(+e.target.value)} className="h-1 min-w-[160px] flex-1 cursor-pointer accent-[#1d4ed8]" />
        <span className="label hidden shrink-0 xl:block">A + B in sync</span>
        <Button variant="secondary" onClick={samples} disabled={busy}>Use sample ads</Button>
        <Button onClick={run} disabled={busy || !any}>{busy ? 'Analysing…' : 'Analyse cuts'}</Button>
      </div>

      <div className="mt-3 space-y-3">
        {cuts.map((c) => (
          <CutRow key={c.key} c={c} clock={clock} dur={durs[c.key]} now={now} unmuted={sound === c.key}
            videoRef={(el) => { vids.current[c.key] = el }}
            onDuration={(d) => setDurs((p) => ({ ...p, [c.key]: d }))}
            onPick={(f) => pick(c.key, f)} onClear={() => clear(c.key)} onRetry={() => c.sample && loadSample(c.key, c.sample)}
            onSound={() => setSound((s) => (s === c.key ? null : c.key))} />
        ))}
      </div>

      {results.length > 0 && (
        <div className={cx('mt-3 grid grid-cols-1 gap-3', results.length > 1 && 'lg:grid-cols-2')}>
          {results.map((c) => <Detail key={c.key} c={c} res={c.res!} clock={clock} />)}
        </div>
      )}
    </div>
  )
}

/* ───────────────────────── verdict ───────────────────────── */

function stats(r: Result) {
  const o = r.overall
  const third = Math.max(1, Math.floor(o.length / 3))
  return {
    peak: o.indexOf(Math.max(...o)),
    open: mean(o.slice(0, 3)),
    held: o.filter((v) => v > 0).length / Math.max(1, o.length),
    close: mean(o.slice(-third))
  }
}

/** Each cut's z-scores are normalised against its own average, so the comparison is about shape over time, never absolute level. */
function Verdict({ cuts }: { cuts: Cut[] }) {
  const [a, b] = cuts
  const sa = a.res && stats(a.res), sb = b.res && stats(b.res)
  if (!sa && !sb) return null
  const wait = (c: Cut) => (c.status === 'pending' || c.status === 'running' ? 'pending' : '—')
  const rows: { label: string; hint: string; a?: string; b?: string; win?: Key }[] = [
    { label: 'Peak moment', hint: 'second with the strongest predicted response', a: sa && `${sa.peak}s`, b: sb && `${sb.peak}s` },
    { label: 'Opening 3 s', hint: 'mean response in the first three seconds', a: sa && `${signed(sa.open)} z`, b: sb && `${signed(sb.open)} z`, win: sa && sb ? (sa.open > sb.open ? 'A' : 'B') : undefined },
    { label: 'Time above its average', hint: 'share of seconds with response above the cut’s own mean', a: sa && `${Math.round(sa.held * 100)}%`, b: sb && `${Math.round(sb.held * 100)}%`, win: sa && sb ? (sa.held === sb.held ? undefined : sa.held > sb.held ? 'A' : 'B') : undefined },
    { label: 'Final third', hint: 'mean response over the last third', a: sa && `${signed(sa.close)} z`, b: sb && `${signed(sb.close)} z`, win: sa && sb ? (sa.close > sb.close ? 'A' : 'B') : undefined }
  ]
  let head: string
  if (sa && sb) {
    const open = sa.open > sb.open ? 'A' : 'B', close = sa.close > sb.close ? 'A' : 'B'
    head = open === close ? `Cut ${open} opens stronger and holds its ending better.` : `Cut ${open} opens stronger; cut ${close} holds its ending better.`
  } else {
    const [k, s, other] = sa ? (['A', sa, b] as const) : (['B', sb!, a] as const)
    head = `Cut ${k} peaks at ${s.peak}s and ${s.close < -0.3 ? 'fades in its final third' : s.close > 0.3 ? 'builds into its ending' : 'ends near its average'}. ${other.src ? `Cut ${other.key} ${other.status === 'pending' || other.status === 'running' ? 'is still being computed' : 'is not analysed yet'}, so there is no A vs B call yet.` : `Add cut ${other.key} to compare.`}`
  }
  return (
    <div className="mt-3 flex flex-wrap items-stretch overflow-hidden rounded-lg border border-line bg-[#ffffff]">
      <div className="flex min-w-[280px] flex-1 flex-col justify-center border-r border-line px-4 py-2.5">
        <div className="label">Verdict · A vs B</div>
        <div className="mt-0.5 text-[14px] font-medium leading-snug text-ink">{head}</div>
        <div className="mt-0.5 text-[11.5px] text-faint">Each cut is scored against its own average: this compares shape over time, not absolute strength.</div>
      </div>
      {rows.map((r) => (
        <div key={r.label} title={r.hint} className="flex min-w-[164px] flex-col justify-center border-r border-line px-3.5 py-2.5 last:border-r-0">
          <div className="text-[11px] text-muted">{r.label}</div>
          <div className="mt-1 flex items-baseline gap-3 whitespace-nowrap font-mono text-[13px] tabular-nums">
            {(['A', 'B'] as const).map((k) => {
              const v = k === 'A' ? r.a : r.b
              return (
                <span key={k} className={cx('flex items-baseline gap-1', r.win === k ? 'font-semibold text-accent' : v ? 'text-ink' : 'text-faint')}>
                  <span className="text-[10px] text-faint">{k}</span>{v ?? wait(k === 'A' ? a : b)}
                </span>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

/* ───────────────────────── one cut: video · brain · live timeline ───────────────────────── */

function CutRow({ c, clock, dur, now, unmuted, videoRef, onDuration, onPick, onClear, onRetry, onSound }: {
  c: Cut; clock: Clock; dur?: number; now: number; unmuted: boolean
  videoRef: (el: HTMLVideoElement | null) => void; onDuration: (d: number) => void
  onPick: (f?: File) => void; onClear: () => void; onRetry: () => void; onSound: () => void
}) {
  const [drag, setDrag] = useState(false)
  const res = c.res
  const { sec } = clock
  const elapsed = c.t0 ? Math.floor((now - c.t0) / 1000) : 0
  const status =
    c.status === 'running' ? `analysing · ${elapsed}s${elapsed > 60 ? ' · a cold GPU start can take minutes' : ''}`
    : c.status === 'pending' ? 'TRIBE v2 output pending'
    : c.status === 'done' && res ? `${res.seconds}s analysed · ${c.sample ? 'precomputed TRIBE v2' : 'TRIBE v2'} · ${Math.round(res.ms / 1000)}s GPU`
    : c.status === 'error' ? 'failed'
    : dur ? `${Math.round(dur)}s · not analysed yet` : ''
  return (
    <section className="rounded-lg border border-line bg-[#ffffff] p-3">
      <div className="mb-2 flex h-5 items-center gap-2">
        <span className="kbd !h-5 !min-w-5 !text-[11px] !font-semibold !text-ink">{c.key}</span>
        <span className="truncate text-[13px] font-medium text-ink">{c.name ?? `Cut ${c.key}`}</span>
        <span className={cx('truncate font-mono text-[11px]', c.status === 'error' ? 'text-[#b91c1c]' : 'text-faint')}>{status}</span>
        <span className="flex-1" />
        {c.src && (
          <>
            <button type="button" onClick={onSound} title={unmuted ? 'Mute' : `Listen to cut ${c.key}`} className="flex h-6 w-6 items-center justify-center rounded text-faint hover:bg-[#f5f5f4] hover:text-ink">{unmuted ? <Volume2 size={13} /> : <VolumeX size={13} />}</button>
            <button type="button" onClick={onClear} title="Remove this cut" className="flex h-6 w-6 items-center justify-center rounded text-faint hover:bg-[#f5f5f4] hover:text-ink"><X size={13} /></button>
          </>
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        {/* video */}
        <div className="relative aspect-video h-[212px] shrink-0 overflow-hidden rounded-md bg-[#0c0a09]">
          {c.src ? (
            <video ref={videoRef} src={c.src} muted={!unmuted} playsInline preload="auto" className="h-full w-full object-contain"
              onLoadedMetadata={(e) => onDuration(e.currentTarget.duration)} />
          ) : (
            <label onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); onPick(e.dataTransfer.files[0]) }}
              className={cx('flex h-full w-full cursor-pointer flex-col items-center justify-center gap-2 border border-dashed text-[12.5px] transition', drag ? 'border-accent bg-[#eff6ff] text-accent' : 'border-[#d6d3d1] bg-[#fafaf9] text-muted hover:text-ink')}>
              <Upload size={18} /> Drop cut {c.key} or click to upload
              <span className="text-[11px] text-faint">video · analysed live, about 4 min per 20 s</span>
              <input type="file" accept="video/*" hidden onChange={(e) => onPick(e.target.files?.[0])} />
            </label>
          )}
          {c.src && <span className="pointer-events-none absolute left-2 top-2 rounded bg-[#0c0a09]/70 px-1.5 py-0.5 font-mono text-[10.5px] tabular-nums text-[#fafaf9]">{dur && sec >= Math.floor(dur) ? `ended ${Math.round(dur)}s` : `${sec}s`}</span>}
        </div>

        {/* brain */}
        <div className="relative h-[212px] w-[480px] max-w-full shrink-0 overflow-hidden rounded-md border border-line bg-[#fafaf9]">
          {res ? <Brain res={res} sec={sec} /> : (
            <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
              {c.status === 'running' ? <><Spinner size={16} /><span className="text-[12.5px] text-muted">Predicting cortical response…</span></>
                : c.status === 'pending' ? (
                  <>
                    <span className="flex items-center gap-2 text-[12.5px] font-medium text-ink"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#a16207]" />Brain reaction pending</span>
                    <span className="max-w-[300px] text-[11.5px] leading-snug text-muted">TRIBE v2 output for this sample is still being computed on the GPU. The video keeps playing in sync; this fills in on its own.</span>
                    <button type="button" onClick={onRetry} className="mt-0.5 inline-flex items-center gap-1.5 rounded border border-line bg-[#ffffff] px-2 py-1 text-[11.5px] text-muted hover:text-ink"><RefreshCw size={11} /> Check again</button>
                  </>
                ) : c.status === 'error' ? <span className="text-[12px] leading-snug text-[#b91c1c]">{c.err}</span>
                : <span className="text-[12px] text-faint">{c.src ? 'Press “Analyse cuts” to predict the brain reaction' : 'The reacting brain appears here'}</span>}
            </div>
          )}
        </div>

        {/* live readout + synced timeline */}
        <div className="flex min-w-[320px] flex-1 flex-col">
          {res ? (
            <>
              <div className="flex items-baseline gap-2 text-[13.5px] leading-5">
                <span className="label">Now</span>
                <span className="font-mono text-[13px] font-semibold tabular-nums text-ink">{sec}s</span>
                {nowParts(res, sec).map((p, i) => <span key={i} className="font-medium" style={{ color: p.color ?? '#78716c' }}><span className="mr-2 text-faint">·</span>{p.text}</span>)}
              </div>
              <div className="mt-2 grid grid-cols-5 gap-2" title="z-score: relative to this region’s own average across this cut">
                {Object.entries(res.regions).map(([k, v]) => {
                  const m = meta(k), z = sec < res.seconds ? v[sec] ?? 0 : 0, w = clamp(Math.abs(z) / 2.6, 0, 1) * 50
                  return (
                    <div key={k}>
                      <div className="flex items-baseline justify-between text-[11px]"><span className="truncate text-muted">{m.name}</span><span className="font-mono tabular-nums text-ink">{sec < res.seconds ? signed(z, 1) : '—'}</span></div>
                      <div className="relative mt-1 h-1.5 rounded-full bg-[#f5f5f4]">
                        <span className="absolute inset-y-0 rounded-full transition-all duration-500" style={{ background: m.color, opacity: z >= 0 ? 1 : 0.45, width: `${w}%`, left: z >= 0 ? '50%' : `${50 - w}%` }} />
                        <span className="absolute inset-y-[-2px] left-1/2 w-px bg-[#d6d3d1]" />
                      </div>
                    </div>
                  )
                })}
              </div>
              <div className="mt-3 flex items-baseline justify-between"><span className="label">Overall response</span><span className="text-[10.5px] text-faint"><span className="text-[#15803d]">▲</span> peak <span className="ml-1.5 text-[#b91c1c]">▼</span> dip · drag to scrub</span></div>
              <Scrub clock={clock} secs={res.seconds} className="mt-1 min-h-[76px] flex-1 rounded border border-line bg-[#fafaf9]">
                <Curve data={res.overall} total={clock.total} color="#1d4ed8" peaks={res.peaks} dips={res.dips} sec={sec} />
              </Scrub>
              <Axis total={clock.total} />
            </>
          ) : (
            <>
              <div className="flex items-baseline gap-2 text-[13.5px] leading-5"><span className="label">Now</span><span className="font-mono text-[13px] font-semibold tabular-nums text-ink">{sec}s</span><span className="text-faint">· waiting for the prediction</span></div>
              <Scrub clock={clock} secs={dur ?? clock.total} className="mt-2 flex-1 rounded border border-dashed border-[#d6d3d1] bg-[#fafaf9]">
                <span className="absolute inset-0 flex items-center justify-center text-[11.5px] text-faint">{c.status === 'pending' ? 'Timeline fills in when TRIBE v2 output lands' : 'Response timeline'}</span>
              </Scrub>
              <Axis total={clock.total} />
            </>
          )}
        </div>
      </div>
    </section>
  )
}

/* ───────────────────────── the reacting brain ───────────────────────── */

function Brain({ res, sec }: { res: Result; sec: number }) {
  const ended = sec >= res.seconds
  const i = Math.min(sec, res.seconds - 1)
  // Real per-second TRIBE v2 frames when the model returned them; a failed frame is "" and holds the previous good one.
  const frames = res.brain_frames?.some(Boolean) ? res.brain_frames : null
  const overall = res.overall[i] ?? 0
  const g = ended ? 0.15 : clamp((overall + 2) / 4, 0, 1)
  if (frames) {
    let show = Math.min(i, frames.length - 1)
    while (show > 0 && !frames[show]) show--
    if (!frames[show]) show = frames.findIndex(Boolean)
    return (
      <>
        {frames.map((f, k) => f && (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={k} src={png(f)} alt="" className="absolute inset-0 h-full w-full object-contain scale-[1.06] transition-opacity duration-500" style={{ opacity: k === show ? (ended ? 0.3 : 1) : 0 }} />
        ))}
        <span className="pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 rounded bg-[#fafaf9]/85 px-1.5 text-center font-mono text-[13px] font-semibold tabular-nums text-ink">{ended ? 'ended' : signed(overall)}</span>
        <Caption>{ended ? `cut ended at ${res.seconds}s` : `TRIBE v2 predicted response · frame ${show}s${show !== i ? ' (held)' : ''}`}</Caption>
      </>
    )
  }
  if (!res.brain_png) return <div className="flex h-full items-center justify-center text-[12px] text-faint">No brain map returned for this cut</div>
  const ease = 'all .55s cubic-bezier(.3,0,.2,1)'
  return (
    <>
      <svg viewBox="20 24 650 262" className="h-full w-full" role="img" aria-label="Predicted cortical response, left and right hemisphere">
        <g style={{ transformBox: 'fill-box', transformOrigin: 'center', transform: `scale(${0.965 + 0.05 * g})`, transition: ease }}>
          <image href={png(res.brain_png)} width={690} height={318}
            style={{ opacity: 0.5 + 0.5 * g, filter: `saturate(${0.5 + 0.75 * g}) drop-shadow(0 0 ${2 + 16 * g}px rgba(${HOT},${0.08 + 0.55 * g}))`, transition: ease }} />
          {Object.entries(res.regions).map(([k, v]) => {
            const m = meta(k), z = ended ? -2 : clamp(v[i] ?? 0, -2, 2), a = (z + 2) / 4
            return (
              <g key={k}>
                {m.at.map(([x, y], n) => (
                  <g key={n}>
                    {z > 1 && <circle cx={x} cy={y} r={12} fill="none" stroke={m.color} strokeWidth={2} className="ping-soft" style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />}
                    <circle cx={x} cy={y} r={5 + 13 * a} fill={m.color} fillOpacity={0.1 + 0.72 * a} stroke="#ffffff" strokeWidth={1.5} strokeOpacity={0.9} style={{ transition: 'r .55s cubic-bezier(.3,0,.2,1), fill-opacity .55s' }} />
                    <circle cx={x} cy={y} r={2.2} fill="#ffffff" />
                  </g>
                ))}
                {m.labels.map(([x, y], n) => (
                  <text key={n} x={x} y={y} textAnchor="middle" fontSize={16.5} fontWeight={600} fill={m.color} stroke="#fafaf9" strokeWidth={4.5} strokeLinejoin="round" paintOrder="stroke" style={{ opacity: 0.55 + 0.45 * a, transition: 'opacity .55s' }}>{m.name}</text>
                ))}
              </g>
            )
          })}
        </g>
        <text x={166} y={44} textAnchor="middle" fontSize={12.5} letterSpacing={1} fill="#a8a29e" fontFamily="ui-monospace, monospace">LEFT</text>
        <text x={524} y={44} textAnchor="middle" fontSize={12.5} letterSpacing={1} fill="#a8a29e" fontFamily="ui-monospace, monospace">RIGHT</text>
        <text x={345} y={72} textAnchor="middle" fontSize={12.5} letterSpacing={1} fill="#a8a29e" fontFamily="ui-monospace, monospace">OVERALL</text>
        <text x={345} y={102} textAnchor="middle" fontSize={25} fontWeight={600} fill={ended ? '#a8a29e' : '#1c1917'} fontFamily="ui-monospace, monospace">{ended ? 'ended' : signed(overall)}</text>
      </svg>
      <Caption>region activity from TRIBE v2 (average map shown)</Caption>
    </>
  )
}
const Caption = ({ children }: { children: ReactNode }) => <span className="pointer-events-none absolute inset-x-0 bottom-1 text-center font-mono text-[9.5px] uppercase tracking-[.06em] text-faint">{children}</span>

/* ───────────────────────── charts (all share the clock's x scale and the --p playhead) ───────────────────────── */

function Scrub({ clock, secs, className, children }: { clock: Clock; secs: number; className?: string; children: ReactNode }) {
  const on = (e: PointerEvent<HTMLDivElement>) => {
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId)
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const r = e.currentTarget.getBoundingClientRect()
    clock.seek(((e.clientX - r.left) / r.width) * clock.total)
  }
  const end = (secs / clock.total) * 100
  return (
    <div onPointerDown={on} onPointerMove={on} className={cx('relative cursor-ew-resize touch-none select-none overflow-hidden', className)}>
      {end < 99.5 && (
        <div className="absolute inset-y-0 right-0 border-l border-dashed border-[#d6d3d1]" style={{ left: `${end}%`, background: 'repeating-linear-gradient(135deg, transparent 0 5px, rgba(28,25,23,.04) 5px 6px)' }}>
          <span className="absolute left-1.5 top-1 whitespace-nowrap font-mono text-[9.5px] text-faint">ends {Math.round(secs)}s</span>
        </div>
      )}
      {children}
      <div className="pointer-events-none absolute inset-y-0 z-10 w-px bg-ink" style={{ left: 'calc(var(--p, 0) * 100%)' }} />
    </div>
  )
}

function Axis({ total, pad = '' }: { total: number; pad?: string }) {
  const step = total > 40 ? 10 : 5
  return (
    <div className={cx('relative mt-0.5 h-3.5', pad)}>
      {Array.from({ length: Math.floor(total / step) + 1 }, (_, i) => i * step).map((s) => (
        <span key={s} className="absolute font-mono text-[9.5px] tabular-nums text-faint" style={{ left: `${(s / total) * 100}%`, transform: s === 0 ? undefined : s >= total ? 'translateX(-100%)' : 'translateX(-50%)' }}>{s}s</span>
      ))}
    </div>
  )
}

/** One series. Second i covers [i, i+1), so its point sits at i + 0.5 on a 0..total axis. */
function Curve({ data, total, color, peaks = [], dips = [], sec, dom = 2 }: { data: number[]; total: number; color: string; peaks?: number[]; dips?: number[]; sec?: number; dom?: number }) {
  const n = data.length
  if (!n) return null
  const y = (v: number) => 50 - clamp(v / dom, -1, 1) * 40
  const pts = data.map((v, i) => `${i + 0.5},${y(v).toFixed(1)}`)
  const mark = (i: number, up: boolean) => (
    <span key={(up ? 'p' : 'd') + i} className={cx('absolute -translate-x-1/2 text-[9px] leading-none', up ? 'text-[#15803d]' : 'text-[#b91c1c]')}
      style={{ left: `${((i + 0.5) / n) * 100}%`, top: `calc(${y(data[i] ?? 0)}% ${up ? '- 13px' : '+ 5px'})` }}>{up ? '▲' : '▼'}</span>
  )
  return (
    <div className="absolute inset-y-0 left-0" style={{ width: `${(n / total) * 100}%` }}>
      <svg viewBox={`0 0 ${n} 100`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <line x1={0} x2={n} y1={50} y2={50} stroke="#1c1917" strokeOpacity={0.12} strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
        <path d={`M0.5,50L${pts.join('L')}L${n - 0.5},50Z`} fill={color} fillOpacity={0.09} />
        <polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {peaks.filter((i) => i < n).map((i) => mark(i, true))}
      {dips.filter((i) => i < n).map((i) => mark(i, false))}
      {sec !== undefined && sec < n && (
        <span className="absolute z-20 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-[#ffffff] transition-all duration-300" style={{ background: color, left: `${((sec + 0.5) / n) * 100}%`, top: `${y(data[sec])}%` }} />
      )}
    </div>
  )
}

function Detail({ c, res, clock }: { c: Cut; res: Result; clock: Clock }) {
  const { sec, total } = clock
  const regions = Object.entries(res.regions)
  const dom = Math.max(2, ...regions.flatMap(([, v]) => v.map(Math.abs)))
  const L = 'w-[76px] shrink-0'
  return (
    <section className="rounded-lg border border-line bg-[#ffffff] p-4">
      <div className="mb-3 flex items-center gap-2">
        <span className="kbd !h-5 !min-w-5 !text-[11px] !font-semibold !text-ink">{c.key}</span>
        <span className="text-[13px] font-medium text-ink">Region breakdown</span>
        <span className="truncate font-mono text-[11px] text-faint">{c.name}</span>
      </div>

      <div className="label mb-1.5">By region · z-score per second</div>
      <div className="space-y-1">
        {regions.map(([k, v]) => {
          const m = meta(k)
          return (
            <div key={k} className="flex items-center gap-2">
              <span className={cx(L, 'flex items-center gap-1.5 truncate text-[11.5px] text-muted')} title={k}><span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: m.color }} />{m.name}</span>
              <Scrub clock={clock} secs={res.seconds} className="h-9 flex-1 rounded-sm bg-[#fafaf9]"><Curve data={v} total={total} color={m.color} sec={sec} dom={dom} /></Scrub>
              <span className="w-9 shrink-0 text-right font-mono text-[11px] tabular-nums text-ink">{sec < res.seconds ? signed(v[sec] ?? 0, 1) : '—'}</span>
            </div>
          )
        })}
      </div>

      <div className="mb-1.5 mt-4 flex items-baseline justify-between">
        <span className="label">Region × second</span>
        <span className="flex items-center gap-1 text-[10.5px] text-faint">below average{[-2, -1, 0, 1, 2].map((z) => <span key={z} className="h-2.5 w-3.5 rounded-[1px]" style={{ background: heat(z) }} />)}above</span>
      </div>
      <div className="flex gap-2">
        <div className={cx(L, 'space-y-[2px]')}>{regions.map(([k]) => <div key={k} className="h-[18px] truncate text-[11.5px] leading-[18px] text-muted">{meta(k).name}</div>)}</div>
        <Scrub clock={clock} secs={res.seconds} className="flex-1">
          <div className="space-y-[2px]" style={{ width: `${(res.seconds / total) * 100}%` }}>
            {regions.map(([k, v]) => (
              <div key={k} className="grid h-[18px] gap-[1px]" style={{ gridTemplateColumns: `repeat(${res.seconds}, minmax(0,1fr))` }}>
                {Array.from({ length: res.seconds }, (_, i) => <span key={i} title={`${meta(k).name} · ${i}s · ${signed(v[i] ?? 0)} z`} className="rounded-[1px]" style={{ background: heat(v[i] ?? 0), boxShadow: i === sec ? 'inset 0 0 0 1px #1c1917' : undefined }} />)}
              </div>
            ))}
          </div>
        </Scrub>
        <span className="w-9 shrink-0" />
      </div>
      <div className="flex gap-2"><span className={L} /><div className="flex-1"><Axis total={total} /></div><span className="w-9 shrink-0" /></div>

      <div className="label mb-1.5 mt-4">Reading</div>
      <ul className="space-y-1 text-[12.5px] leading-snug text-muted">
        {res.reading.map((r, i) => <li key={i} className="flex gap-2"><span className="text-faint">—</span><span>{r}</span></li>)}
        {c.sample && <li className="flex gap-2 text-faint"><span>—</span><span>Precomputed with TRIBE v2 on a Modal L40S GPU; uploads are analysed live (about 4 minutes per 20 s clip).</span></li>}
      </ul>
    </section>
  )
}
