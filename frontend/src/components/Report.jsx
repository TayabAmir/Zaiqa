import { useState } from 'react'
import {
  ArrowRight, Check, ChefHat, Copy, Flame, HandCoins, Lightbulb, ListOrdered, MessageSquareReply, MessagesSquare,
  Package, Swords, ThumbsDown, ThumbsUp, Truck, UserRound,
} from 'lucide-react'
import { Card, Chip, SourcesStrip, input, rs as money } from './ui'

const PLAT = { foodpanda: 'Foodpanda', google_maps: 'Google Maps', tripadvisor: 'TripAdvisor', blog: 'Web', website: 'Official website', menu_site: 'Menu site', web: 'Web', reddit: 'Reddit' }
const TYPE = {
  kitchen: { label: 'Kitchen', icon: ChefHat, bar: 'bg-orange-500', text: 'text-orange-700', soft: 'bg-orange-50 border-orange-200' },
  delivery: { label: 'Delivery', icon: Truck, bar: 'bg-sky-600', text: 'text-sky-700', soft: 'bg-sky-50 border-sky-200' },
  service: { label: 'Service', icon: UserRound, bar: 'bg-violet-600', text: 'text-violet-700', soft: 'bg-violet-50 border-violet-200' },
  price: { label: 'Price', icon: HandCoins, bar: 'bg-rose-600', text: 'text-rose-700', soft: 'bg-rose-50 border-rose-200' },
  other: { label: 'Other', icon: Package, bar: 'bg-stone-400', text: 'text-stone-600', soft: 'bg-stone-50 border-stone-200' },
}
const rs = (n) => money(n, '–')
const IMPACT = { high: 'chili', medium: 'saffron', low: 'neutral' }

