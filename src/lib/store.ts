'use client'
// Studios persist in localStorage. ponytail: no sync across tabs beyond the storage event.
import { useEffect, useState } from 'react'
import type { Market, Product, RunRecord, Studio, Field, DecisionQ } from './types'

const KEY = 'agora:studios'
const listeners = new Set<() => void>()

function read(): Studio[] {
  if (typeof window === 'undefined') return []
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]') as Studio[]
  } catch {
    return []
  }
}
function write(all: Studio[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch {}
  listeners.forEach((l) => l())
}

export function listStudios(): Studio[] {
  const all = read()
  if (!all.some((s) => s.id === 'demo')) {
    const seeded = [demoStudio(), ...all]
    write(seeded)
    return seeded
  }
  // migrate older seeded demo studios: add the SKU catalogue once
  const d = all.find((s) => s.id === 'demo')
  if (d && (!d.product.skus || !d.product.skus[0]?.image || d.product.skus[0].image.endsWith('.png'))) {
    const seed = demoStudio().product
    const next = all.map((s) => (s.id === 'demo' ? { ...s, product: { ...s.product, skus: seed.skus, images: s.product.images?.length && !s.product.images[0].endsWith('.png') ? s.product.images : seed.images } } : s))
    write(next)
    return next
  }
  // migrate demo studios saved before the demo market was complete (blank fields locked the Run button)
  if (d && (!String(d.market.marketSize?.value ?? '').trim() || !String(d.market.competitors?.value ?? '').trim())) {
    const m = demoStudio().market
    const next = all.map((s) => (s.id === 'demo' ? { ...s, market: { ...s.market, marketSize: String(s.market.marketSize?.value ?? '').trim() ? s.market.marketSize : m.marketSize, competitors: String(s.market.competitors?.value ?? '').trim() ? s.market.competitors : m.competitors } } : s))
    write(next)
    return next
  }
  return all
}
export function getStudio(id: string): Studio | undefined {
  return listStudios().find((s) => s.id === id)
}
export function saveStudio(s: Studio) {
  const all = read().filter((x) => x.id !== s.id)
  write([s, ...all])
}
export function deleteStudio(id: string) {
  write(read().filter((x) => x.id !== id))
}
export function saveRun(studioId: string, run: RunRecord) {
  const s = getStudio(studioId)
  if (!s) return
  saveStudio({ ...s, runs: [run, ...s.runs.filter((r) => r.id !== run.id)] })
}

/** Reactive studio list / single studio. Returns undefined until mounted (localStorage is browser-only). */
export function useStudios(): Studio[] | undefined {
  const [v, setV] = useState<Studio[]>()
  useEffect(() => {
    const f = () => setV(listStudios())
    f()
    listeners.add(f)
    window.addEventListener('storage', f)
    return () => {
      listeners.delete(f)
      window.removeEventListener('storage', f)
    }
  }, [])
  return v
}
export function useStudio(id: string): Studio | null | undefined {
  const all = useStudios()
  if (!all) return undefined
  return all.find((s) => s.id === id) ?? null
}

// ---------- "accepted as assumed" side map (Field has no accepted flag) ----------
const ACC = (id: string) => `agora:accepted:${id}`
export function getAccepted(studioId: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(ACC(studioId)) || '[]')
  } catch {
    return []
  }
}
export function setAccepted(studioId: string, keys: string[]) {
  try {
    localStorage.setItem(ACC(studioId), JSON.stringify(keys))
  } catch {}
}

// ---------- full run UI snapshot (agents, steps...) so a finished run reopens intact ----------
export function saveRunSnapshot(runId: string, snap: unknown) {
  try {
    localStorage.setItem(`agora:run:${runId}`, JSON.stringify(snap))
  } catch {}
}
export function loadRunSnapshot<T>(runId: string): T | null {
  try {
    const s = localStorage.getItem(`agora:run:${runId}`)
    return s ? (JSON.parse(s) as T) : null
  } catch {
    return null
  }
}

// ---------- factories ----------
export const uid = (p = '') => p + Math.random().toString(36).slice(2, 9)
const f = (value: string, source: Field['source'] = 'user'): Field => ({ value, source })

export function emptyMarket(): Market {
  return {
    geography: f(''),
    targetBuyer: f(''),
    marketSize: f(''),
    priceAnchors: f(''),
    competitors: f(''),
    frequency: f(''),
    channelMix: f(''),
    horizonWeeks: { value: 12, source: 'user' },
    constraints: f('')
  }
}
export function emptyProduct(): Product {
  return { name: '', category: '', description: '', prices: '', channels: '', claims: '', stage: 'launched' }
}
export function newStudio(): Studio {
  return { id: uid('s_'), createdAt: Date.now(), product: emptyProduct(), market: emptyMarket(), runs: [] }
}

