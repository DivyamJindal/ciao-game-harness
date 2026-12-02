'use client'
import { useMemo, useState } from 'react'
import type { SimInput } from '@/lib/types'
import { reactionMatrix, type Spread } from '@/lib/spread'
import { fmtInt } from '@/lib/sim'
import { Glass, Meaning } from './ui'
import { DOT_COLORS } from './SpreadMap'

const signed = (x: number, digits = 0) => { const a = Math.abs(x).toFixed(digits); return `${Number(a) === 0 ? '' : x > 0 ? '+' : '−'}${a}` }
/** Diverging stone-theme heat: red below zero, green (or `pos`) above, strength by |v| / max. */
function heat(v: number, max: number, pos = '21,128,61') {
  const a = Math.min(1, Math.abs(v) / (max || 1))
  const alpha = Math.abs(v) < 1e-9 ? 0 : 0.07 + 0.68 * a
  return { background: `rgba(${v < 0 ? '185,28,28' : pos},${alpha})`, color: alpha > 0.48 ? '#ffffff' : '#1c1917' }
}
const Swatch = ({ c }: { c: string }) => <i className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: c }} />

function RowLabel({ name, share, color }: { name: string; share: number; color: string }) {
  return (
    <div className="flex min-w-0 items-center gap-1.5 pr-2 text-xs" title={name}>
      <Swatch c={color} /><span className="truncate font-medium text-ink">{name}</span><span className="shrink-0 tabular-nums text-faint">{Math.round(share * 100)}%</span>
    </div>
  )
}

// ---------- mindset × option ----------
export function ReactionMatrix({ input, selectedId, onSelect, colors }: { input: SimInput; selectedId: string; onSelect?: (id: string) => void; colors: Record<string, string> }) {
  const cells = useMemo(() => reactionMatrix(input), [input])
  const rows = useMemo(() => [...input.mindsets].sort((a, b) => b.share - a.share), [input.mindsets])
  const [hover, setHover] = useState<string | null>(null)
  const max = Math.max(0.05, ...cells.map(c => Math.abs(c.net)))
  const at = (m: string, v: string) => cells.find(c => c.mindsetId === m && c.variantId === v)
  // nothing hovered: show the selected option's sharpest reaction
  const sharpest = cells.filter(c => c.variantId === selectedId).sort((a, b) => Math.abs(b.net) - Math.abs(a.net))[0]
  const shown = cells.find(c => c.mindsetId + '|' + c.variantId === hover) ?? sharpest
  const mName = input.mindsets.find(m => m.id === shown?.mindsetId)?.name
  const vLabel = input.variants.find(v => v.id === shown?.variantId)?.label
  const parts = shown ? ([['more', shown.more, DOT_COLORS.more], ['same', shown.same, '#d6d3d1'], ['less', shown.less, DOT_COLORS.less], ['switch', shown.switch, DOT_COLORS.gone]] as const) : []
  const worst = [...cells].filter(c => c.variantId === selectedId).sort((a, b) => a.net - b.net)[0]
  const selLabel = input.variants.find(v => v.id === selectedId)?.label ?? selectedId
  const worstName = input.mindsets.find(m => m.id === worst?.mindsetId)?.name

  return (
    <Glass title="Reaction heatmap" subtitle={`Net reaction per mindset and option: buy more − buy less − switch, in points, after the ${Math.round(input.recipe.intentToAction * 100)}% intent→action discount.`}>
      <div className="grid items-center gap-[3px]" style={{ gridTemplateColumns: `minmax(168px, 1.6fr) repeat(${input.variants.length}, minmax(0, 1fr))` }}>
        <span />
        {input.variants.map(v => (
          <button key={v.id} onClick={() => onSelect?.(v.id)} title={v.description}
            className={`line-clamp-2 self-end border-b-2 px-1 pb-1 text-center text-[11px] font-medium leading-tight transition-colors ${v.id === selectedId ? 'border-accent text-accent' : 'border-transparent text-muted hover:text-ink'}`}>
            {v.label}
          </button>
        ))}
        {rows.map(m => (
          <div key={m.id} className="contents">
            <RowLabel name={m.name} share={m.share} color={colors[m.id]} />
            {input.variants.map(v => {
              const c = at(m.id, v.id), key = m.id + '|' + v.id
              return (
                <div key={v.id} onMouseEnter={() => setHover(key)} onMouseLeave={() => setHover(null)}
                  className={`flex h-9 cursor-default items-center justify-center rounded-[5px] font-mono text-[11.5px] tabular-nums transition-shadow ${shown === c ? 'shadow-[0_0_0_1.5px_#1c1917]' : v.id === selectedId ? 'shadow-[0_0_0_1px_rgba(29,78,216,.45)]' : ''}`}
                  style={c && !c.missing ? heat(c.net, max) : { background: '#f5f5f4', color: '#a8a29e' }}>
                  {c && !c.missing ? signed(c.net * 100) : '–'}
                </div>
              )
            })}
          </div>
        ))}
      </div>

      {shown && (
        <div className="mt-3 min-h-[92px] rounded-md border border-line px-3 py-2.5">
          <div className="flex items-baseline justify-between gap-3 text-xs">
            <span className="font-medium text-ink">{mName} × {vLabel}</span>
            <span className="label !text-[10px]">{hover ? `net ${signed(shown.net * 100)} pts` : 'sharpest reaction · hover any cell'}</span>
          </div>
          <div className="mt-2 flex h-2 overflow-hidden rounded-full">
            {parts.map(([k, v, c]) => <div key={k} style={{ width: `${v * 100}%`, background: c }} />)}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted">
            {parts.map(([k, v, c]) => <span key={k} className="flex items-center gap-1"><Swatch c={c} />{k === 'switch' ? 'switch away' : k === 'same' ? 'no change' : `buy ${k}`} <b className="font-medium tabular-nums text-ink">{(v * 100).toFixed(v < 0.1 ? 1 : 0)}%</b></span>)}
          </div>
          {shown.quotes.length > 0 ? (
            <ul className="mt-2 space-y-1 border-t border-line pt-2 text-[11.5px] italic leading-snug text-muted">
              {shown.quotes.slice(0, 3).map((q, i) => <li key={i}>“{q}”</li>)}
              <li className="label !text-[9.5px] not-italic">Simulated panel quotes, not real customers</li>
            </ul>
          ) : (
            <p className="mt-2 border-t border-line pt-2 text-[11px] text-faint">No panel quotes recorded for this cell.</p>
          )}
        </div>
      )}
      <Meaning>{worst && worst.net < -0.005
        ? `${worstName} react worst to ${selLabel} (${signed(worst.net * 100)} pts net): ${(worst.switch * 100).toFixed(0)}% would act on switching away and ${(worst.less * 100).toFixed(0)}% on buying less.`
        : `No mindset reacts negatively to ${selLabel} once stated intent is discounted.`}</Meaning>
    </Glass>
  )
}

