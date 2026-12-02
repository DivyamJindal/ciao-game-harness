'use client'
import Link from 'next/link'
import { useState, type ComponentProps, type ReactNode } from 'react'
import {
  MessageSquareQuote, Tags, BarChart3, History, FlaskConical, ShieldCheck, Brain, Users, Sparkles, Loader2, AlertTriangle, User, Search
} from 'lucide-react'
import type { AgentInfo, SourceTag } from '@/lib/types'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

// ---------- buttons ----------
type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'accent'
type BtnSize = 'sm' | 'md' | 'lg'
const BTN_BASE =
  'inline-flex items-center justify-center gap-2 rounded-md font-medium transition-[background,filter,color] duration-150 ease-out select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 focus-visible:ring-offset-0 disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap'
const BTN_V: Record<BtnVariant, string> = {
  primary: 'bg-accent text-zinc-950 font-semibold hover:brightness-110',
  secondary: 'bg-white/[0.05] text-zinc-200 ring-1 ring-inset ring-white/[0.07] hover:bg-white/[0.08]',
  ghost: 'text-muted hover:text-ink hover:bg-white/[0.04]',
  accent: 'bg-accent text-zinc-950 font-semibold hover:brightness-110'
}
const BTN_S: Record<BtnSize, string> = { sm: 'h-7 px-2.5 text-[12px]', md: 'h-8 px-3 text-[13px]', lg: 'h-9 px-4 text-[13.5px]' }
export const btn = (v: BtnVariant = 'primary', s: BtnSize = 'md', extra = '') => cx(BTN_BASE, BTN_V[v], BTN_S[s], extra)

export function Button({ variant = 'primary', size = 'md', className = '', ...p }: ComponentProps<'button'> & { variant?: BtnVariant; size?: BtnSize }) {
  return <button type="button" {...p} className={btn(variant, size, className)} />
}
export function LinkButton({ variant = 'primary', size = 'md', className = '', ...p }: ComponentProps<typeof Link> & { variant?: BtnVariant; size?: BtnSize }) {
  return <Link {...p} className={btn(variant, size, className)} />
}

// ---------- lanes ----------
export type LaneKey = AgentInfo['lane']
export const LANE_META: Record<string, { label: string; color: string; Icon: typeof Search }> = {
  voice: { label: 'Voice of customer', color: '#a597ec', Icon: MessageSquareQuote },
  pricing: { label: 'Price & competitors', color: '#e2b55c', Icon: Tags },
  market: { label: 'Market data', color: '#62b8d4', Icon: BarChart3 },
  analogs: { label: 'Analog cases', color: '#e5788a', Icon: History },
  science: { label: 'Science', color: '#5cc596', Icon: FlaskConical },
  critic: { label: 'Critic', color: '#94a3b8', Icon: ShieldCheck },
  mindsets: { label: 'Mindsets', color: '#8d93e8', Icon: Brain },
  panel: { label: 'Crowd panel', color: '#5cc2b5', Icon: Users }
}
export const laneMeta = (l: string) => LANE_META[l] ?? { label: l, color: '#64748b', Icon: Sparkles }

export function LaneAvatar({ lane, size = 32, working }: { lane: string; size?: number; working?: boolean }) {
  const m = laneMeta(lane)
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center rounded-md" style={{ width: size, height: size, background: `${m.color}14`, color: m.color, boxShadow: `inset 0 0 0 1px ${m.color}2e` }}>
      {working && <span className="ping-soft absolute inset-0 rounded-md" style={{ background: `${m.color}30` }} />}
      <m.Icon size={size * 0.5} strokeWidth={2} />
    </span>
  )
}

export function LaneDot({ lane }: { lane: string }) {
  return <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: laneMeta(lane).color }} />
}

// ---------- chips & pills ----------
export function Chip({ children, className = '', tone = 'neutral', ...p }: ComponentProps<'span'> & { tone?: 'neutral' | 'green' | 'red' | 'amber' | 'sky' | 'violet' }) {
  const t = {
    neutral: 'bg-white/[0.04] text-muted ring-white/[0.06]',
    green: 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/25',
    red: 'bg-rose-500/10 text-rose-300 ring-rose-400/25',
    amber: 'bg-amber-500/10 text-amber-300 ring-amber-400/25',
    sky: 'bg-sky-500/10 text-sky-300 ring-sky-400/25',
    violet: 'bg-violet-500/10 text-violet-300 ring-violet-400/25'
  }[tone]
  return <span {...p} className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset', t, className)}>{children}</span>
}

