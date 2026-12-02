'use client'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { motion } from 'motion/react'
import { Plus, ArrowRight, Network, Users, Sparkles, Gavel, Map, FlaskConical, Trash2 } from 'lucide-react'
import { MARKET_FIELDS, type Studio } from '@/lib/types'
import { deleteStudio, importStudio, newStudio, saveStudio, useStudios } from '@/lib/store'
import { Button, Chip, LinkButton, ProductThumb, Wordmark, btn, cx, fmtPrice } from '@/components/ui'

export function Home() {
  const studios = useStudios()
  const router = useRouter()
  const create = () => {
    const s = newStudio()
    saveStudio(s)
    router.push(`/studio/${s.id}`)
  }
  const loadSample = async () => {
    const data = await fetch('/samples/nenapu-studio.json').then((r) => r.json())
    router.push(`/studio/${importStudio(data).id}?mock=1`)
  }
  const importJson = async (f?: File) => {
    if (!f) return
    try {
      const data = JSON.parse(await f.text())
      if (!data?.product || !data?.market) throw new Error('needs {product, market}')
      router.push(`/studio/${importStudio(data).id}`)
    } catch (e) {
      alert(`Couldn’t import: ${(e as Error).message}`)
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-6 pb-24">
      <nav className="flex h-16 items-center justify-between">
        <Wordmark />
        <div className="flex items-center gap-1">
          <LinkButton href="/backtest" variant="ghost" size="sm"><FlaskConical size={14} /> Backtest lab</LinkButton>
          <Button size="sm" onClick={create}><Plus size={14} /> New studio</Button>
        </div>
      </nav>

      <Hero onCreate={create} onSample={loadSample} />

      <section className="mt-10">
        <div className="mb-4 flex items-end justify-between">
          <div className="order-2 flex gap-2">
            <Button size="sm" variant="secondary" onClick={loadSample}>Load sample brand</Button>
            <label className={btn('ghost', 'sm', 'cursor-pointer')}>Import studio JSON<input type="file" accept="application/json,.json" hidden onChange={(e) => importJson(e.target.files?.[0])} /></label>
          </div>
          <div>
            <h2 className="text-[14px] font-medium text-zinc-200">Studios</h2>
            <p className="mt-1 text-[13px] text-faint">One studio per product. Stored in this browser.</p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {!studios && [0, 1, 2].map((i) => <div key={i} className="shimmer h-[236px] rounded-lg" />)}
          {studios?.map((s, i) => <StudioCard key={s.id} s={s} i={i} />)}
          {studios && (
            <motion.button
              type="button"
              onClick={create}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: (studios.length + 1) * 0.05 }}
              className="group flex h-[236px] flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-white/15 text-muted transition hover:border-white/30 hover:bg-zinc-950/60 hover:text-ink"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-md bg-white/[0.04] transition group-hover:scale-110 group-hover:bg-zinc-100 group-hover:text-zinc-950"><Plus size={18} /></span>
              <span className="text-[14px] font-medium">New studio</span>
              <span className="text-[12px] text-faint">Describe a product and its market</span>
            </motion.button>
          )}
        </div>
      </section>

      <Steps />
    </div>
  )
}

function Hero({ onCreate, onSample }: { onCreate: () => void; onSample: () => void }) {
  return (
    <section className="grid grid-cols-1 items-center gap-14 py-20 lg:grid-cols-[1.05fr_1fr]">
      <div>
        <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-zinc-500">Decision lab · simulated market</div>
        <h1 className="mt-5 text-[64px] font-semibold leading-none tracking-[-0.045em] text-ink">agora</h1>
        <p className="mt-6 max-w-lg text-[19px] leading-relaxed text-muted">
          Test a business decision on a simulated market before you make it. Research agents gather cited evidence, build buyer mindsets, and run 2,000 futures for every option.
        </p>
        <div className="mt-9 flex gap-3">
          <Button size="lg" onClick={onCreate}>Start a studio <ArrowRight size={16} /></Button>
          <Button size="lg" variant="secondary" onClick={onSample}>Load sample brand</Button>
        </div>
        <Link href="/studio/demo?mock=1" className="mt-5 inline-block font-mono text-[12px] text-accent hover:underline">Or open the live demo →</Link>
      </div>
      <div className="hidden overflow-hidden rounded-2xl border border-line bg-[#ffffff] p-2 lg:block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/art/northside-lifestyle.jpg" alt="Northside cold brew" className="aspect-[4/3] w-full rounded-xl object-cover" />
      </div>
    </section>
  )
}

