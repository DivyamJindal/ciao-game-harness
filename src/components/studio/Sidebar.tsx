'use client'
import Link from 'next/link'
import { useParams, usePathname, useSearchParams } from 'next/navigation'
import { LayoutGrid, Radar, Brain, Sparkles, Gavel, Clapperboard, FlaskConical, ArrowLeft } from 'lucide-react'
import { useStudio } from '@/lib/store'
import { AgoraMark, ProductThumb, cx } from '@/components/ui'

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
  const items: { label: string; Icon: typeof Radar; href?: string; active: boolean; key: string }[] = [
    { key: 'o', label: 'Overview', Icon: LayoutGrid, href: `/studio/${id}${q()}`, active: path === `/studio/${id}` },
    { key: 'r', label: 'Research', Icon: Radar, href: runHref('swarm'), active: !!runMatch && tab === 'swarm' },
    { key: 'm', label: 'Mindsets', Icon: Brain, href: runHref('mindsets'), active: !!runMatch && tab === 'mindsets' },
    { key: 's', label: 'Simulate', Icon: Sparkles, href: runHref('simulate'), active: !!runMatch && tab === 'simulate' },
    { key: 'd', label: 'Decision', Icon: Gavel, href: runHref('decision'), active: !!runMatch && tab === 'decision' },
    { key: 'c', label: 'Creative lab', Icon: Clapperboard, href: `/studio/${id}/creative${q()}`, active: path.endsWith('/creative') },
    { key: 'b', label: 'Backtest', Icon: FlaskConical, href: '/backtest', active: false }
  ]
  return (
    <aside className="sticky top-0 flex h-screen w-[208px] shrink-0 flex-col border-r border-white/[0.05] bg-[oklch(0.19_0.024_230)] px-2 py-3">
      <Link href="/" className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100">
        <AgoraMark size={16} /> Agora <ArrowLeft size={12} className="ml-auto text-zinc-600" />
      </Link>
      <div className="mt-3 flex items-center gap-2 px-2">
        <ProductThumb src={studio?.product.images?.[0]} name={studio?.product.name || 'cup'} size={26} />
        <div className="min-w-0">
          <div className="truncate text-[12.5px] font-medium text-zinc-200">{studio?.product.name || 'Studio'}</div>
          <div className="truncate text-[11px] text-zinc-500">{studio?.runs.length ?? 0} runs · {studio?.product.skus?.length ?? 0} models</div>
        </div>
      </div>
      <nav className="mt-4 flex flex-col gap-px">
        {items.map(({ key, label, Icon, href, active }) =>
          href ? (
            <Link key={key} href={href} className={cx('flex h-7 items-center gap-2 rounded-md px-2 text-[13px] transition-colors duration-100', active ? 'bg-white/[0.07] text-zinc-100' : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200')}>
              <Icon size={14} className={active ? 'text-zinc-200' : 'text-zinc-500'} />{label}
            </Link>
          ) : (
            <span key={key} title="Start a run from Overview first" className="flex h-7 cursor-not-allowed items-center gap-2 px-2 text-[13px] text-zinc-600"><Icon size={14} />{label}</span>
          )
        )}
      </nav>
      <div className="mt-auto px-2 text-[11px] leading-relaxed text-zinc-600">
        Keys in a run: <span className="kbd">1</span>–<span className="kbd">5</span> screens · <span className="kbd">L</span> log · <span className="kbd">Esc</span> close
      </div>
    </aside>
  )
}

/** Page wrapper: sidebar + screen. (A route layout would be cleaner; kept as a wrapper so typed-route artifacts stay valid.) */
export function StudioShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  )
}
