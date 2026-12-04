'use client'
import { useEffect, useState } from 'react'
import { getByok, setByok } from '@/lib/byok'

export function KeyButton() {
  const [open, setOpen] = useState(false)
  const [has, setHas] = useState(false)
  const [base, setBase] = useState('')
  const [key, setKey] = useState('')
  const [model, setModel] = useState('gpt-6.2-sol')

  useEffect(() => {
    const b = getByok()
    setHas(!!b)
    if (b) { setBase(b.base); setModel(b.model) }
    const show = () => setOpen(true)
    window.addEventListener('agora:needs-key', show)
    return () => window.removeEventListener('agora:needs-key', show)
  }, [])

  const save = () => {
    if (!base.trim() || !key.trim()) return
    setByok({ base: base.trim(), key: key.trim(), model: model.trim() || 'gpt-6.2-sol' })
    setHas(true); setKey(''); setOpen(false)
  }
  const clear = () => { setByok(null); setHas(false); setKey('') }

  return (
    <>
      <button onClick={() => setOpen(true)} className="fixed right-4 top-4 z-50 rounded-full border border-black/10 bg-white/90 px-3 py-1.5 text-xs font-medium shadow-sm backdrop-blur hover:bg-white">
        {has ? '● API key set' : 'API key'}
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={() => setOpen(false)}>
          <div role="dialog" aria-label="Your API key" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-semibold">Use your own model key</h2>
            <p className="mt-1 text-sm text-black/60">
              Live research runs on your own Azure OpenAI (or OpenAI) account. Your key is stored only in this browser and sent with your requests; this site keeps no key of its own. Sample studios and the Creative Lab samples work without a key.
            </p>
            <label className="mt-4 block text-xs font-medium">Endpoint
              <input className="mt-1 w-full rounded-lg border border-black/15 px-3 py-2 text-sm" placeholder="https://<resource>.services.ai.azure.com/openai/v1  or  https://api.openai.com/v1" value={base} onChange={(e) => setBase(e.target.value)} />
            </label>
            <label className="mt-3 block text-xs font-medium">API key
              <input type="password" autoComplete="off" className="mt-1 w-full rounded-lg border border-black/15 px-3 py-2 text-sm" placeholder={has ? 'Saved (enter to replace)' : 'Paste your key'} value={key} onChange={(e) => setKey(e.target.value)} />
            </label>
            <label className="mt-3 block text-xs font-medium">Model / deployment name
              <input className="mt-1 w-full rounded-lg border border-black/15 px-3 py-2 text-sm" value={model} onChange={(e) => setModel(e.target.value)} />
            </label>
            <p className="mt-2 text-xs text-black/50">Needs a model with the Responses API and web_search tool. A full research run costs roughly $1–2 on your account.</p>
            <div className="mt-5 flex justify-end gap-2">
              {has && <button onClick={clear} className="rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50">Remove key</button>}
              <button onClick={() => setOpen(false)} className="rounded-lg px-3 py-2 text-sm hover:bg-black/5">Cancel</button>
              <button onClick={save} disabled={!base.trim() || !key.trim()} className="rounded-lg bg-black px-3 py-2 text-sm text-white disabled:opacity-40">Save</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