const STEPS = [
  { img: '/art/illo-swarm.jpg', t: 'Research swarm', d: 'Parallel agents search the web, read sources and clip only quotes they can verify.' },
  { img: '/art/illo-society.jpg', t: 'Buyer mindsets', d: 'Evidence becomes a crowd of cited buyer segments: price-sensitive, loyal, curious.' },
  { img: '/art/illo-multiverse.jpg', t: '2,000 futures', d: 'Every option runs through thousands of simulated weeks so you see the spread, not a guess.' },
  { img: '/art/illo-brain.jpg', t: 'A clear verdict', d: 'One recommendation, its risk, and the evidence behind it. Then backtest against reality.' }
]
function Steps() {
  return (
    <section className="mt-28">
      <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-zinc-500">How it works</div>
      <h2 className="mt-3 text-[28px] font-semibold tracking-[-0.03em] text-ink">Four steps, one decision.</h2>
      <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((s, i) => (
          <div key={s.t} className="rounded-xl border border-line bg-[#ffffff] p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.img} alt="" className="aspect-square w-full rounded-lg object-cover" />
            <div className="px-2 pb-2 pt-4">
              <div className="font-mono text-[11px] text-zinc-500">0{i + 1}</div>
              <div className="mt-1 text-[15px] font-semibold text-ink">{s.t}</div>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{s.d}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

const NODES = [
  { a: 20, r: 0.42, c: '#1d4ed8', l: 'VOICE' }, { a: 70, r: 0.7, c: '#1d4ed8', l: 'REDDIT' }, { a: 115, r: 0.5, c: '#a16207', l: 'PRICING' },
  { a: 160, r: 0.82, c: '#1d4ed8', l: 'MARKET' }, { a: 205, r: 0.36, c: '#b91c1c', l: 'ANALOGS' }, { a: 250, r: 0.64, c: '#15803d', l: 'SCIENCE' },
  { a: 295, r: 0.86, c: '#a16207', l: 'MENUS' }, { a: 335, r: 0.58, c: '#1d4ed8', l: 'Q-COMM' }
]
const rd = (n: number) => Math.round(n * 100) / 100
function Radar() {
  const R = 190, C = 210
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[420px]" aria-hidden>
      <svg viewBox="0 0 420 420" className="h-full w-full">
        <defs>
          <radialGradient id="rg"><stop offset="0" stopColor="#1d4ed8" stopOpacity=".12" /><stop offset="1" stopColor="#1d4ed8" stopOpacity="0" /></radialGradient>
          <linearGradient id="sw" x1="0" x2="1"><stop offset="0" stopColor="#1d4ed8" stopOpacity="0" /><stop offset="1" stopColor="#1d4ed8" stopOpacity=".35" /></linearGradient>
        </defs>
        <circle cx={C} cy={C} r={R} fill="url(#rg)" />
        {[0.25, 0.5, 0.75, 1].map((k) => <circle key={k} cx={C} cy={C} r={R * k} fill="none" stroke="rgba(28,25,23,.08)" strokeDasharray={k === 1 ? '' : '2 4'} />)}
        {[0, 45, 90, 135].map((a) => <line key={a} x1={rd(C - R * Math.cos((a * Math.PI) / 180))} y1={rd(C - R * Math.sin((a * Math.PI) / 180))} x2={rd(C + R * Math.cos((a * Math.PI) / 180))} y2={rd(C + R * Math.sin((a * Math.PI) / 180))} stroke="rgba(28,25,23,.05)" />)}
        <g className="sweep" style={{ transformOrigin: `${C}px ${C}px`, opacity: 0.5 }}>
          <path d={`M${C} ${C} L${C + R} ${C} A${R} ${R} 0 0 0 ${rd(C + R * Math.cos(-0.6))} ${rd(C + R * Math.sin(-0.6))} Z`} fill="url(#sw)" />
          <line x1={C} y1={C} x2={C + R} y2={C} stroke="#1d4ed8" strokeOpacity=".8" />
        </g>
        {NODES.map((n, i) => {
          const x = rd(C + R * n.r * Math.cos((n.a * Math.PI) / 180)), y = rd(C + R * n.r * Math.sin((n.a * Math.PI) / 180))
          return (
            <g key={i}>
              <line x1={C} y1={C} x2={x} y2={y} stroke={n.c} strokeOpacity=".25" strokeDasharray="3 4" className="edge-live" />
              <circle cx={x} cy={y} r={3.5} fill={n.c} />
              <circle cx={x} cy={y} r={3} fill="none" stroke={n.c} className="blip" style={{ animationDelay: `${i * 0.35}s` }} />
              <text x={x + 7} y={y + 3} fontSize={9} fill={n.c} className="font-mono" opacity=".85">{n.l}</text>
            </g>
          )
        })}
        <circle cx={C} cy={C} r={7} fill="#ffffff" stroke="#1d4ed8" strokeWidth={1.5} />
        <circle cx={C} cy={C} r={2.5} fill="#1d4ed8" />
        <text x={C} y={C + 22} fontSize={9} textAnchor="middle" fill="#1d4ed8" className="font-mono">MANAGER</text>
      </svg>
      <div className="absolute bottom-0 left-0 right-0 flex justify-between font-mono text-[10px] text-zinc-600"><span>SWARM · 8 LANES</span><span>VERIFY ≥ 0.9</span></div>
    </div>
  )
}

function StudioCard({ s, i }: { s: Studio; i: number }) {
  const filled = MARKET_FIELDS.filter((f) => String(s.market[f.key].value ?? '').trim()).length
  const last = s.runs[0]
  const pct = filled / MARKET_FIELDS.length
  const href = `/studio/${s.id}${s.id === 'demo' ? '?mock=1' : ''}`
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="group relative">
      <Link href={href} className="glass flex h-[236px] flex-col rounded-lg p-4 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_24px_48px_-24px_rgba(10,10,11,.35)]">
        <div className="flex items-start gap-3">
          <ProductThumb src={s.product.images?.[0]} name={s.product.name || 'cup'} size={52} className="ring-1 ring-white/10" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15px] font-semibold">{s.product.name || 'Untitled product'}</div>
            <div className="truncate text-[12px] text-muted">{s.product.category || 'No category yet'}</div>
          </div>
          <Ring pct={pct} />
        </div>
        {s.product.skus?.length ? (
          <div className="mt-3 flex gap-1.5 overflow-hidden">
            {s.product.skus.slice(0, 3).map((k) => (
              <span key={k.id} className="flex min-w-0 items-center gap-1.5 rounded-[4px] border border-white/[0.08] bg-white/[0.02] p-0.5 pr-2">
                <ProductThumb src={k.image} name={k.name} size={26} />
                <span className="min-w-0"><span className="block truncate text-[10.5px] text-zinc-300">{k.name}</span><span className="block font-mono text-[10px] text-amber-200">{fmtPrice(k)}</span></span>
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-3 line-clamp-2 text-[12.5px] leading-relaxed text-muted">{s.product.description || 'Add a product card and define your market to start testing decisions.'}</p>
        )}
        <Spark runs={s.runs} />
        <div className="mt-auto">
          {last?.verdict ? (
            <div className="line-clamp-1 rounded-md bg-emerald-500/10 px-3 py-1.5 text-[12px] text-emerald-200 ring-1 ring-inset ring-emerald-400/25">✓ {last.verdict.headline}</div>
          ) : last ? (
            <div className="line-clamp-1 rounded-md bg-white/[0.03] px-3 py-1.5 text-[12px] text-muted">Last: {last.decision.question}</div>
          ) : null}
          <div className="mt-3 flex items-center gap-2 text-[11.5px] text-muted">
            <Chip className="capitalize">{s.product.stage}</Chip>
            <span>{filled}/{MARKET_FIELDS.length} market fields</span>
            <span>·</span>
            <span>{s.runs.length} run{s.runs.length === 1 ? '' : 's'}</span>
            <ArrowRight size={14} className="ml-auto text-ink opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
          </div>
        </div>
      </Link>
      {s.id !== 'demo' && (
        <button type="button" aria-label="Delete studio" onClick={() => confirm('Delete this studio from this browser?') && deleteStudio(s.id)} className={cx('absolute right-3 top-14 rounded-full p-1.5 text-faint opacity-0 transition hover:bg-rose-500/10 hover:text-rose-400 group-hover:opacity-100')}>
          <Trash2 size={13} />
        </button>
      )}
    </motion.div>
  )
}

function Ring({ pct }: { pct: number }) {
  const r = 14
  const c = 2 * Math.PI * r
  return (
    <svg width="36" height="36" viewBox="0 0 36 36" className="shrink-0 -rotate-90" aria-label={`${Math.round(pct * 100)}% of market defined`}>
      <circle cx="18" cy="18" r={r} fill="none" stroke="rgba(28,25,23,.08)" strokeWidth="3" />
      <circle cx="18" cy="18" r={r} fill="none" stroke={pct === 1 ? '#10b981' : '#0ea5e9'} strokeWidth="3" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} />
    </svg>
  )
}

function Spark({ runs }: { runs: Studio['runs'] }) {
  const v = [...runs].reverse().map((r) => r.evidence.length)
  if (v.length < 1) return <div className="mt-2 h-6 font-mono text-[10px] leading-6 text-zinc-700">no runs yet</div>
  const pts = v.length === 1 ? [v[0], v[0]] : v
  const max = Math.max(1, ...pts)
  const d = pts.map((n, i) => `${(i / (pts.length - 1)) * 100},${22 - (n / max) * 18}`).join(' ')
  return (
    <div className="mt-2 flex items-center gap-2">
      <svg viewBox="0 0 100 24" preserveAspectRatio="none" className="h-6 flex-1"><polyline points={d} fill="none" stroke="#1d4ed8" strokeWidth="1.5" vectorEffect="non-scaling-stroke" /><polygon points={`0,24 ${d} 100,24`} fill="#1d4ed8" opacity=".1" /></svg>
      <span className="font-mono text-[10px] text-zinc-500">{v[v.length - 1]} clips</span>
    </div>
  )
}
