import { useState } from 'react'
import { ArrowRight, Plus } from 'lucide-react'
import { Chip, Primary, Stars, input } from './ui'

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
        <h2 className="font-display text-3xl sm:text-4xl font-bold">Who are you up against?</h2>
        <p className="text-muted mt-2">These rivals sell the same food, in the same area, at a similar price. Keep the ones that matter.</p>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        {list.map((c) => (
          <label key={c.name} className={`rounded-2xl border-2 p-4 sm:p-5 bg-white transition-colors ${sel.has(c.name) ? 'border-ink' : 'border-line hover:border-stone-400'}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="font-semibold text-lg">{c.name}</div>
              <input type="checkbox" className="accent-[#c2410c] size-5 mt-1 shrink-0" checked={sel.has(c.name)} onChange={() => toggle(c.name)} />
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-sm">
              <Stars rating={c.rating} />
              {c.reviews && <span className="text-muted">{c.reviews} reviews</span>}
              {c.price_range && <span className="text-muted">· {c.price_range}</span>}
              <span className="ml-auto">{c.source === 'user' ? <Chip tone="sky">Added by you</Chip> : <Chip tone="saffron">AI pick</Chip>}</span>
            </div>
            <p className="text-sm text-muted mt-2">{c.reason}</p>
          </label>
        ))}
      </div>
      <form onSubmit={add} className="flex gap-2">
        <label htmlFor="rival" className="sr-only">Add another rival by name</label>
        <input id="rival" value={name} onChange={(e) => setName(e.target.value)} placeholder="Add another rival by name" className={`${input} text-sm flex-1`} />
        <button className="inline-flex items-center gap-1.5 px-4 min-h-12 rounded-xl border border-line bg-white text-sm font-semibold hover:border-ink transition-colors">
          <Plus className="size-4" aria-hidden="true" />Add
        </button>
      </form>
      <Primary onClick={() => onConfirm({ competitors: list.filter((c) => sel.has(c.name)).map((c) => c.name) })} disabled={busy} className="w-full">
        {sel.size ? `Compare with ${sel.size} rival${sel.size === 1 ? '' : 's'}` : 'Skip comparison'} <ArrowRight className="size-4" aria-hidden="true" />
      </Primary>
    </div>
  )
}
