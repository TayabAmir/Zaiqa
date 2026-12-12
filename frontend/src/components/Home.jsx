import { useState } from 'react'
import { ArrowRight, ChefHat, ChevronDown, Link2, Search, ShieldCheck, Sparkles, Store, Trophy, TriangleAlert, Truck, UtensilsCrossed } from 'lucide-react'
import Header from './Header'
import { Primary, input } from './ui'

const ASK_EXAMPLES = ['Best karahi in Lahore', 'Reviews about Daily Deli Co', 'Best zinger burger in DHA under 800', 'Lahore mein sab se acha biryani', 'Is Burger Lab worth it?']
const LINKS = [['website', 'Website'], ['foodpanda', 'Foodpanda'], ['google_maps', 'Google Maps'], ['instagram', 'Instagram'], ['facebook', 'Facebook']]
const TABS = [['customer', 'Find food', UtensilsCrossed], ['owner', 'For restaurant owners', Store]]

const EAT = [
  [Trophy, 'Ranked by evidence', 'Real review mentions, ratings and volume. No paid spots.'],
  [UtensilsCrossed, 'What to order', 'The exact dish and price people rave about.'],
  [TriangleAlert, 'Honest caveats', 'Slow delivery or small portions: you hear it first.'],
]
const OWN = [
  [ChefHat, 'Kitchen or delivery?', 'Every complaint sorted by where it really comes from.'],
  [Sparkles, 'Dish by dish', 'A heatmap of what customers love and what they send back.'],
  [ShieldCheck, 'Rivals and fixes', 'What competitors do better, and your top 3 fixes.'],
]

