import { useState } from 'react'

const ICON = { foodpanda: '🐼', google_maps: '📍', tripadvisor: '🦉', website: '🌐', blog: '📝', instagram: '📸', facebook: '👥' }
const LABEL = { foodpanda: 'Foodpanda', google_maps: 'Google Maps', tripadvisor: 'TripAdvisor', website: 'Website', blog: 'Blogs & listings', instagram: 'Instagram', facebook: 'Facebook' }
const FOCUS_IDEAS = ["Why isn't my zinger burger selling?", 'Delivery time complaints', 'How is the DHA branch doing?', 'Is my family deal worth it?']

export default function ConfirmSources({ brand, sources, onConfirm, busy }) {
  const [sel, setSel] = useState(() => new Set(sources.filter((s) => s.confirmed).map((s) => s.id)))
  const [extra, setExtra] = useState('')
  const [mode, setMode] = useState('overall')
  const [focus, setFocus] = useState('')
  const [compMode, setCompMode] = useState('ai')
  const [comps, setComps] = useState('')

  const groups = sources.reduce((acc, s) => ((acc[s.platform] ||= []).push(s), acc), {})
  const toggle = (id) => setSel((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n })
  const setGroup = (items, on) => setSel((p) => { const n = new Set(p); items.forEach((s) => s.supported && (on ? n.add(s.id) : n.delete(s.id))); return n })

  const submit = () => onConfirm({
    source_ids: [...sel],
    extra_urls: extra.split(/\s+/).filter((u) => u.startsWith('http')),
    mode, focus: mode === 'focused' ? focus.trim() : null,
    competitor_mode: compMode,
    competitors: comps.split(',').map((c) => c.trim()).filter(Boolean),
  })

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl">Is this you?</h2>
        <p className="text-stone-500 mt-1">
          We found these pages for <b className="text-ink">{brand}</b>. Untick anything that isn't yours and choose your branches.
        </p>
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white divide-y divide-stone-100">
        {Object.entries(groups).map(([plat, items]) => (
          <div key={plat} className="p-4">
            <div className="flex items-center justify-between mb-2">
              <div className="font-medium">{ICON[plat] || '🔗'} {LABEL[plat] || plat}
                <span className="text-stone-400 text-sm font-normal ml-2">{items.length}</span></div>
              {items.length > 2 && items.some((s) => s.supported) && (
                <div className="text-xs space-x-3 text-stone-500">
                  <button onClick={() => setGroup(items, true)} className="hover:text-ink">all</button>
                  <button onClick={() => setGroup(items, false)} className="hover:text-ink">none</button>
                </div>
              )}
            </div>
            <div className={plat === 'foodpanda' ? 'grid sm:grid-cols-2 lg:grid-cols-3 gap-2' : 'space-y-1.5'}>
              {items.map((s) => (
                <label key={s.id} className={`flex items-start gap-3 rounded-lg border px-3 py-2 text-sm cursor-pointer transition ${
                  !s.supported ? 'opacity-50 cursor-not-allowed border-stone-100' : sel.has(s.id)
                    ? 'border-saffron bg-saffron-soft/60' : 'border-stone-200 hover:border-stone-300'}`}>
                  <input type="checkbox" className="mt-0.5 accent-[#e8890c]" disabled={!s.supported}
                    checked={sel.has(s.id)} onChange={() => toggle(s.id)} />
                  <span className="min-w-0">
                    <span className="block font-medium truncate">
                      {s.branch || s.title || new URL(s.url).hostname}
                      {s.rating && <span className="ml-2 text-amber-600">★ {s.rating}</span>}
                      {s.review_count && <span className="text-stone-400 font-normal"> ({s.review_count})</span>}
                    </span>
                    <a href={s.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}
                      className="block text-xs text-stone-400 truncate hover:text-stone-600">{s.url.replace(/^https?:\/\/(www\.)?/, '')}</a>
                    {s.note && <span className="block text-xs text-stone-500 mt-0.5">{s.note}</span>}
                  </span>
                </label>
              ))}
            </div>
          </div>
        ))}
        <div className="p-4">
          <input value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Missing a page? Paste its URL here"
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-saffron/50" />
        </div>
      </div>

      <div>
        <h3 className="font-display text-2xl">What do you want to know?</h3>
        <div className="grid sm:grid-cols-2 gap-3 mt-3">
          {[['overall', '📊 Overall', 'How is my brand doing? Dish heatmap, kitchen vs delivery, top 3 fixes.'],
            ['focused', '🔎 Focused', "One item or topic, e.g. 'Why isn't my zinger selling?'"]].map(([k, t, d]) => (
            <button key={k} onClick={() => setMode(k)}
              className={`text-left rounded-xl border-2 p-4 transition ${mode === k ? 'border-ink bg-white' : 'border-stone-200 bg-white/50 hover:border-stone-300'}`}>
              <div className="font-medium">{t}</div><div className="text-sm text-stone-500 mt-1">{d}</div>
            </button>
          ))}
        </div>
        {mode === 'focused' && (
          <div className="mt-3">
            <input autoFocus value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="Ask about a dish, branch, deal or delivery…"
              className="w-full rounded-lg border border-stone-300 px-4 py-3 focus:outline-none focus:ring-2 focus:ring-saffron/50" />
            <div className="flex flex-wrap gap-2 mt-2">
              {FOCUS_IDEAS.map((f) => <button key={f} onClick={() => setFocus(f)} className="text-xs px-2.5 py-1 rounded-full bg-stone-100 hover:bg-saffron-soft">{f}</button>)}
            </div>
          </div>
        )}
      </div>

      <div>
        <h3 className="font-display text-2xl">Competitors</h3>
        <div className="flex gap-2 mt-3">
          {[['ai', '✨ Suggest rivals for me'], ['user', "✍️ I'll name them"]].map(([k, t]) => (
            <button key={k} onClick={() => setCompMode(k)}
              className={`px-4 py-2 rounded-full text-sm border ${compMode === k ? 'bg-ink text-white border-ink' : 'border-stone-300 hover:border-stone-500'}`}>{t}</button>
          ))}
        </div>
        {compMode === 'user' && (
          <input value={comps} onChange={(e) => setComps(e.target.value)} placeholder="Comma separated, e.g. Burger O'Clock, Johnny & Jugnu"
            className="mt-3 w-full rounded-lg border border-stone-300 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-saffron/50" />
        )}
      </div>

      <button onClick={submit} disabled={busy || sel.size === 0 || (mode === 'focused' && !focus.trim())}
        className="w-full rounded-xl bg-ink text-white py-3.5 font-medium hover:bg-stone-800 disabled:opacity-40">
        Analyse {sel.size} source{sel.size === 1 ? '' : 's'} →
      </button>
    </div>
  )
}
