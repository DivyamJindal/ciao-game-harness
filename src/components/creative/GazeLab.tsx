'use client'
import { serviceHeaders } from '@/lib/byok'
import { useEffect, useState } from 'react'
import { ImagePlus, RefreshCw } from 'lucide-react'
import { Spinner, cx } from '@/components/ui'
import { clamp, fetchJson, png } from './util'

export const GAZE_CAVEAT = 'Predicted gaze (DeepGaze IIE) — where eyes are likely to land, not preference.'

type Gaze = { heatmap_png: string; top_points: { x: number; y: number; p?: number }[]; regions: { name: string; share: number }[]; entropy: number; focus: number }
type Item = { id: string; name: string; src: string; json?: string; status: 'loading' | 'pending' | 'running' | 'done' | 'error' | 'unconfigured'; data?: Gaze; err?: string }

const SAMPLES: Item[] = [
  { id: 'poster', name: 'Poster ad', src: '/samples/poster-ad.jpg', json: '/samples/gaze-poster.json', status: 'loading' },
  { id: 'banner', name: 'Quick-commerce banner', src: '/samples/qcommerce-banner.jpg', json: '/samples/gaze-banner.json', status: 'loading' }
]
const valid = (j: Gaze | null): j is Gaze => !!j && typeof j.heatmap_png === 'string' && Array.isArray(j.top_points)

