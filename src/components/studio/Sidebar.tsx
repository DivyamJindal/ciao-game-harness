'use client'
import Link from 'next/link'
import { useParams, usePathname, useSearchParams } from 'next/navigation'
import { Clapperboard, FlaskConical, ArrowLeft, Check } from 'lucide-react'
import { useStudio } from '@/lib/store'
import { ProductThumb, cx } from '@/components/ui'

/** Linear-style studio sidebar: one screen per tool, run screens share one mounted run (via ?tab=). */
export function Sidebar() {
  const { id } = useParams<{ id: string }>()
  const path = usePathname()
  const sp = useSearchParams()
  const studio = useStudio(id)
  const mock = sp.get('mock') === '1' || id === 'demo'
  const q = (extra = '') => { const p = new URLSearchParams(extra); if (mock) p.set('mock', '1'); const s = p.toString(); return s ? `?${s}` : '' }
  const runMatch = path.match(/\/run\/([^/]+)/)
  const runId = runMatch?.[1] ?? studio?.runs[0]?.id
  const tab = sp.get('tab') ?? 'swarm'
  const runHref = (t: string) => (runId ? `/studio/${id}/run/${runId}${q(`tab=${t}`)}` : undefined)
  const done = (studio?.runs.length ?? 0) > 0
  const steps: { n: number; label: string; href?: string; active: boolean }[] = [
    { n: 1, label: 'Product', href: `/studio/${id}${q()}#step-1`, active: path === `/studio/${id}` },
    { n: 2, label: 'Market', href: `/studio/${id}${q()}#step-2`, active: false },
    { n: 3, label: 'Decision', href: `/studio/${id}${q()}#step-3`, active: false },
    { n: 4, label: 'Research', href: runHref('swarm'), active: !!runMatch && tab === 'swarm' },
    { n: 5, label: 'Mindsets', href: runHref('mindsets'), active: !!runMatch && tab === 'mindsets' },
    { n: 6, label: 'Simulate', href: runHref('simulate'), active: !!runMatch && tab === 'simulate' },
    { n: 7, label: 'Verdict', href: runHref('decision'), active: !!runMatch && tab === 'decision' }
  ]
  const cur = steps.find((x) => x.active)?.n ?? 0
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-[#fafaf9]/90 backdrop-blur">
      <div className="flex h-14 items-center gap-4 px-6">
        <Link href="/" className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.02em] text-ink"><ArrowLeft size={14} className="text-zinc-500" /> agora</Link>
        <span className="text-zinc-600">/</span>
        <span className="flex min-w-0 items-center gap-2">
          <ProductThumb src={studio?.product.images?.[0]} name={studio?.product.name || 'cup'} size={22} />
          <span className="truncate text-[13px] font-medium text-ink">{studio?.product.name || 'Studio'}</span>
        </span>
        <span className="flex-1" />
        <Link href={`/studio/${id}/creative${q()}`} className={cx('inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px]', path.endsWith('/creative') ? 'bg-[#ffffff] text-ink ring-1 ring-line' : 'text-muted hover:text-ink')}><Clapperboard size={14} /> Creative lab</Link>
        <Link href="/backtest" className="inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] text-muted hover:text-ink"><FlaskConical size={14} /> Backtest</Link>
        {mock && <span className="rounded-full border border-line px-2 py-0.5 font-mono text-[10.5px] uppercase tracking-wider text-zinc-500">mock</span>}
      </div>
      <nav className="flex items-center gap-1 overflow-x-auto px-6 pb-3 no-scrollbar">
        {steps.map((st, i) => {
          const passed = cur > st.n || (st.n <= 3 && done)
          const body = (
            <span className={cx('flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-1 text-[12.5px] transition-colors', st.active ? 'bg-ink text-[#fafaf9]' : st.href ? 'text-muted hover:bg-[#f5f5f4] hover:text-ink' : 'text-zinc-600')}>
              <span className={cx('flex h-4 w-4 items-center justify-center rounded-full font-mono text-[10px]', st.active ? 'bg-[#fafaf9] text-ink' : passed ? 'bg-[#15803d] text-[#ffffff]' : 'border border-zinc-700')}>{passed && !st.active ? <Check size={10} strokeWidth={3} /> : st.n}</span>
              {st.label}
            </span>
          )
          return (
            <span key={st.n} className="flex items-center gap-1">
              {st.href ? <Link href={st.href}>{body}</Link> : <span title="Start a run first" className="cursor-not-allowed">{body}</span>}
              {i < steps.length - 1 && <span className="h-px w-5 bg-zinc-700" />}
            </span>
          )
        })}
      </nav>
    </header>
  )
}

/** Page wrapper: sidebar + screen. (A route layout would be cleaner; kept as a wrapper so typed-route artifacts stay valid.) */
export function StudioShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  )
}
