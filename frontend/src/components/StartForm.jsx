import { useState } from 'react'

const LINKS = [
  ['website', 'Website'], ['foodpanda', 'Foodpanda'], ['google_maps', 'Google Maps'],
  ['instagram', 'Instagram'], ['facebook', 'Facebook'],
]
const EXAMPLES = ['Daily Deli Co', 'KFC', 'Burger O\'Clock', 'Howdy']

export default function StartForm({ onStart, busy }) {
  const [brand, setBrand] = useState('')
  const [city, setCity] = useState('Lahore')
  const [links, setLinks] = useState({})
  const [open, setOpen] = useState(false)

  const submit = (e) => {
    e.preventDefault()
    if (brand.trim()) onStart(brand.trim(), city.trim() || 'Lahore', links)
  }

  return (
    <main className="max-w-3xl mx-auto px-6 pt-16 pb-24">
      <p className="text-saffron font-medium text-sm tracking-wide uppercase">AI growth agent for restaurants</p>
      <h1 className="font-display text-5xl md:text-6xl leading-[1.05] mt-3 tracking-tight">
        Find out <em className="text-saffron not-italic">why</em> customers stop ordering.
      </h1>
      <p className="text-stone-600 text-lg mt-5 max-w-2xl">
        Zaiqa reads every review you get on Foodpanda, Google and the web, in English and Roman Urdu. It tells you which
        dishes are hurting you, whether the problem is your kitchen or your delivery, and what rivals do better.
      </p>

      <form onSubmit={submit} className="mt-10 rounded-2xl bg-white border border-stone-200 shadow-sm p-6">
        <div className="grid sm:grid-cols-[1fr_180px] gap-4">
          <label className="block">
            <span className="text-sm font-medium text-stone-700">Restaurant / brand name</span>
            <input autoFocus value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="e.g. Daily Deli Co"
              className="mt-1.5 w-full rounded-lg border border-stone-300 px-4 py-3 text-lg focus:outline-none focus:ring-2 focus:ring-saffron/50" />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-stone-700">City</span>
            <input value={city} onChange={(e) => setCity(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-stone-300 px-4 py-3 text-lg focus:outline-none focus:ring-2 focus:ring-saffron/50" />
          </label>
        </div>
        <div className="flex flex-wrap gap-2 mt-3 text-sm">
          <span className="text-stone-400">Try:</span>
          {EXAMPLES.map((x) => (
            <button type="button" key={x} onClick={() => setBrand(x)}
              className="px-2.5 py-0.5 rounded-full bg-stone-100 hover:bg-saffron-soft text-stone-700">{x}</button>
          ))}
        </div>

        <button type="button" onClick={() => setOpen(!open)} className="mt-5 text-sm text-stone-500 hover:text-ink">
          {open ? '−' : '+'} I have links (optional; we will find the rest)
        </button>
        {open && (
          <div className="grid sm:grid-cols-2 gap-3 mt-3">
            {LINKS.map(([k, label]) => (
              <input key={k} placeholder={`${label} URL`} value={links[k] || ''}
                onChange={(e) => setLinks({ ...links, [k]: e.target.value })}
                className="rounded-lg border border-stone-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-saffron/50" />
            ))}
          </div>
        )}

        <button disabled={busy || !brand.trim()}
          className="mt-6 w-full rounded-xl bg-ink text-white py-3.5 font-medium hover:bg-stone-800 disabled:opacity-40">
          {busy ? 'Starting…' : 'Find my pages →'}
        </button>
      </form>

      <div className="grid sm:grid-cols-3 gap-4 mt-10 text-sm">
        {[
          ['🍔', 'Dish heatmap', 'Which items get praised and which get roasted'],
          ['🛵', 'Kitchen vs delivery', 'Is the food the problem, or the ride?'],
          ['⚔️', 'Rival gaps', 'Prices, deals and menu placement versus rivals'],
        ].map(([i, t, d]) => (
          <div key={t} className="rounded-xl border border-stone-200 bg-white/60 p-4">
            <div className="text-xl">{i}</div>
            <div className="font-medium mt-1">{t}</div>
            <div className="text-stone-500">{d}</div>
          </div>
        ))}
      </div>
    </main>
  )
}