export default function Home({ onAsk, onOwn, onKeys, status }) {
  const [tab, setTab] = useState('customer')
  const [q, setQ] = useState('')
  const [brand, setBrand] = useState('')
  const [city, setCity] = useState('Lahore')
  const [links, setLinks] = useState({})
  const [open, setOpen] = useState(false)
  const eat = tab === 'customer'

  return (
    <div className="min-h-screen">
      <Header onHome={() => {}} onKeys={onKeys} status={status}>
        <button onClick={() => setTab(eat ? 'owner' : 'customer')}
          className="hidden sm:inline-flex items-center gap-2 text-sm font-medium px-4 min-h-10 rounded-full border border-line bg-white hover:border-ink transition-colors">
          {eat ? <><Store className="size-4" aria-hidden="true" />I own a restaurant</> : <><UtensilsCrossed className="size-4" aria-hidden="true" />I want to eat</>}
        </button>
      </Header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 sm:pt-16 pb-24">
        <div role="tablist" aria-label="Who are you?" className="inline-flex rounded-full bg-white border border-line p-1 text-sm mb-8">
          {TABS.map(([k, t, Icon]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={`inline-flex items-center gap-2 px-4 min-h-10 rounded-full font-medium transition-colors duration-150 ${
                tab === k ? 'bg-ink text-white' : 'text-muted hover:text-ink'}`}>
              <Icon className="size-4" aria-hidden="true" />{t}
            </button>
          ))}
        </div>

        <div className="grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-10 lg:gap-14 items-start">
          <div className="min-w-0">
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[56px] font-bold leading-[1.05]">
              {eat ? 'Where should you eat tonight?' : 'Find out why customers stop ordering.'}
            </h1>
            <p className="text-muted text-lg mt-5 max-w-xl">
              {eat
                ? 'Ask anything, in English or Roman Urdu. Zaiqa reads real Foodpanda, Google, food-blog and Reddit reviews and tells you what to order, and what to avoid.'
                : 'Zaiqa reads every review you get on Foodpanda, Google and the web. It shows which dishes hurt you, whether it is your kitchen or your delivery, and what rivals do better.'}
            </p>

            {eat ? (
              <>
                <form onSubmit={(e) => { e.preventDefault(); q.trim() && onAsk(q.trim()) }}
                  className="mt-8 flex gap-2 rounded-2xl bg-white border-2 border-ink p-2 focus-within:border-saffron transition-colors">
                  <label htmlFor="ask" className="sr-only">Ask about food in Lahore</label>
                  <Search className="size-5 text-muted self-center ml-2 shrink-0" aria-hidden="true" />
                  <input id="ask" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Best karahi in Lahore…"
                    className="flex-1 min-w-0 px-2 min-h-12 text-lg bg-transparent" />
                  <Primary disabled={!q.trim()}>Ask</Primary>
                </form>
                <div className="flex flex-wrap gap-2 mt-4 text-sm" aria-label="Example questions">
                  {ASK_EXAMPLES.map((x) => (
                    <button key={x} onClick={() => onAsk(x)}
                      className="px-3.5 min-h-10 rounded-full bg-white border border-line hover:border-saffron hover:text-saffron transition-colors">{x}</button>
                  ))}
                </div>
              </>
            ) : (
              <form onSubmit={(e) => { e.preventDefault(); brand.trim() && onOwn(brand.trim(), city.trim() || 'Lahore', links) }}
                className="mt-8 rounded-2xl bg-white border border-line p-5 sm:p-6">
                <div className="grid sm:grid-cols-[minmax(0,1fr)_170px] gap-4">
                  <div>
                    <label htmlFor="brand" className="text-sm font-semibold">Restaurant or brand name</label>
                    <input id="brand" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="e.g. Daily Deli Co" className={`mt-1.5 ${input}`} />
                  </div>
                  <div>
                    <label htmlFor="city" className="text-sm font-semibold">City</label>
                    <input id="city" value={city} onChange={(e) => setCity(e.target.value)} className={`mt-1.5 ${input}`} />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-3 text-sm">
                  <span className="text-muted">Try:</span>
                  {['Daily Deli Co', 'KFC', "Burger O'Clock"].map((x) => (
                    <button type="button" key={x} onClick={() => setBrand(x)}
                      className="px-3 min-h-9 rounded-full bg-stone-100 hover:bg-saffron-soft hover:text-saffron transition-colors">{x}</button>
                  ))}
                </div>
                <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
                  className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink min-h-10">
                  <Link2 className="size-4" aria-hidden="true" />I have links (optional; we find the rest)
                  <ChevronDown className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
                {open && (
                  <div className="grid sm:grid-cols-2 gap-3 mt-2">
                    {LINKS.map(([k, label]) => (
                      <div key={k}>
                        <label htmlFor={`link-${k}`} className="text-xs font-semibold text-muted">{label}</label>
                        <input id={`link-${k}`} placeholder="https://…" value={links[k] || ''} onChange={(e) => setLinks({ ...links, [k]: e.target.value })}
                          className={`mt-1 ${input} text-sm min-h-11`} />
                      </div>
                    ))}
                  </div>
                )}
                <Primary disabled={!brand.trim()} className="mt-6 w-full">Find my pages <ArrowRight className="size-4" aria-hidden="true" /></Primary>
              </form>
            )}
          </div>

          <Preview eat={eat} />
        </div>
        <AccessNote status={status} onKeys={onKeys} />

        <ul className="grid sm:grid-cols-3 gap-4 mt-14">
          {(eat ? EAT : OWN).map(([Icon, t, d]) => (
            <li key={t} className="rounded-2xl border border-line bg-white p-5">
              <span className="grid place-items-center size-10 rounded-xl bg-saffron-soft text-saffron"><Icon className="size-5" aria-hidden="true" /></span>
              <div className="font-semibold mt-3">{t}</div>
              <div className="text-muted text-sm mt-1">{d}</div>
            </li>
          ))}
        </ul>
      </main>
    </div>
  )
}

