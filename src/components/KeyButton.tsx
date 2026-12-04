'use client'
import { useEffect, useState } from 'react'
import { getByok, setByok, getServices, setServices } from '@/lib/byok'

const input = 'mt-1 w-full rounded-lg border border-[#d6d3d1] bg-[#ffffff] px-3 py-2 text-sm text-[#1c1917] placeholder:text-[#a8a29e] outline-none focus:border-[#1d4ed8]'

export function KeyButton() {
  const [open, setOpen] = useState(false)
  const [has, setHas] = useState(false)
  const [hasSvc, setHasSvc] = useState(false)
  const [base, setBase] = useState('')
  const [key, setKey] = useState('')
  const [model, setModel] = useState('gpt-6.2-sol')
  const [tribeUrl, setTribeUrl] = useState('')
  const [gazeUrl, setGazeUrl] = useState('')
  const [token, setToken] = useState('')

  useEffect(() => {
    const b = getByok()
    setHas(!!b)
    if (b) { setBase(b.base); setModel(b.model) }
    const s = getServices()
    setHasSvc(!!s)
    if (s) { setTribeUrl(s.tribeUrl); setGazeUrl(s.gazeUrl) }
    const show = () => setOpen(true)
    window.addEventListener('agora:needs-key', show)
    return () => window.removeEventListener('agora:needs-key', show)
  }, [])

  const keyReady = !!base.trim() && (!!key.trim() || has)
  const save = () => {
    // LLM key: save when complete (an existing saved key is kept if the field is left blank).
    if (base.trim() && key.trim()) {
      setByok({ base: base.trim(), key: key.trim(), model: model.trim() || 'gpt-6.2-sol' })
      setHas(true)
    } else if (has && base.trim()) {
      const prev = getByok()
      if (prev) setByok({ ...prev, base: base.trim(), model: model.trim() || prev.model })
    }
    // Services: optional; keep the saved token if the field is left blank.
    if (tribeUrl.trim() || gazeUrl.trim()) {
      const prev = getServices()
      setServices({ tribeUrl: tribeUrl.trim(), gazeUrl: gazeUrl.trim(), token: token.trim() || prev?.token || '' })
      setHasSvc(true)
    } else {
      setServices(null)
      setHasSvc(false)
    }
    setKey(''); setToken(''); setOpen(false)
  }
  const clearKey = () => { setByok(null); setHas(false); setKey('') }
  const clearSvc = () => { setServices(null); setHasSvc(false); setTribeUrl(''); setGazeUrl(''); setToken('') }

  const label = has && hasSvc ? '● Key + services set' : has ? '● API key set' : hasSvc ? '● Services set' : 'Keys & services'

  return (
    <>
      <button onClick={() => setOpen(true)} className="fixed bottom-4 right-4 z-50 rounded-full border border-[#e7e5e4] bg-[#ffffff] px-3.5 py-2 text-xs font-medium text-[#1c1917] shadow-[0_4px_16px_rgba(28,25,23,0.10)] hover:bg-[#f5f5f4]">
        {label}
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(28,25,23,0.35)] p-4" onClick={() => setOpen(false)}>
          <div role="dialog" aria-label="Keys and services" className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#e7e5e4] bg-[#ffffff] p-6 text-[#1c1917] shadow-[0_20px_60px_rgba(28,25,23,0.25)]" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-semibold text-[#1c1917]">Bring your own keys & services</h2>
            <p className="mt-1 text-sm text-[#57534e]">
              Everything below is stored only in this browser and sent with your own requests. This site keeps no keys or model services of its own. The sample studio (demo mode) and the Creative Lab samples work without any of this.
            </p>

            <section className="mt-5">
              <div className="flex items-baseline justify-between">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#78716c]">Research model (required for live runs)</h3>
                {has && <button onClick={clearKey} className="text-xs text-[#b91c1c] hover:underline">Remove key</button>}
              </div>
              <label className="mt-2 block text-xs font-medium text-[#1c1917]">Endpoint
                <input className={input} placeholder="https://<resource>.services.ai.azure.com/openai/v1  or  https://api.openai.com/v1" value={base} onChange={(e) => setBase(e.target.value)} />
              </label>
              <label className="mt-3 block text-xs font-medium text-[#1c1917]">API key
                <input type="password" autoComplete="off" className={input} placeholder={has ? 'Saved (enter to replace)' : 'Paste your key'} value={key} onChange={(e) => setKey(e.target.value)} />
              </label>
              <label className="mt-3 block text-xs font-medium text-[#1c1917]">Model / deployment name
                <input className={input} value={model} onChange={(e) => setModel(e.target.value)} />
              </label>
              <p className="mt-2 text-xs text-[#78716c]">Needs the Responses API with the web_search tool. A full research run costs roughly $1–2 on your account.</p>
            </section>

            <section className="mt-6 border-t border-[#e7e5e4] pt-5">
              <div className="flex items-baseline justify-between">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#78716c]">Creative Lab services (optional)</h3>
                {hasSvc && <button onClick={clearSvc} className="text-xs text-[#b91c1c] hover:underline">Remove services</button>}
              </div>
              <p className="mt-1 text-xs text-[#78716c]">Only needed to analyse your own videos and images. Deploy <code className="font-mono text-[#1c1917]">tribe/modal_app.py</code> and <code className="font-mono text-[#1c1917]">tribe/modal_gaze.py</code> from the repo (or any server exposing the same <code className="font-mono text-[#1c1917]">/analyze</code> and <code className="font-mono text-[#1c1917]">/gaze</code> API) and paste the URLs.</p>
              <label className="mt-3 block text-xs font-medium text-[#1c1917]">TRIBE v2 URL (brain reaction, video)
                <input className={input} placeholder="https://<you>--agora-tribe-web.modal.run" value={tribeUrl} onChange={(e) => setTribeUrl(e.target.value)} />
              </label>
              <label className="mt-3 block text-xs font-medium text-[#1c1917]">DeepGaze URL (predicted gaze, images)
                <input className={input} placeholder="https://<you>--agora-gaze-web.modal.run" value={gazeUrl} onChange={(e) => setGazeUrl(e.target.value)} />
              </label>
              <label className="mt-3 block text-xs font-medium text-[#1c1917]">Service token (if your services require one)
                <input type="password" autoComplete="off" className={input} placeholder={hasSvc ? 'Saved (enter to replace)' : 'Bearer token, optional'} value={token} onChange={(e) => setToken(e.target.value)} />
              </label>
              <p className="mt-2 text-xs text-[#78716c]">Must be public https URLs. TRIBE takes about 4 minutes per 20 s clip on a GPU; this site allows up to 5 minutes per request.</p>
            </section>

            <div className="mt-6 flex justify-end gap-2">
              <button onClick={() => setOpen(false)} className="rounded-lg px-3 py-2 text-sm text-[#1c1917] hover:bg-[#f5f5f4]">Cancel</button>
              <button onClick={save} disabled={!keyReady && !tribeUrl.trim() && !gazeUrl.trim() && !has && !hasSvc} className="rounded-lg bg-[#1d4ed8] px-3 py-2 text-sm font-medium text-[#ffffff] disabled:opacity-40">Save</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
