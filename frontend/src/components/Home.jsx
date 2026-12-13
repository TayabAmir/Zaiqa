import { useState } from 'react'
import { ArrowRight, ChefHat, ChevronDown, Link2, Search, ShieldCheck, Sparkles, Store, Trophy, TriangleAlert, Truck, UtensilsCrossed } from 'lucide-react'
import Header from './Header'
import { Primary, input } from './ui'

const ASK_EXAMPLES = ['Best karahi in Lahore', 'Best biryani in Karachi', 'Reviews about Daily Deli Co', 'Islamabad mein sab se acha pizza', 'Is Burger Lab worth it?']
const LINKS = [['website', 'Website'], ['foodpanda', 'Foodpanda'], ['google_maps', 'Google Maps'], ['instagram', 'Instagram'], ['facebook', 'Facebook']]
const TABS = [['customer', 'Find food', UtensilsCrossed], ['owner', 'For restaurant owners', Store]]
const SOURCES = [['Foodpanda', 'Reviews, menus, deals'], ['Google Maps', 'Ratings and volume'], ['Food guides', 'Blogs and listicles'], ['Reddit', 'Full threads'], ['Social', 'Public post previews']]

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
  const [city, setCity] = useState('')
  const [links, setLinks] = useState({})
  const [open, setOpen] = useState(false)
  const eat = tab === 'customer'

  return (
    <div className="min-h-screen overflow-x-clip">
      <Header onHome={() => {}} onKeys={onKeys} status={status}>
        <span className="hidden md:inline-flex items-center gap-2 text-xs text-muted">
          <span className="size-1.5 rounded-full bg-leaf" aria-hidden="true" />Live web data by Olostep · analysis by Gemini
        </span>
      </Header>

      <main>
        {/* hero */}
        <section className="relative">
          <div className="hero-grid absolute inset-x-0 top-0 h-[680px] pointer-events-none" aria-hidden="true" />
          <div className="relative max-w-4xl mx-auto px-4 sm:px-6 pt-12 sm:pt-20 pb-16 text-center">
            <div role="tablist" aria-label="Who are you?" className="rise inline-flex rounded-full bg-white border border-line shadow-soft p-1 text-sm">
              {TABS.map(([k, t, Icon]) => (
                <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                  className={`inline-flex items-center gap-2 px-4 sm:px-5 min-h-10 rounded-full font-semibold transition-colors duration-150 ${
                    tab === k ? 'bg-ink text-white shadow-soft' : 'text-muted hover:text-ink'}`}>
                  <Icon className="size-4" aria-hidden="true" />{t}
                </button>
              ))}
            </div>

            <h1 key={tab} className="rise font-display font-bold text-[44px] leading-[1.02] sm:text-6xl lg:text-[76px] lg:leading-[0.98] tracking-[-0.035em] mt-8">
              {eat
                ? <>Where should you eat<br /><span className="text-faint">tonight, in <span className="text-saffron">your city</span>?</span></>
                : <>See why customers<br /><span className="text-faint">stop <span className="text-saffron">ordering</span>.</span></>}
            </h1>
            <p className="rise text-lg sm:text-xl text-muted mt-6 max-w-2xl mx-auto [animation-delay:80ms]">
              {eat
                ? <><b className="font-semibold text-ink">Ask in English or Roman Urdu, for any city.</b> Zaiqa reads real Foodpanda, Google, food-blog and Reddit reviews and tells you what to order, and what to skip.</>
                : <><b className="font-semibold text-ink">Every review, dish by dish.</b> Zaiqa shows which dishes hurt you, whether it is your kitchen or your delivery, and what rivals do better.</>}
            </p>

            {eat ? (
              <div className="rise [animation-delay:140ms]">
                <form onSubmit={(e) => { e.preventDefault(); q.trim() && onAsk(q.trim()) }}
                  className="mt-9 mx-auto max-w-2xl flex items-center gap-2 rounded-full bg-white border border-line shadow-lift p-2 pl-5 focus-within:border-saffron/60 focus-within:ring-4 focus-within:ring-saffron/10 transition">
                  <label htmlFor="ask" className="sr-only">Ask about food in your city</label>
                  <Search className="size-5 text-muted shrink-0" aria-hidden="true" />
                  <input id="ask" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Best biryani in Karachi…"
                    className="flex-1 min-w-0 px-1 min-h-12 text-lg bg-transparent" />
                  <Primary disabled={!q.trim()}>Ask <ArrowRight className="size-4" aria-hidden="true" /></Primary>
                </form>
                <div className="flex flex-wrap justify-center gap-2 mt-5 text-sm" aria-label="Example questions">
                  {ASK_EXAMPLES.map((x) => (
                    <button key={x} onClick={() => onAsk(x)}
                      className="px-3.5 min-h-9 rounded-full bg-white/80 border border-line text-muted hover:border-saffron/50 hover:text-saffron transition-colors">{x}</button>
                  ))}
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => { e.preventDefault(); brand.trim() && city.trim() && onOwn(brand.trim(), city.trim(), links) }}
                className="rise [animation-delay:140ms] mt-9 mx-auto max-w-2xl text-left rounded-3xl bg-white border border-line shadow-lift p-5 sm:p-7">
                <div className="grid sm:grid-cols-[minmax(0,1fr)_170px] gap-4">
                  <div>
                    <label htmlFor="brand" className="text-sm font-semibold">Restaurant or brand name</label>
                    <input id="brand" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="e.g. Daily Deli Co" className={`mt-1.5 ${input}`} />
                  </div>
                  <div>
                    <label htmlFor="city" className="text-sm font-semibold">City</label>
                    <input id="city" value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Lahore" className={`mt-1.5 ${input}`} />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-3 text-sm">
                  <span className="text-muted">Try:</span>
                  {['Daily Deli Co', 'KFC', "Burger O'Clock"].map((x) => (
                    <button type="button" key={x} onClick={() => { setBrand(x); city.trim() || setCity('Lahore') }}
                      className="px-3 min-h-9 rounded-full border border-line hover:border-saffron/50 hover:text-saffron transition-colors">{x}</button>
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
                <Primary disabled={!brand.trim() || !city.trim()} className="mt-6 w-full">Find my pages <ArrowRight className="size-4" aria-hidden="true" /></Primary>
              </form>
            )}
            <AccessNote status={status} onKeys={onKeys} />
          </div>
        </section>

        {/* what you get: steps beside an example answer */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-16">
          <div className="showcase rounded-[32px] border border-saffron/10 p-3 sm:p-4">
            <div className="grid lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-3 sm:gap-4">
              <div className="rounded-[24px] bg-white/90 backdrop-blur border border-white p-6 sm:p-8">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-saffron bg-saffron-soft rounded-full px-2.5 py-1">
                  {eat ? 'For people who eat out' : 'For restaurant owners'}
                </span>
                <h2 className="font-display font-bold text-3xl sm:text-4xl tracking-[-0.03em] mt-4 leading-tight">
                  {eat ? <>Evidence first.<br /><span className="text-faint">Opinions second.</span></> : <>Every complaint,<br /><span className="text-faint">traced to its cause.</span></>}
                </h2>
                <ol className="mt-7 space-y-5">
                  {(eat ? EAT : OWN).map(([Icon, t, d], i) => (
                    <li key={t} className="flex gap-4">
                      <span className="grid place-items-center size-11 rounded-2xl bg-saffron-soft text-saffron shrink-0"><Icon className="size-5" aria-hidden="true" /></span>
                      <div>
                        <div className="font-semibold"><span className="text-faint font-mono text-xs mr-2">0{i + 1}</span>{t}</div>
                        <div className="text-muted text-sm mt-0.5">{d}</div>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
              <Preview eat={eat} />
            </div>
          </div>
        </section>

        {/* sources strip */}
        <section aria-label="Where Zaiqa reads" className="max-w-6xl mx-auto px-4 sm:px-6 pb-20">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-px rounded-2xl border border-line bg-line shadow-soft overflow-hidden">
            {SOURCES.map(([t, d], i) => (
              <div key={t} className={`bg-white p-5 text-center ${i === SOURCES.length - 1 ? 'max-lg:col-span-full lg:col-span-1' : ''}`}>
                <div className="font-display font-semibold">{t}</div>
                <div className="text-xs text-muted mt-1">{d}</div>
              </div>
            ))}
          </div>
          <p className="text-center text-xs text-muted mt-8">Built for the Agents at Work hackathon · Public pages only · Every claim backed by a real quote</p>
        </section>
      </main>
    </div>
  )
}

function AccessNote({ status, onKeys }) {
  if (!status || !status.gate || status.can_run && !status.promo_credits) return null
  const text = status.can_run ? `You have ${status.promo_credits} free run${status.promo_credits === 1 ? '' : 's'} left.`
    : 'To run a search, add your own Olostep and Gemini API keys, or a promo code.'
  return (
    <div className={`mt-6 inline-flex rounded-full px-4 py-1.5 text-sm flex-wrap items-center justify-center gap-x-3 gap-y-1 border ${status.can_run ? 'bg-leaf-soft text-leaf border-green-200' : 'bg-saffron-soft text-ink border-saffron/20'}`}>
      <span className="font-medium">{text}</span>
      <button onClick={onKeys} className="font-semibold text-saffron underline underline-offset-2 min-h-8">{status.can_run ? 'Manage keys' : 'Add keys or a promo code'}</button>
    </div>
  )
}

// A small static picture of what an answer looks like, clearly marked as an example.
function Preview({ eat }) {
  return (
    <figure aria-label="Example answer" className="rounded-[24px] panel-ink text-white p-6 sm:p-8">
      <figcaption className="inline-flex items-center gap-1.5 text-xs text-stone-300 rounded-full bg-white/10 px-2.5 py-1"><span className="size-1.5 rounded-full bg-turmeric" aria-hidden="true" />Example answer</figcaption>
      {eat ? (
        <>
          <div className="font-display font-semibold text-2xl mt-4">Best karahi in Lahore</div>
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
          <div className="font-display font-semibold text-2xl mt-4 leading-snug">Your delivery is the problem, not your kitchen.</div>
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