export function EvidenceChip({ id, onClick }: { id: string; onClick?: (id: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onClick?.(id)}
      className="inline-flex items-center rounded-md bg-emerald-500/10 px-1.5 py-px font-mono text-[10.5px] font-semibold text-emerald-300 ring-1 ring-inset ring-emerald-400/25 transition hover:bg-emerald-500/15"
      title={`Jump to clipping ${id}`}
    >
      {id}
    </button>
  )
}

export function SourceChip({ source, evidence, onEvidence }: { source: SourceTag; evidence?: string[]; onEvidence?: (id: string) => void }) {
  if (source === 'researched')
    return (
      <span className="inline-flex items-center gap-1">
        <Chip tone="green"><Search size={10} /> Researched</Chip>
        {evidence?.map((e) => <EvidenceChip key={e} id={e} onClick={onEvidence} />)}
      </span>
    )
  if (source === 'assumed') return <Chip tone="amber"><AlertTriangle size={10} /> Assumed</Chip>
  return <Chip><User size={10} /> You</Chip>
}

export function StatusPill({ status }: { status: AgentInfo['status'] }) {
  const map: Record<AgentInfo['status'], { label: string; cls: string; dot: string; live?: boolean }> = {
    queued: { label: 'Queued', cls: 'bg-white/[0.04] text-muted', dot: 'bg-zinc-400' },
    working: { label: 'Working', cls: 'bg-sky-500/10 text-sky-300', dot: 'bg-sky-500', live: true },
    waiting: { label: 'Waiting', cls: 'bg-amber-500/10 text-amber-300', dot: 'bg-amber-500' },
    done: { label: 'Done', cls: 'bg-emerald-500/10 text-emerald-300', dot: 'bg-emerald-500' },
    stopped: { label: 'Stopped', cls: 'bg-white/[0.06] text-zinc-400', dot: 'bg-zinc-500' },
    failed: { label: 'Failed', cls: 'bg-rose-500/10 text-rose-300', dot: 'bg-rose-500' }
  }
  const m = map[status]
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium', m.cls)}>
      <span className="relative inline-flex h-1.5 w-1.5">
        {m.live && <span className={cx('ping-soft absolute inset-0 rounded-full', m.dot)} />}
        <span className={cx('relative inline-flex h-1.5 w-1.5 rounded-full', m.dot)} />
      </span>
      {m.label}
    </span>
  )
}

export function Favicon({ url, size = 14 }: { url?: string; size?: number }) {
  const host = domain(url)
  if (!host) return null
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`https://www.google.com/s2/favicons?domain=${host}&sz=64`} alt="" width={size} height={size} className="shrink-0 rounded-[3px]" />
}
export function domain(url?: string) {
  if (!url) return ''
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

export function Spinner({ size = 14 }: { size?: number }) {
  return <Loader2 size={size} className="animate-spin" />
}

export function Card({ className = '', children, ...p }: ComponentProps<'div'>) {
  return <div {...p} className={cx('glass rounded-md', className)}>{children}</div>
}

export function Wordmark({ size = 'md' }: { size?: 'md' | 'lg' }) {
  return (
    <span className={cx('inline-flex items-center gap-2 font-semibold tracking-[-0.02em] text-ink', size === 'lg' ? 'text-[56px] leading-none' : 'text-[17px] leading-none')}>
      <AgoraMark size={size === 'lg' ? 56 : 22} />
      Agora
    </span>
  )
}
export function AgoraMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <defs>
        <linearGradient id="agm" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#10b981" />
          <stop offset=".5" stopColor="#0ea5e9" />
          <stop offset="1" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="15" fill="url(#agm)" opacity=".14" />
      {[[16, 7], [8, 20], [24, 20], [16, 25]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i === 0 ? 3.2 : 2.4} fill="url(#agm)" />
      ))}
      <path d="M16 7 L8 20 M16 7 L24 20 M16 7 L16 25" stroke="url(#agm)" strokeWidth="1.2" opacity=".6" />
    </svg>
  )
}

export function Empty({ icon, title, body, children }: { icon?: ReactNode; title: string; body?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      {icon && <div className="flex h-11 w-11 items-center justify-center rounded-md bg-white/[0.04] text-muted">{icon}</div>}
      <div className="text-[15px] font-medium text-ink">{title}</div>
      {body && <div className="max-w-sm text-[13px] leading-relaxed text-muted">{body}</div>}
      {children}
    </div>
  )
}