function Quote({ q }) {
  return (
    <figure className="text-sm border-l-2 border-black/10 pl-3">
      <blockquote>“{q.quote}”</blockquote>
      <figcaption className="text-xs text-muted mt-1">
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
  const sorted = Object.entries(neg).sort((a, b) => b[1] - a[1])
  const focused = r.mode === 'focused'

  return (
    <div className="space-y-6">
      {/* headline */}
      <section className="rounded-3xl panel-ink text-white p-6 sm:p-8">
        <div className="text-sm font-semibold text-turmeric">
          {focused ? `Focused · ${r.focus}` : 'Overall report'} · {r.brand}, {r.city}
        </div>
        <h2 className="font-display text-3xl md:text-4xl font-bold mt-3 leading-tight max-w-3xl">{r.headline}</h2>
        <p className="text-stone-300 mt-4 max-w-3xl">{r.diagnosis}</p>
        <dl className="grid grid-cols-2 sm:flex sm:flex-wrap gap-x-10 gap-y-4 mt-7 pt-6 border-t border-white/10">
          {r.scorecard?.map((s) => (
            <div key={s.platform}>
              <dt className="text-stone-400 text-xs">{PLAT[s.platform] || s.platform}</dt>
              <dd className="text-2xl font-semibold mt-0.5">{s.rating ? <><span className="text-turmeric" aria-hidden="true">★</span> {s.rating}</> : '—'}</dd>
              <dd className="text-stone-400 text-xs">{s.reviews_collected ? `${s.reviews_collected} reviews read` : s.rating ? 'rating only' : s.menu_items ? `${s.menu_items} menu items` : 'nothing usable'}</dd>
            </div>
          ))}
          <div>
            <dt className="text-stone-400 text-xs">Insights</dt>
            <dd className="text-2xl font-semibold mt-0.5">{stats.total_insights}</dd>
            <dd className="text-stone-400 text-xs">{stats.negative} negative</dd>
          </div>
        </dl>
      </section>

      {r.limited && (
        <div role="status" className="rounded-xl bg-amber-50 border border-amber-200 text-amber-900 px-4 py-3 text-sm">
          <b>No diagnosis or fixes:</b> they need at least 3 written reviews, and we didn't want to guess. Everything below is what we actually found.
        </div>
      )}

      {/* focused: item card + ranked reasons */}
      {focused && (
        <div className="grid md:grid-cols-[280px_minmax(0,1fr)] gap-6">
          <Card title="The item" icon={Package}>
            {r.brand_profile?.focus_item ? (
              <dl className="text-sm space-y-2">
                <div className="font-semibold text-base">{r.brand_profile.focus_item.name}</div>
                <Row k="Price" v={rs(r.brand_profile.focus_item.price_pkr)} />
                <Row k="Menu position" v={`#${r.brand_profile.focus_item.position} of ${r.brand_profile.focus_item.menu_size}`} />
                <Row k="Category" v={r.brand_profile.focus_item.category || '–'} />
                <Row k="In a deal" v={r.brand_profile.focus_item.in_deal ? 'Yes' : 'No'} />
                <Row k="Review mentions" v={r.focus_insights?.length ?? 0} />
              </dl>
            ) : <p className="text-sm text-muted">This is a topic rather than a single menu item. {r.focus_insights?.length ?? 0} matching review mentions found.</p>}
          </Card>
          <Card title="Why, ranked" icon={ListOrdered} sub="Most likely reasons first, each with its evidence">
            <ol className="space-y-5">
              {r.ranked_reasons?.map((x, i) => (
                <li key={i} className="flex gap-4">
                  <span className="font-display text-2xl font-bold text-saffron w-6 shrink-0">{i + 1}</span>
                  <div className="min-w-0">
                    <div className="font-semibold flex flex-wrap items-center gap-2">{x.reason}
                      <Chip tone={x.confidence === 'high' ? 'leaf' : x.confidence === 'medium' ? 'saffron' : 'neutral'}>{x.confidence} confidence</Chip>
                    </div>
                    <ul className="mt-1.5 text-sm text-muted space-y-1 list-disc pl-4">{x.evidence.map((e, j) => <li key={j}>{e}</li>)}</ul>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      )}

      {/* kitchen vs delivery */}
      <Card title="Kitchen vs delivery" icon={Flame} sub={`Where the ${negTotal} complaints actually come from`}>
        {negTotal > 0 ? (
          <>
            <div className="flex h-5 rounded-full overflow-hidden gap-0.5" role="img"
              aria-label={sorted.map(([k, v]) => `${TYPE[k]?.label || k} ${v}`).join(', ')}>
              {sorted.map(([k, v]) => <div key={k} className={TYPE[k]?.bar || 'bg-stone-400'} style={{ width: `${(v / negTotal) * 100}%` }} />)}
            </div>
            <ul className="flex flex-wrap gap-x-5 gap-y-2 mt-3 text-sm">
              {sorted.map(([k, v]) => {
                const T = TYPE[k] || TYPE.other
                return (
                  <li key={k} className="flex items-center gap-1.5">
                    <T.icon className={`size-4 ${T.text}`} aria-hidden="true" />{T.label} <b>{v}</b>
                    <span className="text-muted">({Math.round((v / negTotal) * 100)}%)</span>
                  </li>
                )
              })}
            </ul>
            <div className="grid md:grid-cols-2 gap-4 mt-5">
              {['kitchen', 'delivery', ...['service', 'price'].filter((k) => stats.evidence?.[k]?.length)].map((k) => {
                const T = TYPE[k]
                const ev = stats.evidence?.[k] || []
                return (
                  <div key={k} className={`rounded-xl border p-4 ${T.soft}`}>
                    <div className="font-semibold text-sm mb-3 flex items-center gap-2"><T.icon className={`size-4 ${T.text}`} aria-hidden="true" />{T.label} complaints · {neg[k] || 0}</div>
                    <div className="space-y-3">
                      {ev.slice(0, k === 'kitchen' || k === 'delivery' ? 4 : 3).map((e, i) => <Quote key={i} q={e} />)}
                      {!ev.length && <p className="text-sm text-muted">No complaints here.</p>}
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        ) : <p className="text-sm text-muted">{stats.total_insights ? 'No negative reviews found in the collected data.' : 'No written reviews were read, so there is nothing to split yet.'}</p>}
      </Card>

      {/* dish heatmap */}
      {r.dish_heatmap?.length > 0 && (
        <Card title="Dish heatmap" icon={ThumbsUp} sub="Every dish customers mention. Green is loved, red is a problem. Tap a dish to read the reviews.">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted mb-3" aria-hidden="true">
            <span>Loved</span>
            {['bg-green-200', 'bg-leaf-soft', 'bg-amber-100', 'bg-chili-soft', 'bg-red-200'].map((c) => <span key={c} className={`w-6 h-3 rounded ${c}`} />)}
            <span>Problem</span>
          </div>
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-2">
            {r.dish_heatmap.map((d) => <DishCell key={d.dish} d={d} />)}
          </div>
        </Card>
      )}

      {/* competitors */}
      {r.competitors?.length > 0 && (
        <Card title="You vs rivals" icon={Swords} sub={r.competitor_gaps?.summary}>
          <p className="text-xs text-muted mb-2">“–” means we couldn't read it, not that it's zero.</p>
          <div className="overflow-x-auto -mx-2">
            <table className="w-full text-sm min-w-[560px]">
              <thead className="text-xs text-muted text-left">
                <tr className="border-b border-line">
                  <th scope="col" className="px-2 py-2 font-semibold">Restaurant</th><th scope="col" className="px-2 font-semibold">Rating ★</th>
                  <th scope="col" className="px-2 font-semibold">Menu items</th><th scope="col" className="px-2 font-semibold">Median price</th>
                  <th scope="col" className="px-2 font-semibold">Median burger</th><th scope="col" className="px-2 font-semibold">Deals</th>
                  {focused && <th scope="col" className="px-2 font-semibold">Same item</th>}
                </tr>
              </thead>
              <tbody>
                {[{ ...r.brand_profile, you: true }, ...r.competitors].map((c) => (
                  <tr key={c.name} className={`border-b border-line/60 ${c.you ? 'bg-saffron-soft font-semibold' : ''}`}>
                    <th scope="row" className="px-2 py-3 text-left font-semibold">{c.name}{c.you && <span className="ml-1.5 text-xs text-saffron">you</span>}
                      {c.you && c.menu_source?.includes('menu_site') && !c.menu_source.includes('foodpanda') && <span className="block text-xs font-normal text-muted">menu from a third-party menu site</span>}</th>
                    <td className="px-2">{c.rating ?? '–'} <span className="text-muted text-xs font-normal">{c.review_count}</span></td>
                    <td className="px-2">{c.menu_items ?? '–'}</td>
                    <td className="px-2">{rs(c.median_price)}</td><td className="px-2">{rs(c.median_burger_price)}</td>
                    <td className="px-2">{c.deals ?? '–'}</td>
                    {focused && <td className="px-2 text-xs">{c.focus_item ? <>{c.focus_item.name}<br /><b>{rs(c.focus_item.price_pkr)}</b>{c.focus_item.in_deal ? ' · in deal' : ''} · #{c.focus_item.position}</> : '–'}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {r.competitor_gaps?.gaps?.length > 0 && (
            <div className="grid md:grid-cols-2 gap-3 mt-5">
              {r.competitor_gaps.gaps.slice(0, 6).map((g, i) => (
                <div key={i} className="rounded-xl border border-line p-4 text-sm">
                  <div className="text-xs font-semibold text-saffron">{g.competitor} · {g.dimension}</div>
                  <div className="mt-1 font-semibold">{g.finding}</div>
                  <div className="text-muted text-xs mt-1.5">{g.evidence}</div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* fixes */}
      {r.fixes?.length > 0 && <section>
        <h3 className="font-display text-2xl font-bold mb-3 flex items-center gap-2"><Lightbulb className="size-6 text-saffron" aria-hidden="true" />{focused ? 'Fixes for this' : 'Your top 3 fixes'}</h3>
        <ol className="grid md:grid-cols-3 gap-4">
          {r.fixes?.slice(0, 3).map((f, i) => (
            <li key={i} className="rounded-2xl border border-line bg-white shadow-soft p-5 flex flex-col">
              <div className="flex items-center justify-between">
                <span className="grid place-items-center size-9 rounded-full bg-ink text-white font-display font-bold">{i + 1}</span>
                <Chip tone={IMPACT[f.impact] || 'neutral'}>{f.impact} impact</Chip>
              </div>
              <div className="font-semibold text-lg mt-3 leading-snug">{f.title}</div>
              <p className="text-sm text-muted mt-2">{f.why}</p>
              <div className="text-sm mt-4 rounded-xl bg-leaf-soft p-3.5 flex gap-2">
                <Check className="size-4 text-leaf shrink-0 mt-0.5" aria-hidden="true" /><span><b className="text-leaf">Do this:</b> {f.how}</span>
              </div>
              {f.evidence?.length > 0 && <div className="text-xs text-muted mt-3 space-y-1">{f.evidence.slice(0, 2).map((e, j) => <p key={j}>“{e}”</p>)}</div>}
            </li>
          ))}
        </ol>
      </section>}

      {/* replies */}
      {r.draft_replies?.length > 0 && (
        <Card title="Draft replies to your worst reviews" icon={MessageSquareReply} sub="Ready to paste; they use the reviewer's own language">
          <div className="space-y-4">{r.draft_replies.map((d, i) => <Reply key={i} d={d} />)}</div>
        </Card>
      )}

      <SourcesStrip read={(r.scorecard || []).map((s) => `${PLAT[s.platform] || s.platform} (${s.reviews_collected ? `${s.reviews_collected} reviews` : 'rating only'})`)} />

      {/* follow-up */}
      <section className="rounded-2xl border-2 border-dashed border-saffron/50 bg-saffron-soft p-5 sm:p-6">
        <h3 className="font-display text-xl font-bold flex items-center gap-2"><MessagesSquare className="size-5 text-saffron" aria-hidden="true" />Ask a follow-up</h3>
        <p className="text-sm text-muted mt-1">Starts a focused run on the same data, e.g. “Why isn't my zinger selling?” or “How is the DHA branch doing?”</p>
        <form onSubmit={(e) => { e.preventDefault(); if (q.trim()) { onAsk(q.trim()); setQ('') } }} className="flex gap-2 mt-4">
          <label htmlFor="followup" className="sr-only">Follow-up question</label>
          <input id="followup" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask about a dish, branch, deal or delivery…" className={`${input} flex-1`} />
          <button disabled={asking || !q.trim()}
            className="inline-flex items-center gap-1.5 px-5 min-h-12 rounded-full bg-saffron text-white font-semibold shadow-glow hover:bg-saffron-deep transition-colors disabled:opacity-40 disabled:shadow-none disabled:hover:bg-saffron">
            Ask <ArrowRight className="size-4" aria-hidden="true" />
          </button>
        </form>
      </section>
    </div>
  )
}

function Row({ k, v }) {
  return <div className="flex justify-between gap-3 border-b border-line pb-1.5"><dt className="text-muted">{k}</dt><dd className="font-semibold text-right">{v}</dd></div>
}

function DishCell({ d }) {
  const [open, setOpen] = useState(false)
  const s = d.score
  const bg = s >= 0.5 ? 'bg-green-200/60 border-green-300' : s > 0 ? 'bg-leaf-soft border-green-200'
    : s === 0 ? 'bg-amber-50 border-amber-200' : s > -0.5 ? 'bg-chili-soft border-red-200' : 'bg-red-200/60 border-red-300'
  const Issue = TYPE[d.top_issue]?.icon
  return (
    <button onClick={() => setOpen(!open)} aria-expanded={open} className={`text-left rounded-xl border p-3.5 transition-colors hover:border-ink ${bg}`}>
      <div className="flex justify-between gap-2">
        <span className="font-semibold text-sm">{d.dish}</span>
        <span className="text-xs text-muted whitespace-nowrap">{d.mentions} mentions</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs mt-1.5">
        <span className="inline-flex items-center gap-1 text-leaf"><ThumbsUp className="size-3.5" aria-hidden="true" />{d.positive}</span>
        <span className="inline-flex items-center gap-1 text-chili"><ThumbsDown className="size-3.5" aria-hidden="true" />{d.negative}</span>
        {d.top_issue && <span className="inline-flex items-center gap-1 text-muted">{Issue && <Issue className="size-3.5" aria-hidden="true" />}{d.top_issue}</span>}
        {d.price_pkr && <span className="ml-auto text-muted">{rs(d.price_pkr)}</span>}
      </div>
      {open && (
        <div className="mt-3 space-y-2 border-t border-black/10 pt-2.5">
          {d.quotes.map((x, i) => <p key={i} className="text-xs">“{x.quote}” <span className="text-muted">· {PLAT[x.platform] || x.platform}</span></p>)}
        </div>
      )}
    </button>
  )
}

function Reply({ d }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try { await navigator.clipboard.writeText(d.reply); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch { /* clipboard blocked */ }
  }
  return (
    <div className="grid md:grid-cols-2 gap-3 text-sm">
      <div className="rounded-xl bg-chili-soft border border-red-200 p-4">
        <div className="text-xs font-semibold text-chili mb-1">Review</div>“{d.review_quote}”
      </div>
      <div className="rounded-xl bg-white border border-line p-4">
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs font-semibold text-leaf">Your reply</span>
          <button onClick={copy} aria-live="polite"
            className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 min-h-8 rounded-lg hover:bg-stone-100">
            {copied ? <><Check className="size-3.5 text-leaf" aria-hidden="true" />Copied</> : <><Copy className="size-3.5" aria-hidden="true" />Copy</>}
          </button>
        </div>
        <p>{d.reply}</p>
      </div>
    </div>
  )
}