function AccessNote({ status, onKeys }) {
  if (!status || !status.gate || status.can_run && !status.promo_credits) return null
  const text = status.can_run ? `You have ${status.promo_credits} free run${status.promo_credits === 1 ? '' : 's'} left from your promo code.`
    : 'To run a search, add your own Olostep and Gemini API keys, or a promo code.'
  return (
    <div className={`mt-6 rounded-xl px-4 py-3 text-sm flex flex-wrap items-center gap-x-3 gap-y-1 ${status.can_run ? 'bg-leaf-soft text-leaf' : 'bg-saffron-soft text-ink'}`}>
      <span className="font-medium">{text}</span>
      <button onClick={onKeys} className="font-semibold text-saffron underline underline-offset-2 min-h-8">{status.can_run ? 'Manage keys' : 'Add keys or a promo code'}</button>
    </div>
  )
}

// A small static picture of what an answer looks like, clearly marked as an example.
function Preview({ eat }) {
  return (
    <figure aria-label="Example answer" className="hidden lg:block rounded-3xl bg-ink text-white p-6">
      <figcaption className="text-xs text-stone-400">Example answer</figcaption>
      {eat ? (
        <>
          <div className="font-display text-2xl mt-2">Best karahi in Lahore</div>
          <ol className="mt-5 space-y-3">
            {[['Chatkhara Restaurant', '4.9', 'Mutton karahi', 92], ['Nou Lakha Bar B Q & Karahi', '4.7', 'Chicken karahi', 78], ['Saadi Butt Karahi', '4.3', 'Butt karahi, half', 64]].map(([n, r, d, w], i) => (
              <li key={n} className={`rounded-2xl p-4 ${i === 0 ? 'bg-white text-ink' : 'bg-white/5'}`}>
                <div className="flex items-baseline gap-3">
                  <span className={`font-display text-2xl ${i === 0 ? 'text-saffron' : 'text-turmeric'}`}>{i + 1}</span>
                  <span className="font-semibold flex-1 min-w-0 truncate">{n}</span>
                  <span className="text-sm"><span className={i === 0 ? 'text-amber-600' : 'text-turmeric'} aria-hidden="true">★</span> {r}</span>
                </div>
                <div className={`text-sm mt-1 ${i === 0 ? 'text-muted' : 'text-stone-400'}`}>Order: {d}</div>
                <div className={`h-1.5 rounded-full mt-3 ${i === 0 ? 'bg-stone-100' : 'bg-white/10'}`} aria-hidden="true">
                  <div className={`h-full rounded-full ${i === 0 ? 'bg-saffron' : 'bg-turmeric'}`} style={{ width: `${w}%` }} />
                </div>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <>
          <div className="font-display text-2xl mt-2 leading-snug">Your delivery is the problem, not your kitchen.</div>
          <div className="mt-6 text-sm text-stone-300">Where complaints come from</div>
          <div className="flex h-3 rounded-full overflow-hidden mt-2" aria-hidden="true">
            <div className="bg-sky-400" style={{ width: '58%' }} /><div className="bg-turmeric" style={{ width: '27%' }} /><div className="bg-violet-400" style={{ width: '15%' }} />
          </div>
          <div className="flex flex-wrap gap-4 mt-3 text-sm text-stone-300">
            <span className="inline-flex items-center gap-1.5"><Truck className="size-4 text-sky-400" aria-hidden="true" />Delivery 58%</span>
            <span className="inline-flex items-center gap-1.5"><ChefHat className="size-4 text-turmeric" aria-hidden="true" />Kitchen 27%</span>
            <span>Service 15%</span>
          </div>
          <div className="mt-6 rounded-2xl bg-white text-ink p-4">
            <div className="text-xs font-semibold text-saffron">Fix 1 · high impact</div>
            <div className="font-semibold mt-1">Seal and insulate burger packaging</div>
            <p className="text-sm text-muted mt-1">“Taste kamaal tha but rider ne 1 ghanta laga diya, sab thanda.”</p>
          </div>
        </>
      )}
    </figure>
  )
}