// ---------- mindset × week ----------
const METRICS = {
  net: { label: 'Net', hint: 'buyers vs today' },
  kept: { label: 'Kept', hint: "of today's buyers, share lost" },
  won: { label: 'Won', hint: "new buyers, as % of today's" }
} as const
type Metric = keyof typeof METRICS

export function WeekHeatmap({ spread, week, onWeek, label, colors }: { spread: Spread; week: number; onWeek: (w: number) => void; label: string; colors: Record<string, string> }) {
  const [metric, setMetric] = useState<Metric>('net')
  const [hover, setHover] = useState<{ m: number; f: number } | null>(null)
  const rows = useMemo(() => spread.mindsets.map((m, i) => ({ m, i })).sort((a, b) => b.m.share - a.m.share), [spread])
  const W = spread.weeks, wk = Math.min(week, W)
  const val = (m: { base: number; frames: { buyers: number; kept: number; adopters: number }[] }, f: number) => {
    const c = m.frames[f]
    return metric === 'net' ? c.buyers / m.base - 1 : metric === 'kept' ? c.kept - 1 : c.adopters / m.base
  }
  const sum = (k: 'buyers' | 'adopters', f: number) => spread.mindsets.reduce((a, m) => a + m.frames[f][k], 0)
  const all = { base: spread.totals[0].buyers, frames: spread.totals.map((_, f) => ({ buyers: sum('buyers', f), kept: spread.mindsets.reduce((a, m) => a + m.frames[f].kept * m.base, 0) / (spread.totals[0].buyers || 1), adopters: sum('adopters', f) })) }
  const max = Math.max(0.03, ...spread.mindsets.flatMap(m => m.frames.map((_, f) => Math.abs(val(m, f)))))
  const numbers = W <= 13
  const tickEvery = W <= 13 ? 1 : W <= 20 ? 2 : 4
  const h = hover ?? null
  const hm = h ? spread.mindsets[h.m] : null, hc = h && hm ? hm.frames[h.f] : null
  const endMover = [...spread.mindsets].sort((a, b) => Math.abs(val(b, wk)) - Math.abs(val(a, wk)))[0]

  return (
    <Glass title="Spread by week" subtitle={`Each mindset under ${label}, week by week. Cells fill in as the scrubber advances; click a week to jump there.`}
      right={
        <div className="flex shrink-0 rounded-md border border-line p-0.5 text-[11px]">
          {(Object.keys(METRICS) as Metric[]).map(k => (
            <button key={k} onClick={() => setMetric(k)} title={METRICS[k].hint} className={`rounded px-2 py-0.5 font-medium transition-colors ${metric === k ? 'bg-[#1c1917] text-[#ffffff]' : 'text-muted hover:text-ink'}`}>{METRICS[k].label}</button>
          ))}
        </div>
      }>
      <div className="grid items-center gap-[2px]" style={{ gridTemplateColumns: `minmax(150px, 1.6fr) repeat(${W + 1}, minmax(0, 1fr))` }} onMouseLeave={() => setHover(null)}>
        <span className="label !text-[9.5px]">Week</span>
        {spread.totals.map((_, f) => (
          <button key={f} onClick={() => onWeek(f)} className={`pb-1 text-center font-mono text-[9.5px] tabular-nums transition-colors ${f === wk ? 'font-semibold text-accent' : 'text-faint hover:text-ink'}`}>
            {f % tickEvery === 0 || f === wk ? f : '·'}
          </button>
        ))}
        {rows.map(({ m, i }) => (
          <div key={m.mindsetId} className="contents">
            <RowLabel name={m.name} share={m.share} color={colors[m.mindsetId]} />
            {m.frames.map((_, f) => {
              const v = val(m, f), on = f <= wk
              return (
                <button key={f} onClick={() => onWeek(f)} onMouseEnter={() => setHover({ m: i, f })} aria-label={`${m.name} week ${f}`}
                  className={`flex h-9 items-center justify-center rounded-[4px] font-mono text-[10px] tabular-nums transition-[background-color,color,box-shadow] duration-300 ${f === wk ? 'shadow-[0_0_0_1.5px_#1d4ed8]' : ''}`}
                  style={on ? (f === 0 ? { background: '#f5f5f4', color: '#a8a29e' } : heat(v, max, metric === 'won' ? '29,78,216' : undefined)) : { background: 'transparent', boxShadow: f === wk ? undefined : 'inset 0 0 0 1px #f0eeec', color: 'transparent' }}>
                  {numbers && on ? (f === 0 ? '0' : signed(v * 100)) : ''}
                </button>
              )
            })}
          </div>
        ))}
        <div className="contents">
          <div className="mt-1.5 border-t border-line pr-2 pt-1.5 text-xs font-medium text-ink">Whole market</div>
          {all.frames.map((_, f) => {
            const v = val(all, f), on = f <= wk
            return (
              <button key={f} onClick={() => onWeek(f)} onMouseEnter={() => setHover(null)} aria-label={`Whole market week ${f}`}
                className={`mt-1.5 flex h-9 items-center justify-center rounded-[4px] font-mono text-[10px] tabular-nums transition-[background-color,color,box-shadow] duration-300 ${f === wk ? 'shadow-[0_0_0_1.5px_#1d4ed8]' : ''}`}
                style={on ? (f === 0 ? { background: '#f5f5f4', color: '#a8a29e' } : heat(v, max, metric === 'won' ? '29,78,216' : undefined)) : { background: 'transparent', boxShadow: f === wk ? undefined : 'inset 0 0 0 1px #f0eeec', color: 'transparent' }}>
                {numbers && on ? (f === 0 ? '0' : signed(v * 100)) : ''}
              </button>
            )
          })}
        </div>
      </div>
      <div className="mt-3 flex min-h-[20px] flex-wrap items-baseline justify-between gap-x-4 text-[11.5px] text-muted">
        {hm && hc && h ? (
          <span><b className="font-medium text-ink">{hm.name}</b> · week {h.f}: {fmtInt(hc.buyers)} buying ({signed((hc.buyers / hm.base - 1) * 100, 1)}% vs today) · {Math.round(100 * hc.kept)}% of today&apos;s buyers kept · +{fmtInt(hc.adopters)} won</span>
        ) : (
          <span>{METRICS[metric].label}: {METRICS[metric].hint}, % per mindset. Hover a cell for the counts.</span>
        )}
        <span className="flex items-center gap-1.5 font-mono text-[10px] text-faint">
          {metric !== 'won' && <>−{Math.round(max * 100)}%<i className="inline-block h-2 w-10 rounded-sm" style={{ background: 'linear-gradient(to right, rgba(185,28,28,.75), rgba(185,28,28,.07))' }} /></>}
          {metric !== 'kept' && <><i className="inline-block h-2 w-10 rounded-sm" style={{ background: `linear-gradient(to right, rgba(${metric === 'won' ? '29,78,216' : '21,128,61'},.07), rgba(${metric === 'won' ? '29,78,216' : '21,128,61'},.75))` }} />+{Math.round(max * 100)}%</>}
        </span>
      </div>
      <Meaning>{wk === 0
        ? `Week 0 is today, so every mindset starts at zero. Advance the scrubber to see where ${label} bites first.`
        : endMover ? `By week ${wk}, ${endMover.name} have moved most on this measure (${signed(val(endMover, wk) * 100, 1)}%); rows that stay pale are barely touched by ${label}.` : null}</Meaning>
    </Glass>
  )
}
