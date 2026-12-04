'use client'
import { serviceHeaders } from '@/lib/byok'
import { useEffect, useState } from 'react'
import { Brain, ScanEye } from 'lucide-react'
import { cx } from '@/components/ui'
import { BrainReaction, TRIBE_CAVEAT } from './BrainReaction'
import { GazeLab, GAZE_CAVEAT } from './GazeLab'

const TABS = [
  { id: 'brain', label: 'Brain reaction', kind: 'video', Icon: Brain, caveat: TRIBE_CAVEAT },
  { id: 'gaze', label: 'Gaze', kind: 'images', Icon: ScanEye, caveat: GAZE_CAVEAT }
] as const

export function CreativeLab() {
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('brain')
  const [health, setHealth] = useState<{ ok?: boolean; loaded?: boolean } | null>(null)
  useEffect(() => {
    fetch('/api/creative', { headers: serviceHeaders() }).then((r) => r.json()).then(setHealth).catch(() => setHealth({ ok: false }))
  }, [])
  const cur = TABS.find((t) => t.id === tab)!

  return (
    <div className="mx-auto w-full max-w-[1400px] px-6 pb-16 pt-5">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <h1 className="text-[22px] font-semibold tracking-[-0.03em] text-ink">Creative lab</h1>
        <div role="tablist" className="flex rounded-lg border border-line bg-[#f5f5f4] p-0.5">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} type="button" onClick={() => setTab(t.id)}
              className={cx('flex h-7 items-center gap-1.5 rounded-md px-3 text-[13px] transition', tab === t.id ? 'bg-[#ffffff] font-medium text-ink shadow-[0_1px_2px_rgba(28,25,23,.08)]' : 'text-muted hover:text-ink')}>
              <t.Icon size={14} /> {t.label} <span className="font-mono text-[10px] uppercase tracking-[.06em] text-faint">{t.kind}</span>
            </button>
          ))}
        </div>
        <span className="flex-1" />
        {tab === 'brain' && (
          <span className="flex items-center gap-1.5 font-mono text-[11px] text-faint">
            <span className={cx('h-1.5 w-1.5 rounded-full', health === null ? 'bg-[#a8a29e]' : health.ok ? (health.loaded ? 'bg-[#15803d]' : 'bg-[#a16207]') : 'bg-[#b91c1c]')} />
            {health === null ? 'checking TRIBE v2…' : health.ok ? (health.loaded ? 'TRIBE v2 warm' : 'TRIBE v2 cold · first live run takes minutes') : ((health as { configured?: boolean }).configured === false ? 'Samples ready · add your own TRIBE service in Keys & services for live runs' : 'TRIBE v2 offline · samples still work')}
          </span>
        )}
      </div>
      <p className="mt-2 border-l-2 border-accent pl-2.5 text-[12px] text-muted">{cur.caveat}</p>

      {/* both tools stay mounted so an analysis survives a tab switch */}
      <div className="mt-4" hidden={tab !== 'brain'}><BrainReaction active={tab === 'brain'} /></div>
      <div className="mt-4" hidden={tab !== 'gaze'}><GazeLab /></div>
    </div>
  )
}
