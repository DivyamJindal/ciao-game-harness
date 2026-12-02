'use client'
import { useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ImagePlus, Plus, Trash2, Upload, X } from 'lucide-react'
import type { Product } from '@/lib/types'
import { ProductThumb, cx } from '@/components/ui'

type Sku = NonNullable<Product['skus']>[number]

/** Downscale to max 800px JPEG via canvas so it fits localStorage. */
export async function toDataUrl(file: File, max = 800, q = 0.82): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image()
      i.onload = () => res(i)
      i.onerror = rej
      i.src = url
    })
    const k = Math.min(1, max / Math.max(img.width, img.height))
    const c = document.createElement('canvas')
    c.width = Math.round(img.width * k)
    c.height = Math.round(img.height * k)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return c.toDataURL('image/jpeg', q)
  } finally {
    URL.revokeObjectURL(url)
  }
}

const cell = 'w-full rounded-[4px] bg-black/40 px-2 py-1 text-[12.5px] text-zinc-100 outline-none ring-1 ring-inset ring-white/[0.08] focus:ring-accent/60 placeholder:text-zinc-600'

export function Catalogue({ product, onChange }: { product: Product; onChange: (p: Product) => void }) {
  const [drag, setDrag] = useState(false)
  const [err, setErr] = useState<string>()
  const input = useRef<HTMLInputElement>(null)
  const images = product.images ?? []
  const skus = product.skus ?? []

  const addFiles = async (files: FileList | File[]) => {
    setErr(undefined)
    const imgs = [...files].filter((f) => f.type.startsWith('image/')).slice(0, 6)
    try {
      const urls = await Promise.all(imgs.map((f) => toDataUrl(f)))
      onChange({ ...product, images: [...images, ...urls].slice(0, 8) })
    } catch {
      setErr('Couldn’t read that image.')
    }
  }
  const setSku = (i: number, patch: Partial<Sku>) => onChange({ ...product, skus: skus.map((s, j) => (j === i ? { ...s, ...patch } : s)) })
  const addSku = () => onChange({ ...product, skus: [...skus, { id: `sku_${Date.now().toString(36)}`, name: '', price: 0, currency: 'INR' }] })
  const skuPhoto = async (i: number, f?: File) => { if (f) setSku(i, { image: await toDataUrl(f, 400) }) }

  return (
    <div className="mt-8 space-y-8 border-t hairline pt-6">
      {/* photos */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="label">Product photos · {images.length}/8</span>
          <span className="font-mono text-[10px] text-zinc-600">auto-downscaled to 800px JPEG, stored locally</span>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          <div
            role="button" tabIndex={0}
            onClick={() => input.current?.click()}
            onKeyDown={(e) => e.key === 'Enter' && input.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files) }}
            className={cx('flex h-36 w-44 shrink-0 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-md border border-dashed text-[12px] transition',
              drag ? 'border-accent bg-accent/10 text-accent' : 'border-white/15 text-zinc-500 hover:border-white/30 hover:text-zinc-200')}>
            <Upload size={18} />
            <span>Drop photos or click</span>
          </div>
          <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => e.target.files && addFiles(e.target.files)} />
          <AnimatePresence>
            {images.map((src, i) => (
              <motion.div key={src.slice(-40) + i} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="group relative h-36 w-48 shrink-0 overflow-hidden rounded-lg ring-1 ring-line">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" className="h-full w-full object-cover" />
                {i === 0 && <span className="absolute left-2 top-2 rounded bg-[#ffffff] px-1.5 py-0.5 font-mono text-[9.5px] text-ink">HERO</span>}
                <button type="button" aria-label="Remove photo" onClick={() => onChange({ ...product, images: images.filter((_, j) => j !== i) })} className="absolute right-1 top-1 rounded-sm bg-black/70 p-0.5 text-zinc-300 opacity-0 transition group-hover:opacity-100 hover:text-rose-300"><X size={12} /></button>
              </motion.div>
            ))}
          </AnimatePresence>
          {images.length === 0 && <div className="flex h-28 items-center gap-3 rounded-md border border-white/5 bg-white/[0.02] px-4"><ProductThumb name={product.name || 'cup'} size={72} /><span className="max-w-[180px] text-[11.5px] text-zinc-500">No photo yet: we’ll show this generated illustration instead.</span></div>}
        </div>
        {err && <div className="mt-1 text-[11px] text-rose-300">{err}</div>}
      </div>

      {/* SKUs */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="label">Models / SKUs · {skus.length}</span>
          <button type="button" onClick={addSku} className="inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-[12px] text-accent hover:bg-accent/10"><Plus size={12} /> Add model</button>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <AnimatePresence initial={false}>
            {skus.map((k, i) => (
              <motion.div key={k.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }} className="group relative flex flex-col gap-3 rounded-xl border border-line bg-[#ffffff] p-3 transition hover:border-zinc-600">
                <label className="relative block cursor-pointer overflow-hidden rounded-lg bg-[#f5f5f4]" title="Upload model photo">
                  {k.image
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={k.image} alt={k.name} className="aspect-square w-full object-cover" />
                    : <div className="flex aspect-square items-center justify-center"><ProductThumb name={k.name || 'cup'} size={96} /></div>}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/60 text-zinc-200 opacity-0 transition group-hover:opacity-100"><ImagePlus size={16} /></span>
                  <input type="file" accept="image/*" hidden onChange={(e) => skuPhoto(i, e.target.files?.[0])} />
                </label>
                <div className="min-w-0 flex-1 space-y-1">
                  <input className={cell} value={k.name} placeholder="Model name, e.g. Cold Brew 350ml" onChange={(e) => setSku(i, { name: e.target.value })} />
                  <div className="flex gap-1">
                    <select className={cx(cell, '!w-16')} value={k.currency ?? 'INR'} onChange={(e) => setSku(i, { currency: e.target.value })}>
                      {['INR', 'USD', 'EUR', 'GBP'].map((c) => <option key={c}>{c}</option>)}
                    </select>
                    <input className={cx(cell, 'font-mono')} inputMode="decimal" value={k.price || ''} placeholder="Price" onChange={(e) => setSku(i, { price: Number(e.target.value.replace(/[^\d.]/g, '')) || 0 })} />
                  </div>
                  <input className={cx(cell, '!text-[11.5px] !text-zinc-400')} value={k.notes ?? ''} placeholder="Notes (channel, pack…)" onChange={(e) => setSku(i, { notes: e.target.value })} />
                </div>
                <button type="button" aria-label="Remove model" onClick={() => onChange({ ...product, skus: skus.filter((_, j) => j !== i) })} className="absolute right-4 top-4 rounded-md bg-[#ffffff] p-1.5 text-zinc-500 opacity-0 transition group-hover:opacity-100 hover:text-rose-300"><Trash2 size={13} /></button>
              </motion.div>
            ))}
          </AnimatePresence>
          {skus.length === 0 && <button type="button" onClick={addSku} className="flex h-[84px] items-center justify-center gap-1.5 rounded-md border border-dashed border-white/15 text-[12px] text-zinc-500 hover:text-zinc-200"><Plus size={13} /> Add your first model</button>}
        </div>
      </div>
    </div>
  )
}