export function GazeLab() {
  const [items, setItems] = useState<Item[]>(SAMPLES)
  const [sel, setSel] = useState('poster')
  const [show, setShow] = useState(true)
  const [path, setPath] = useState(true)
  const [opacity, setOpacity] = useState(0.85)
  const set = (id: string, patch: Partial<Item>) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x)))
  const load = (it: Item) => it.json && fetchJson<Gaze>(it.json).then((j) => set(it.id, valid(j) ? { status: 'done', data: j } : { status: 'pending' }))

  // Sample predictions are precomputed files that may land later: check now, then keep checking while any is missing.
  const waiting = items.some((x) => x.json && x.status !== 'done')
  useEffect(() => {
    if (!waiting) return
    const check = () => items.forEach((x) => x.status !== 'done' && load(x))
    check()
    const i = setInterval(check, 15000)
    return () => clearInterval(i)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting])

  const upload = async (f?: File) => {
    if (!f) return
    const id = crypto.randomUUID()
    setItems((xs) => [...xs, { id, name: f.name, src: URL.createObjectURL(f), status: 'running' }])
    setSel(id)
    const fd = new FormData()
    fd.append('file', f)
    try {
      const r = await fetch('/api/gaze', { method: 'POST', body: fd, headers: serviceHeaders() })
      const j = await r.json().catch(() => null)
      if (r.status === 503) set(id, { status: 'unconfigured' })
      else if (!r.ok) set(id, { status: 'error', err: j?.error || `HTTP ${r.status}` })
      else if (valid(j)) set(id, { status: 'done', data: j })
      else set(id, { status: 'error', err: 'Unexpected response from the gaze service' })
    } catch (e) {
      set(id, { status: 'error', err: String((e as Error).message || e) })
    }
  }

  const it = items.find((x) => x.id === sel) ?? items[0]
  const d = it.data
  const pts = d?.top_points.slice(0, 5) ?? []
  const p0 = pts[0]?.p // density is optional in the service output; without it we only show order
  const shares = d ? [...d.regions].sort((a, b) => b.share - a.share) : []
  const pct = shares.some((r) => r.share > 1) ? 1 : 100 // ponytail: accepts shares as 0..1 or as percentages

  return (
    <div>
      <p className="text-[13px] text-muted">Where a first glance is likely to land on a static ad. Pick a sample or drop your own image.</p>
      <div className="mt-3 flex flex-wrap gap-3">
        {/* picker */}
        <div className="flex w-[168px] shrink-0 flex-col gap-2">
          {items.map((x) => (
            <button key={x.id} type="button" onClick={() => setSel(x.id)} className={cx('overflow-hidden rounded-lg border bg-[#ffffff] text-left transition', x.id === it.id ? 'border-accent ring-2 ring-[#1d4ed8]/15' : 'border-line hover:border-[#d6d3d1]')}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={x.src} alt="" className="h-[84px] w-full object-cover" />
              <div className="px-2.5 py-1.5">
                <div className="truncate text-[12px] font-medium text-ink">{x.name}</div>
                <div className={cx('font-mono text-[10px] uppercase tracking-[.05em]', x.status === 'done' ? 'text-[#15803d]' : x.status === 'error' ? 'text-[#b91c1c]' : 'text-[#a16207]')}>
                  {x.status === 'done' ? 'predicted' : x.status === 'running' ? 'predicting…' : x.status === 'loading' ? 'checking…' : x.status === 'error' ? 'failed' : x.status === 'unconfigured' ? 'service off' : 'pending'}
                </div>
              </div>
            </button>
          ))}
          <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); upload(e.dataTransfer.files[0]) }}
            className="flex h-[84px] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-[#d6d3d1] bg-[#fafaf9] text-[12px] text-muted transition hover:border-accent hover:text-ink">
            <ImagePlus size={16} /> Upload an image
            <span className="text-[10.5px] text-faint">JPG or PNG · max 8 MB</span>
            <input type="file" accept="image/*" hidden onChange={(e) => { upload(e.target.files?.[0]); e.target.value = '' }} />
          </label>
        </div>

        {/* stage */}
        <div className="flex min-w-[320px] flex-1 flex-col rounded-lg border border-line bg-[#ffffff] p-3">
          <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-muted">
            <span className="text-[13px] font-medium text-ink">{it.name}</span>
            <span className="flex-1" />
            <label className="flex cursor-pointer items-center gap-1.5"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} disabled={!d} className="accent-[#1d4ed8]" />Heatmap</label>
            <label className="flex items-center gap-1.5">Opacity<input type="range" min={0.1} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(+e.target.value)} disabled={!d || !show} className="h-1 w-24 accent-[#1d4ed8]" /><span className="w-8 font-mono text-[11px] tabular-nums">{Math.round(opacity * 100)}%</span></label>
            <label className="flex cursor-pointer items-center gap-1.5"><input type="checkbox" checked={path} onChange={(e) => setPath(e.target.checked)} disabled={!d} className="accent-[#1d4ed8]" />Fixations + scan path</label>
          </div>
          <div className="flex flex-1 items-center justify-center rounded-md bg-[#f5f5f4] p-3">
            <div className="relative inline-block overflow-hidden rounded shadow-[0_1px_2px_rgba(28,25,23,.08),0_8px_24px_rgba(28,25,23,.08)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={it.src} alt={it.name} className="block max-h-[540px] w-auto max-w-full" />
              {d && show && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={png(d.heatmap_png)} alt="Predicted gaze heatmap" className="pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-200" style={{ opacity }} />
              )}
              {d && path && pts.length > 0 && (
                <>
                  <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
                    <polyline points={pts.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')} fill="none" stroke="#0c0a09" strokeOpacity={0.55} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                    <polyline points={pts.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')} fill="none" stroke="#ffffff" strokeWidth={1.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="edge-live" />
                  </svg>
                  {pts.map((p, i) => (
                    <span key={i} title={`Predicted fixation ${i + 1} · ${where(p.x, p.y)}`}
                      className={cx('absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[#ffffff] font-mono text-[11px] font-semibold text-[#ffffff] shadow-[0_1px_4px_rgba(0,0,0,.45)]', i === 0 ? 'bg-accent' : 'bg-[#1c1917]')}
                      style={{ left: `${clamp(p.x, 0, 1) * 100}%`, top: `${clamp(p.y, 0, 1) * 100}%` }}>{i + 1}</span>
                  ))}
                </>
              )}
              {!d && (
                <span className="absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-line bg-[#ffffff]/95 px-3 py-1 text-[12px] font-medium text-ink shadow-sm">
                  {it.status === 'running' || it.status === 'loading' ? <Spinner size={12} /> : <span className={cx('h-1.5 w-1.5 rounded-full', it.status === 'error' ? 'bg-[#b91c1c]' : 'animate-pulse bg-[#a16207]')} />}
                  {it.status === 'running' ? 'Predicting gaze…' : it.status === 'loading' ? 'Checking for a prediction…' : it.status === 'error' ? 'Gaze prediction failed' : it.status === 'unconfigured' ? 'Gaze service not configured' : 'Gaze prediction pending'}
                </span>
              )}
            </div>
          </div>
          <p className="mt-2 text-[11.5px] text-faint">{GAZE_CAVEAT}</p>
        </div>

        {/* read-out */}
        <div className="w-[320px] shrink-0 space-y-3">
          {d ? (
            <>
              <div className="rounded-lg border border-line bg-[#ffffff] p-4">
                <div className="label">Focus score</div>
                <FocusGauge v={clamp(d.focus, 0, 1)} />
                <div className="mt-1 text-center text-[11.5px] text-faint">1 − normalised map entropy. Compare between layouts rather than reading it alone.</div>
                <div className="mt-3 flex items-baseline justify-between border-t border-line pt-2.5 text-[12px]"><span className="text-muted" title="Shannon entropy of the predicted gaze map: lower means more concentrated">Map entropy</span><span className="font-mono tabular-nums text-ink">{d.entropy.toFixed(2)}</span></div>
              </div>
              {shares.length > 0 && (
                <div className="rounded-lg border border-line bg-[#ffffff] p-4">
                  <div className="label mb-2">Share of predicted gaze</div>
                  <div className="space-y-2">
                    {shares.map((r) => (
                      <div key={r.name}>
                        <div className="flex items-baseline justify-between text-[12px]"><span className="truncate text-ink">{r.name}</span><span className="font-mono tabular-nums text-muted">{Math.round(r.share * pct)}%</span></div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#f5f5f4]"><div className="h-full rounded-full bg-accent transition-all duration-500" style={{ width: `${clamp(r.share * pct, 0, 100)}%` }} /></div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {pts.length > 0 && (
                <div className="rounded-lg border border-line bg-[#ffffff] p-4">
                  <div className="label mb-2">Likely scan order</div>
                  <div className="space-y-1.5">
                    {pts.map((p, i) => (
                      <div key={i} className="flex items-center gap-2 text-[12px]">
                        <span className={cx('flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-semibold text-[#ffffff]', i === 0 ? 'bg-accent' : 'bg-[#1c1917]')}>{i + 1}</span>
                        <span className="flex-1 text-ink">{where(p.x, p.y)}</span>
                        {p0 && p.p !== undefined ? <div className="h-1 w-24 overflow-hidden rounded-full bg-[#f5f5f4]" title="Density relative to the strongest point"><div className="h-full rounded-full bg-[#1c1917]/60" style={{ width: `${clamp(p.p / p0, 0, 1) * 100}%` }} /></div>
                          : <span className="font-mono text-[10.5px] tabular-nums text-faint">{Math.round(p.x * 100)}% · {Math.round(p.y * 100)}%</span>}
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 text-[11px] text-faint">Strongest predicted fixation first. Order is by predicted density, not a recorded eye path.</div>
                </div>
              )}
            </>
          ) : (
            <div className="rounded-lg border border-dashed border-[#d6d3d1] bg-[#ffffff] p-4">
              <div className="label">{it.status === 'error' ? 'Failed' : it.status === 'unconfigured' ? 'Not configured' : it.status === 'running' ? 'Running' : 'Pending'}</div>
              <div className="mt-1.5 text-[13px] font-medium text-ink">
                {it.status === 'running' ? 'Running DeepGaze IIE on your image…' : it.status === 'error' ? 'The prediction did not come back' : it.status === 'unconfigured' ? 'Live gaze prediction is switched off here' : 'Gaze prediction pending'}
              </div>
              <p className="mt-1 text-[12.5px] leading-snug text-muted">
                {it.status === 'running' ? 'Usually a few seconds; a cold start takes longer.'
                  : it.status === 'error' ? it.err
                  : it.status === 'unconfigured' ? 'The DeepGaze service is not configured on this deployment, so uploads cannot be scored yet. The sample ads use precomputed predictions.'
                  : 'The DeepGaze IIE result for this sample has not been generated yet. The heatmap, fixation order, focus score and region shares appear here as soon as it lands.'}
              </p>
              {it.json && it.status !== 'loading' && <button type="button" onClick={() => load(it)} className="mt-3 inline-flex items-center gap-1.5 rounded border border-line px-2 py-1 text-[11.5px] text-muted hover:text-ink"><RefreshCw size={11} /> Check again</button>}
              <div className="mt-4 space-y-2 border-t border-line pt-3 text-[12px] text-faint">
                {['Heatmap overlay', 'Top-5 fixations + scan path', 'Focus score', 'Share of gaze by region'].map((s) => <div key={s} className="flex items-center gap-2"><span className="h-1.5 w-8 rounded-full bg-[#e7e5e4]" />{s}</div>)}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

const where = (x: number, y: number) => `${y < 0.34 ? 'top' : y < 0.67 ? 'middle' : 'bottom'} ${x < 0.34 ? 'left' : x < 0.67 ? 'centre' : 'right'}`

/** Half-dial, 0 scattered … 1 concentrated. */
function FocusGauge({ v }: { v: number }) {
  const R = 54, len = Math.PI * R
  return (
    <div className="relative mx-auto mt-2 w-[168px]">
      <svg viewBox="0 0 140 78" className="w-full">
        <path d={`M16,70 A${R},${R} 0 0 1 124,70`} fill="none" stroke="#e7e5e4" strokeWidth={9} strokeLinecap="round" />
        <path d={`M16,70 A${R},${R} 0 0 1 124,70`} fill="none" stroke="#1d4ed8" strokeWidth={9} strokeLinecap="round" strokeDasharray={`${len * v} ${len}`} style={{ transition: 'stroke-dasharray .7s cubic-bezier(.3,0,.2,1)' }} />
        <text x={70} y={64} textAnchor="middle" fontSize={24} fontWeight={600} fill="#1c1917" fontFamily="ui-monospace, monospace">{v.toFixed(2)}</text>
      </svg>
      <div className="flex justify-between font-mono text-[9.5px] uppercase tracking-[.05em] text-faint"><span>scattered</span><span>concentrated</span></div>
    </div>
  )
}
