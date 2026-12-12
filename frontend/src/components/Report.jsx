import { useState } from 'react'

const PLAT = { foodpanda: 'Foodpanda', google_maps: 'Google Maps', tripadvisor: 'TripAdvisor', blog: 'Web', website: 'Website', web: 'Web' }
const TYPE = {
  kitchen: { label: 'Kitchen', icon: '👨‍🍳', color: 'bg-orange-500', soft: 'bg-orange-50 border-orange-200' },
  delivery: { label: 'Delivery', icon: '🛵', color: 'bg-sky-500', soft: 'bg-sky-50 border-sky-200' },
  service: { label: 'Service', icon: '🙋', color: 'bg-violet-500', soft: 'bg-violet-50 border-violet-200' },
  price: { label: 'Price', icon: '💸', color: 'bg-rose-500', soft: 'bg-rose-50 border-rose-200' },
  other: { label: 'Other', icon: '•', color: 'bg-stone-400', soft: 'bg-stone-50 border-stone-200' },
}
const rs = (n) => (n == null ? '–' : `Rs ${Number(n).toLocaleString('en-PK')}`)

function Card({ title, sub, children, className = '' }) {
  return (
    <section className={`rounded-2xl border border-stone-200 bg-white p-6 ${className}`}>
      {title && <h3 className="font-display text-xl">{title}</h3>}
      {sub && <p className="text-sm text-stone-500 mt-0.5">{sub}</p>}
      <div className={title ? 'mt-4' : ''}>{children}</div>
    </section>
  )
}

function Quote({ q }) {
  return (
    <figure className="text-sm">
      <blockquote className="text-stone-800">“{q.quote}”</blockquote>
      <figcaption className="text-xs text-stone-400 mt-0.5">
        {PLAT[q.platform] || q.platform}{q.branch ? ` · ${q.branch}` : ''}{q.dish ? ` · ${q.dish}` : ''}
      </figcaption>
    </figure>
  )
}