export function demoStudio(): Studio {
  return {
    id: 'demo',
    createdAt: 1764600000000,
    product: {
      name: 'Northside Roasters Cold Brew',
      category: 'Specialty coffee (Third Wave–style café chain)',
      description: '18-hour single-origin cold brew, sold in 6 Bengaluru cafés and on Swiggy/Zomato.',
      prices: '₹250 regular (350ml), ₹320 large (500ml), ₹180 can (250ml)',
      channels: 'Own cafés 45%, Swiggy/Zomato 40%, Blinkit 15%',
      claims: 'Single-origin Chikmagalur beans, no sugar added, brewed daily',
      stage: 'launched',
      knownNumbers: '~9,000 cups/week, 38% 30-day repeat',
      skus: [
        { id: 'sku_350', name: 'Cold Brew 350ml', price: 250, currency: 'INR', notes: 'Hero SKU · café + delivery', image: '/art/northside-350ml.jpg' },
        { id: 'sku_500', name: 'Cold Brew 500ml bottle', price: 320, currency: 'INR', notes: 'Large · mostly delivery', image: '/art/northside-500ml.jpg' },
        { id: 'sku_can', name: 'Cold Brew Can 250ml', price: 180, currency: 'INR', notes: 'Blinkit quick-commerce', image: '/art/northside-can-250ml.jpg' }
      ],
      images: ['/art/northside-lifestyle.jpg']
    },
    market: {
      geography: f('Bengaluru, urban — Indiranagar, Koramangala, HSR, Whitefield'),
      targetBuyer: f('Office-goers who buy café coffee 3+ times a week and pick cold drinks in summer'),
      marketSize: f('~250,000 frequent specialty-coffee buyers in Bengaluru'),
      priceAnchors: f('Starbucks cold brew ₹375, Third Wave ₹315, Blue Tokai can ₹190, homemade ₹60'),
      competitors: f('Starbucks India, Third Wave Coffee, Blue Tokai, Sleepy Owl, local roasters'),
      frequency: f('2–3 cups/week, weekday mornings and post-lunch slump'),
      channelMix: f('55% delivery apps, 45% walk-in'),
      horizonWeeks: { value: 12, source: 'user' },
      constraints: f('Gross margin ≥ 62%; no discounting below ₹200')
    },
    runs: []
  }
}

/** Price-type decisions get a status quo plus −10/+10/+20 templates. */
export function templateDecision(product: Product): DecisionQ {
  const base = parsePrice(product.prices) || 240
  const v = (pct: number) => ({
    id: uid('v_'),
    label: `${pct > 0 ? '+' : '−'}${Math.abs(pct)}% · ₹${Math.round(base * (1 + pct / 100))}`,
    description: `${pct > 0 ? 'Raise' : 'Cut'} the regular price to ₹${Math.round(base * (1 + pct / 100))}`,
    priceChangePct: pct
  })
  return {
    id: uid('d_'),
    question: `Should we change the price of our regular cold brew (₹${base})?`,
    type: 'price',
    variants: [
      { id: 'sq', label: `Keep ₹${base}`, description: 'Status quo — no change', isStatusQuo: true, priceChangePct: 0 },
      v(-10),
      v(10),
      v(20)
    ]
  }
}

// ---------- parsers ----------
/** "1.2M" → 1_200_000, "850k buyers" → 850_000, "12 lakh" → 1_200_000. 0 if none. */
export function parseCount(s: string | number | undefined): number {
  if (typeof s === 'number') return s
  if (!s) return 0
  const m = String(s).replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*(?:(k|m|mn|million|b|bn|billion|lakh|lac|cr|crore)\b)?/i)
  if (!m) return 0
  const n = parseFloat(m[1])
  const u = (m[2] || '').toLowerCase()
  const mult: Record<string, number> = { k: 1e3, m: 1e6, mn: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9, lakh: 1e5, lac: 1e5, cr: 1e7, crore: 1e7 }
  return Math.round(n * (mult[u] ?? 1))
}
/** first number in "₹240 regular, ₹320 large" → 240 */
export function parsePrice(s: string | undefined): number {
  const m = (s || '').replace(/,/g, '').match(/\d+(?:\.\d+)?/)
  return m ? parseFloat(m[0]) : 0
}

/** Create a studio from an exported/sample JSON ({product, market, decisions?}). Sample decisions are kept for the setup picker. */
export function importStudio(data: { product: Product; market: Market; decisions?: DecisionQ[] }): Studio {
  const s: Studio = { ...newStudio(), product: { ...emptyProduct(), ...data.product }, market: { ...emptyMarket(), ...data.market } }
  saveStudio(s)
  if (data.decisions?.length) try { localStorage.setItem(`agora:decisions:${s.id}`, JSON.stringify(data.decisions)) } catch {}
  return s
}
export function sampleDecisions(id: string): DecisionQ[] {
  try { return JSON.parse(localStorage.getItem(`agora:decisions:${id}`) || '[]') } catch { return [] }
}