export function Gauge({ label, value, min, max, display, color = '#0ea5e9', hint }: { label: string; value: number; min: number; max: number; display: string; color?: string; hint?: string }) {
  const pct = Math.max(0, Math.min(1, (value - min) / (max - min)))
  return (
    <div title={hint} className="rounded-md bg-white/[0.025] p-2.5 ring-1 ring-inset ring-white/[0.04]">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[11px] text-muted">{label}</span>
        <span className="font-mono text-[12px] font-semibold text-ink">{display}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct * 100}%`, background: color }} />
      </div>
    </div>
  )
}

// ---------- product imagery ----------
type Sku = NonNullable<import('@/lib/types').Product['skus']>[number]
const hue = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h }
/** Placeholder product illustration (SVG) when no photo is uploaded: bottle, can or cup by name. */
export function ProductArt({ name, size = 40, className = '' }: { name: string; size?: number; className?: string }) {
  const h = (hue(name) + 20) % 360
  const kind = /can\b/i.test(name) ? 'can' : /bottle|500|1l|litre|liter/i.test(name) ? 'bottle' : 'cup'
  const id = `pa${h}${kind}`
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={cx('shrink-0 rounded-[4px]', className)} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" x2="1"><stop offset="0" stopColor={`hsl(${h} 45% 22%)`} /><stop offset=".55" stopColor={`hsl(${h} 55% 38%)`} /><stop offset="1" stopColor={`hsl(${h} 45% 18%)`} /></linearGradient>
      </defs>
      <rect width="40" height="40" fill={`hsl(${h} 30% 8%)`} />
      <circle cx="20" cy="34" r="12" fill={`hsl(${h} 70% 50%)`} opacity=".12" />
      {kind === 'can' && <><rect x="12" y="9" width="16" height="25" rx="2.5" fill={`url(#${id})`} /><rect x="12" y="9" width="16" height="2.5" rx="1" fill="#d4d4d8" opacity=".7" /><rect x="12" y="18" width="16" height="6" fill="#f4f4f5" opacity=".85" /><rect x="14" y="20" width="9" height="1.4" fill={`hsl(${h} 55% 30%)`} /></>}
      {kind === 'bottle' && <><rect x="17" y="5" width="6" height="5" rx="1" fill="#e4e4e7" opacity=".8" /><path d="M15 11 h10 l2 4 v18 a2 2 0 0 1 -2 2 h-10 a2 2 0 0 1 -2 -2 v-18z" fill={`url(#${id})`} /><rect x="13" y="19" width="14" height="8" fill="#f4f4f5" opacity=".85" /><rect x="15" y="21.5" width="8" height="1.4" fill={`hsl(${h} 55% 30%)`} /></>}
      {kind === 'cup' && <><path d="M11 12 h18 l-2.2 21 a2 2 0 0 1 -2 1.8 h-9.6 a2 2 0 0 1 -2 -1.8z" fill="#e4e4e7" opacity=".14" /><path d="M12.2 16 h15.6 l-1.7 16.4 a1.6 1.6 0 0 1 -1.6 1.4 h-9 a1.6 1.6 0 0 1 -1.6 -1.4z" fill={`url(#${id})`} /><rect x="10" y="10" width="20" height="3" rx="1.2" fill="#f4f4f5" opacity=".8" /><rect x="22" y="3" width="1.6" height="9" fill="#f4f4f5" opacity=".7" transform="rotate(14 22 3)" /><circle cx="16" cy="20" r="1" fill="#fff" opacity=".5" /><circle cx="21" cy="24" r=".8" fill="#fff" opacity=".4" /></>}
    </svg>
  )
}
export function ProductThumb({ src, name, size = 40, className = '' }: { src?: string; name: string; size?: number; className?: string }) {
  const [broken, setBroken] = useState<string>()
  // eslint-disable-next-line @next/next/no-img-element
  if (src && broken !== src) return <img src={src} alt={name} width={size} height={size} className={cx('shrink-0 rounded-[4px] bg-white/[0.04] object-cover', className)} style={{ width: size, height: size }} onError={() => setBroken(src)} />
  return <ProductArt name={name} size={size} className={className} />
}
export const fmtPrice = (s: Sku) => `${s.currency && s.currency !== 'INR' ? s.currency + ' ' : '₹'}${s.price}`
/** Compact horizontal rail: hero photo + SKU chips. */
export function ProductRail({ product }: { product: import('@/lib/types').Product }) {
  const skus = product.skus ?? []
  return (
    <div className="no-scrollbar flex min-w-0 items-center gap-1.5 overflow-x-auto">
      <ProductThumb src={product.images?.[0]} name={product.name} size={30} className="ring-1 ring-white/10" />
      {skus.slice(0, 4).map((s) => (
        <span key={s.id} title={s.notes || s.name} className="flex shrink-0 items-center gap-1.5 rounded-[4px] border border-white/10 bg-white/[0.03] py-0.5 pl-0.5 pr-2">
          <ProductThumb src={s.image} name={s.name} size={24} />
          <span className="max-w-[110px] truncate text-[11px] text-zinc-300">{s.name}</span>
          <span className="font-mono text-[10.5px] text-amber-200">{fmtPrice(s)}</span>
        </span>
      ))}
    </div>
  )
}