export default function Report({ report: r, onAsk, asking }) {
  const [q, setQ] = useState('')
  const stats = r.stats || {}
  const neg = stats.negative_by_type || {}
  const negTotal = Object.values(neg).reduce((a, b) => a + b, 0)
  const focused = r.mode === 'focused'

  return (
    <div className="space-y-6">
      {/* headline */}
      <section className="rounded-2xl bg-ink text-white p-8 relative overflow-hidden">
        <div className="absolute -right-10 -top-10 w-56 h-56 rounded-full bg-saffron/20 blur-2xl" />
        <div className="text-xs uppercase tracking-widest text-saffron">
          {focused ? `Focused · ${r.focus}` : 'Overall report'} · {r.brand}, {r.city}
        </div>
        <h2 className="font-display text-3xl md:text-4xl mt-3 leading-tight max-w-3xl">{r.headline}</h2>
        <p className="text-stone-300 mt-4 max-w-3xl">{r.diagnosis}</p>
        <div className="flex flex-wrap gap-6 mt-6 text-sm">
          {r.scorecard?.map((s) => (
            <div key={s.platform}>
              <div className="text-stone-400 text-xs">{PLAT[s.platform] || s.platform}</div>
              <div className="text-lg">{s.rating ? `★ ${s.rating}` : '—'} <span className="text-stone-400 text-sm">· {s.reviews_collected} reviews read</span></div>
            </div>
          ))}
          <div>
            <div className="text-stone-400 text-xs">Insights</div>
            <div className="text-lg">{stats.total_insights} <span className="text-stone-400 text-sm">· {stats.negative} negative</span></div>
          </div>
        </div>
      </section>

      {/* focused: item card + ranked reasons */}
      {focused && (
        <div className="grid md:grid-cols-[280px_1fr] gap-6">
          <Card title="The item">
            {r.brand_profile?.focus_item ? (
              <dl className="text-sm space-y-2">
                <div className="font-medium text-base">{r.brand_profile.focus_item.name}</div>
                <Row k="Price" v={rs(r.brand_profile.focus_item.price_pkr)} />
                <Row k="Menu position" v={`#${r.brand_profile.focus_item.position} of ${r.brand_profile.focus_item.menu_size}`} />
                <Row k="Category" v={r.brand_profile.focus_item.category || '–'} />
                <Row k="In a deal" v={r.brand_profile.focus_item.in_deal ? 'Yes' : 'No'} />
                <Row k="Review mentions" v={r.focus_insights?.length ?? 0} />
              </dl>
            ) : <p className="text-sm text-stone-500">This is a topic rather than a single menu item. {r.focus_insights?.length ?? 0} matching review mentions found.</p>}
          </Card>
          <Card title="Why, ranked" sub="Most likely reasons first, each with its evidence">
            <ol className="space-y-4">
              {r.ranked_reasons?.map((x, i) => (
                <li key={i} className="flex gap-4">
                  <span className="font-display text-2xl text-saffron w-6">{i + 1}</span>
                  <div className="min-w-0">
                    <div className="font-medium">{x.reason}
                      <span className={`ml-2 text-[10px] uppercase px-1.5 py-0.5 rounded ${x.confidence === 'high' ? 'bg-emerald-50 text-emerald-700' : x.confidence === 'medium' ? 'bg-amber-50 text-amber-700' : 'bg-stone-100 text-stone-500'}`}>{x.confidence}</span>
                    </div>
                    <ul className="mt-1 text-sm text-stone-500 space-y-0.5">{x.evidence.map((e, j) => <li key={j}>· {e}</li>)}</ul>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      )}

      {/* kitchen vs delivery */}
      <Card title="Kitchen vs delivery" sub={`Where the ${negTotal} complaints actually come from`}>
        {negTotal > 0 ? (
          <>
            <div className="flex h-4 rounded-full overflow-hidden">
              {Object.entries(neg).sort((a, b) => b[1] - a[1]).map(([k, v]) => (
                <div key={k} className={TYPE[k]?.color || 'bg-stone-400'} style={{ width: `${(v / negTotal) * 100}%` }} title={`${k}: ${v}`} />
              ))}
            </div>
            <div className="flex flex-wrap gap-4 mt-3 text-sm">
              {Object.entries(neg).sort((a, b) => b[1] - a[1]).map(([k, v]) => (
                <span key={k} className="flex items-center gap-1.5">
                  <span className={`w-2.5 h-2.5 rounded-full ${TYPE[k]?.color}`} />{TYPE[k]?.label || k} <b>{v}</b>
                  <span className="text-stone-400">({Math.round((v / negTotal) * 100)}%)</span>
                </span>
              ))}
            </div>
            <div className="grid md:grid-cols-2 gap-4 mt-5">
              {['kitchen', 'delivery'].map((k) => (
                <div key={k} className={`rounded-xl border p-4 ${TYPE[k].soft}`}>
                  <div className="font-medium text-sm mb-3">{TYPE[k].icon} {TYPE[k].label} complaints · {neg[k] || 0}</div>
                  <div className="space-y-3">
                    {(stats.evidence?.[k] || []).slice(0, 4).map((e, i) => <Quote key={i} q={e} />)}
                    {!(stats.evidence?.[k] || []).length && <p className="text-sm text-stone-500">No complaints here 🎉</p>}
                  </div>
                </div>
              ))}
            </div>
            {['service', 'price'].some((k) => stats.evidence?.[k]?.length) && (
              <div className="grid md:grid-cols-2 gap-4 mt-4">
                {['service', 'price'].filter((k) => stats.evidence?.[k]?.length).map((k) => (
                  <div key={k} className={`rounded-xl border p-4 ${TYPE[k].soft}`}>
                    <div className="font-medium text-sm mb-3">{TYPE[k].icon} {TYPE[k].label} · {neg[k]}</div>
                    <div className="space-y-3">{stats.evidence[k].slice(0, 3).map((e, i) => <Quote key={i} q={e} />)}</div>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : <p className="text-sm text-stone-500">No negative reviews found in the collected data.</p>}
      </Card>

      {/* dish heatmap */}
      {r.dish_heatmap?.length > 0 && (
        <Card title="Dish heatmap" sub="Every dish customers mention: green is loved, red is a problem">
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-2">
            {r.dish_heatmap.map((d) => <DishCell key={d.dish} d={d} />)}
          </div>
        </Card>
      )}

      {/* competitors */}
      {r.competitors?.length > 0 && (
        <Card title="You vs rivals" sub={r.competitor_gaps?.summary}>
          <div className="overflow-x-auto -mx-2">
            <table className="w-full text-sm">
              <thead className="text-xs text-stone-500 text-left">
                <tr className="border-b border-stone-100">
                  <th className="px-2 py-2 font-medium">Restaurant</th><th className="px-2 font-medium">Foodpanda ★</th>
                  <th className="px-2 font-medium">Menu items</th><th className="px-2 font-medium">Median price</th><th className="px-2 font-medium">Median burger</th>
                  <th className="px-2 font-medium">Deals</th>
                  {focused && <th className="px-2 font-medium">Same item</th>}
                </tr>
              </thead>
              <tbody>
                {[{ ...r.brand_profile, you: true }, ...r.competitors].map((c) => (
                  <tr key={c.name} className={`border-b border-stone-50 ${c.you ? 'bg-saffron-soft/50 font-medium' : ''}`}>
                    <td className="px-2 py-2.5">{c.name}{c.you && <span className="ml-1 text-xs text-amber-700">(you)</span>}</td>
                    <td className="px-2">{c.rating ?? '–'} <span className="text-stone-400 text-xs">{c.review_count}</span></td>
                    <td className="px-2">{c.menu_items || '–'}</td>
                    <td className="px-2">{rs(c.median_price)}</td><td className="px-2">{rs(c.median_burger_price)}</td>
                    <td className="px-2">{c.deals}</td>
                    {focused && <td className="px-2 text-xs">{c.focus_item ? <>{c.focus_item.name}<br /><b>{rs(c.focus_item.price_pkr)}</b>{c.focus_item.in_deal ? ' · in deal' : ''} · #{c.focus_item.position}</> : '–'}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {r.competitor_gaps?.gaps?.length > 0 && (
            <div className="grid md:grid-cols-2 gap-3 mt-5">
              {r.competitor_gaps.gaps.slice(0, 6).map((g, i) => (
                <div key={i} className="rounded-xl border border-stone-200 p-4 text-sm">
                  <div className="text-xs text-stone-400 uppercase tracking-wide">{g.competitor} · {g.dimension}</div>
                  <div className="mt-1 font-medium">{g.finding}</div>
                  <div className="text-stone-500 text-xs mt-1">{g.evidence}</div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* fixes */}
      <div>
        <h3 className="font-display text-2xl mb-3">{focused ? 'Fixes for this' : 'Your top 3 fixes'}</h3>
        <div className="grid md:grid-cols-3 gap-4">
          {r.fixes?.slice(0, 3).map((f, i) => (
            <div key={i} className="rounded-2xl border border-stone-200 bg-white p-5 flex flex-col">
              <div className="flex items-center justify-between">
                <span className="font-display text-3xl text-saffron">{i + 1}</span>
                <span className={`text-[10px] uppercase px-2 py-0.5 rounded-full ${f.impact === 'high' ? 'bg-red-50 text-red-700' : f.impact === 'medium' ? 'bg-amber-50 text-amber-700' : 'bg-stone-100 text-stone-500'}`}>{f.impact} impact</span>
              </div>
              <div className="font-medium mt-2">{f.title}</div>
              <p className="text-sm text-stone-500 mt-2">{f.why}</p>
              <p className="text-sm mt-3 rounded-lg bg-emerald-50 text-emerald-900 p-3"><b>Do this:</b> {f.how}</p>
              {f.evidence?.length > 0 && <div className="text-xs text-stone-400 mt-3 space-y-1">{f.evidence.slice(0, 2).map((e, j) => <div key={j}>“{e}”</div>)}</div>}
            </div>
          ))}
        </div>
      </div>

      {/* replies */}
      {r.draft_replies?.length > 0 && (
        <Card title="Draft replies to your worst reviews" sub="Ready to paste; they use the reviewer's own language">
          <div className="space-y-4">
            {r.draft_replies.map((d, i) => <Reply key={i} d={d} />)}
          </div>
        </Card>
      )}

      {/* follow-up */}
      <section className="rounded-2xl border-2 border-dashed border-stone-300 p-6">
        <div className="font-display text-xl">Ask a follow-up</div>
        <p className="text-sm text-stone-500">Starts a focused run on the same data, e.g. “Why isn't my zinger selling?” or “How is the DHA branch doing?”</p>
        <form onSubmit={(e) => { e.preventDefault(); if (q.trim()) { onAsk(q.trim()); setQ('') } }} className="flex gap-2 mt-3">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask about a dish, branch, deal or delivery…"
            className="flex-1 rounded-lg border border-stone-300 px-4 py-3 focus:outline-none focus:ring-2 focus:ring-saffron/50" />
          <button disabled={asking || !q.trim()} className="px-5 rounded-lg bg-ink text-white disabled:opacity-40">Ask</button>
        </form>
      </section>
    </div>
  )
}

function Row({ k, v }) {
  return <div className="flex justify-between border-b border-stone-50 pb-1"><dt className="text-stone-500">{k}</dt><dd className="font-medium">{v}</dd></div>
}

function DishCell({ d }) {
  const [open, setOpen] = useState(false)
  const s = d.score
  const bg = s >= 0.5 ? 'bg-emerald-100 border-emerald-200' : s > 0 ? 'bg-emerald-50 border-emerald-100'
    : s === 0 ? 'bg-amber-50 border-amber-200' : s > -0.5 ? 'bg-red-50 border-red-200' : 'bg-red-100 border-red-300'
  return (
    <button onClick={() => setOpen(!open)} className={`text-left rounded-xl border p-3 ${bg}`}>
      <div className="flex justify-between gap-2">
        <span className="font-medium text-sm">{d.dish}</span>
        <span className="text-xs text-stone-500 whitespace-nowrap">{d.mentions}×</span>
      </div>
      <div className="flex gap-2 text-xs mt-1">
        <span className="text-emerald-700">▲ {d.positive}</span><span className="text-red-700">▼ {d.negative}</span>
        {d.top_issue && <span className="text-stone-500">· {TYPE[d.top_issue]?.icon} {d.top_issue}</span>}
        {d.price_pkr && <span className="ml-auto text-stone-500">{rs(d.price_pkr)}</span>}
      </div>
      {open && <div className="mt-2 space-y-1.5 border-t border-black/5 pt-2">{d.quotes.map((x, i) => <div key={i} className="text-xs text-stone-700">“{x.quote}” <span className="text-stone-400">· {PLAT[x.platform] || x.platform}</span></div>)}</div>}
    </button>
  )
}

function Reply({ d }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="grid md:grid-cols-2 gap-3 text-sm">
      <div className="rounded-xl bg-red-50/60 border border-red-100 p-3 text-stone-700">“{d.review_quote}”</div>
      <div className="rounded-xl bg-stone-50 border border-stone-200 p-3 relative">
        <p className="pr-14">{d.reply}</p>
        <button onClick={() => { navigator.clipboard?.writeText(d.reply); setCopied(true); setTimeout(() => setCopied(false), 1500) }}
          className="absolute top-2 right-2 text-xs text-stone-500 hover:text-ink">{copied ? 'Copied' : 'Copy'}</button>
      </div>
    </div>
  )
}
