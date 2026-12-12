import { useState } from 'react'

export default function ConfirmCompetitors({ competitors, onConfirm, busy }) {
  const [list, setList] = useState(competitors)
  const [sel, setSel] = useState(() => new Set(competitors.slice(0, 4).map((c) => c.name)))
  const [name, setName] = useState('')

  const toggle = (n) => setSel((p) => { const s = new Set(p); s.has(n) ? s.delete(n) : s.add(n); return s })
  const add = (e) => {
    e.preventDefault()
    const n = name.trim()
    if (!n || list.some((c) => c.name.toLowerCase() === n.toLowerCase())) return
    setList([...list, { name: n, reason: 'Added by you', source: 'user' }])
    setSel((p) => new Set([...p, n]))
    setName('')
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl">Who are you up against?</h2>
        <p className="text-stone-500 mt-1">These rivals sell the same food, in the same area, at a similar price. Keep the ones that matter.</p>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        {list.map((c) => (
          <label key={c.name} className={`rounded-xl border-2 p-4 cursor-pointer bg-white transition ${sel.has(c.name) ? 'border-ink' : 'border-stone-200 opacity-70'}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="font-medium">{c.name}</div>
              <input type="checkbox" className="accent-[#e8890c] mt-1" checked={sel.has(c.name)} onChange={() => toggle(c.name)} />
            </div>
            <div className="flex gap-2 mt-1 text-xs">
              {c.rating && <span className="text-amber-600">★ {c.rating}</span>}
              {c.reviews && <span className="text-stone-400">{c.reviews} reviews</span>}
              {c.price_range && <span className="text-stone-400">· {c.price_range}</span>}
              <span className={`ml-auto px-1.5 rounded ${c.source === 'user' ? 'bg-sky-50 text-sky-700' : 'bg-saffron-soft text-amber-800'}`}>
                {c.source === 'user' ? 'you' : 'AI pick'}</span>
            </div>
            <p className="text-sm text-stone-600 mt-2">{c.reason}</p>
          </label>
        ))}
      </div>
      <form onSubmit={add} className="flex gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Add another rival by name"
          className="flex-1 rounded-lg border border-stone-300 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-saffron/50" />
        <button className="px-4 rounded-lg border border-stone-300 text-sm hover:border-stone-500">Add</button>
      </form>
      <button onClick={() => onConfirm({ competitors: list.filter((c) => sel.has(c.name)).map((c) => c.name) })} disabled={busy}
        className="w-full rounded-xl bg-ink text-white py-3.5 font-medium hover:bg-stone-800 disabled:opacity-40">
        {sel.size ? `Compare with ${sel.size} rival${sel.size === 1 ? '' : 's'} →` : 'Skip comparison →'}
      </button>
    </div>
  )
}
