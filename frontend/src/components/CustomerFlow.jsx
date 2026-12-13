import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight, ExternalLink, Heart, MapPin, MessageCircle, Newspaper, Scale, Search, Store, ThumbsDown, ThumbsUp,
  TriangleAlert, UtensilsCrossed,
} from 'lucide-react'
import { api } from '../api'
import Header from './Header'
import ActivityFeed from './ActivityFeed'
import { Card, Chip, ErrorBox, RunError, SourcesStrip, Spinner, Stars, rs } from './ui'

export default function CustomerFlow({ query, city, onHome, onAsk, onOwn, onKeys, status, onUsed }) {
  const [run, setRun] = useState(null)
  const [error, setError] = useState(null)
  const [q, setQ] = useState(query)
  const asked = useRef(null) // one request even under StrictMode double effects

  useEffect(() => {
    let stop = false
    const poll = async (id) => {
      try {
        const r = await api.get(id)
        if (stop) return
        setRun(r)
        if (r.status === 'running') setTimeout(() => poll(id), 1000)
      } catch (e) { if (!stop) setError(e) }
    }
    asked.current ||= api.ask(query, city)
    asked.current.then(({ id }) => { onUsed?.(); poll(id) }).catch((e) => setError(e))
    return () => { stop = true }
  }, [query, city]) // eslint-disable-line react-hooks/exhaustive-deps

  const a = run?.status === 'done' ? run.report : null

  return (
    <div className="min-h-screen">
      <Header onHome={onHome} onKeys={onKeys} status={status}>
        <form onSubmit={(e) => { e.preventDefault(); q.trim() && q.trim() !== query && onAsk(q.trim()) }}
          className="flex-1 max-w-xl flex items-center gap-1 rounded-full border border-line bg-white pl-3 pr-1 focus-within:border-saffron transition-colors">
          <Search className="size-4 text-muted shrink-0" aria-hidden="true" />
          <label htmlFor="ask-again" className="sr-only">Ask another question</label>
          <input id="ask-again" value={q} onChange={(e) => setQ(e.target.value)} className="flex-1 min-w-0 bg-transparent px-2 min-h-10 text-sm" />
          <button className="px-4 min-h-8 rounded-full bg-saffron text-white text-sm font-semibold hover:bg-saffron-deep transition-colors">Ask</button>
        </form>
      </Header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 grid lg:grid-cols-[minmax(0,1fr)_320px] gap-8 items-start">
        <section className="min-w-0">
          {error && <RunError error={error} onKeys={onKeys} />}
          {!error && run?.status === 'error' && <ErrorBox detail={run.error} />}
          {!a && !error && run?.status !== 'error' && <Spinner title={`“${query}”`} msg={run?.logs?.at(-1)?.msg || 'Thinking…'} />}
          {a?.type === 'find' && <FindAnswer a={a} onAsk={onAsk} />}
          {a?.type === 'lookup' && <LookupAnswer a={a} onOwn={onOwn} onAsk={onAsk} />}
        </section>
        <ActivityFeed run={run} />
      </main>
    </div>
  )
}

function FindAnswer({ a, onAsk }) {
  const it = a.intent || {}
  return (
    <div className="space-y-5">
      <div>
        <div className="text-sm font-semibold text-saffron">
          Best {it.dish}{it.area ? ` in ${it.area}` : ''}, {it.city}{it.budget_pkr ? ` · under ${rs(it.budget_pkr)}` : ''}
        </div>
        <h2 className="font-display text-3xl sm:text-4xl font-bold mt-1">{a.results.length ? `Top ${a.results.length} picks, ranked by real reviews` : 'Nothing found'}</h2>
        {a.method && <p className="text-sm text-muted mt-2 max-w-3xl">{a.method}</p>}
        {a.note && <p className="text-sm text-muted mt-1">{a.note}</p>}
      </div>

      <ol className="space-y-4">
        {a.results.map((r, i) => (
          <li key={r.name} className={`rounded-2xl bg-white shadow-soft p-5 sm:p-6 ${i === 0 ? 'border-2 border-saffron shadow-lift' : 'border border-line'}`}>
            <div className="flex items-start gap-4">
              <div className={`grid place-items-center size-11 rounded-2xl font-display text-xl font-bold shrink-0 ${i === 0 ? 'bg-saffron text-white shadow-glow' : 'bg-stone-100 text-stone-500'}`} aria-label={`Rank ${i + 1}`}>{i + 1}</div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <h3 className="font-display text-xl font-bold">{r.name}</h3>
                  <Stars rating={r.rating} count={r.review_count} />
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {i === 0 && <Chip tone="saffron">Top pick</Chip>}
                  {r.web_praise && <Chip icon={Newspaper} tone="sky">In food guides</Chip>}
                  {r.in_area && <Chip icon={MapPin} tone="leaf">In your area</Chip>}
                  {r.social && <Chip icon={MessageCircle} tone="violet">Social buzz</Chip>}
                  {r.n_reviews === 0 && <Chip tone="neutral">Rating only, no written reviews</Chip>}
                </div>
                <p className="mt-3">{r.why}</p>
                <div className="grid sm:grid-cols-2 gap-3 mt-4 text-sm">
                  <div className="rounded-xl bg-leaf-soft p-3.5 flex gap-2.5">
                    <UtensilsCrossed className="size-4 text-leaf shrink-0 mt-0.5" aria-hidden="true" />
                    <div><b className="text-leaf">Order this</b><div className="mt-0.5">{r.order_this}</div></div>
                  </div>
                  {r.watch_out && (
                    <div className="rounded-xl bg-amber-50 p-3.5 flex gap-2.5">
                      <TriangleAlert className="size-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                      <div><b className="text-amber-800">Watch out</b><div className="mt-0.5">{r.watch_out}</div></div>
                    </div>
                  )}
                </div>
                {r.quotes?.length > 0 && (
                  <div className="mt-4 space-y-1.5 text-sm text-muted border-l-2 border-line pl-3">{r.quotes.map((x, j) => <p key={j}>“{x}”</p>)}</div>
                )}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-4 text-sm">
                  <span className="inline-flex items-center gap-1 text-leaf"><ThumbsUp className="size-4" aria-hidden="true" />{r.dish_positive} praise</span>
                  <span className="inline-flex items-center gap-1 text-chili"><ThumbsDown className="size-4" aria-hidden="true" />{r.dish_negative} complaints</span>
                  {r.menu?.slice(0, 3).map((m) => <span key={m.name} className="text-xs px-2 py-1 rounded-md bg-stone-100">{m.name} · {rs(m.price_pkr)}</span>)}
                </div>
                <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-line">
                  <button onClick={() => onAsk(`Reviews about ${r.name.replace(/\s*-\s*.*$/, '')}`)}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold px-4 min-h-10 rounded-full bg-ink text-white hover:bg-saffron transition-colors">
                    Full review summary <ArrowRight className="size-4" aria-hidden="true" />
                  </button>
                  {r.url && (
                    <a href={r.url} target="_blank" rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm font-medium px-4 min-h-10 rounded-full border border-line hover:border-ink transition-colors">
                      Foodpanda <ExternalLink className="size-3.5" aria-hidden="true" /><span className="sr-only">(opens in a new tab)</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </li>
        ))}
      </ol>

      {a.social_mentions?.length > 0 && (
        <Card title="Mentioned in public social posts" icon={MessageCircle} sub="Low confidence: from post previews only">
          <div className="flex flex-wrap gap-2 text-sm">{a.social_mentions.map((m) => <span key={m} className="px-3 py-1 rounded-full bg-violet-50 text-violet-900">{m}</span>)}</div>
        </Card>
      )}
      {a.web_mentions?.length > 0 && (
        <Card title="Also recommended in food guides" icon={Newspaper}>
          <div className="flex flex-wrap gap-2 text-sm">
            {a.web_mentions.map((m) => <span key={m.name} title={m.praise} className="px-3 py-1 rounded-full bg-sky-50 text-sky-900">{m.name}</span>)}
          </div>
        </Card>
      )}
      <SourcesStrip read={['Foodpanda', ...(a.web_mentions?.length ? ['food guides'] : []), 'Reddit and YouTube previews']} />
    </div>
  )
}

function Social({ s }) {
  if (!s) return null
  return (
    <Card title="Social buzz" icon={MessageCircle}
      sub={`Low confidence: from ${s.count} public post previews. Instagram and Facebook pages need a login, so we only see snippets.`}>
      {s.summary && <p>{s.summary}</p>}
      {s.themes?.length > 0 && <div className="flex flex-wrap gap-2 mt-3">{s.themes.map((t) => <Chip key={t} tone="violet">{t}</Chip>)}</div>}
      {s.posts?.length > 0 && (
        <ul className="mt-4 space-y-2 text-sm">
          {s.posts.slice(0, 4).map((p, i) => {
            const Icon = p.sentiment === 'positive' ? ThumbsUp : p.sentiment === 'negative' ? ThumbsDown : MessageCircle
            const tone = p.sentiment === 'positive' ? 'text-leaf' : p.sentiment === 'negative' ? 'text-chili' : 'text-muted'
            return (
              <li key={i} className="flex gap-2.5">
                <Icon className={`size-4 shrink-0 mt-0.5 ${tone}`} aria-label={p.sentiment} />
                <a href={p.url} target="_blank" rel="noreferrer" className="hover:underline underline-offset-2">
                  <span className="font-semibold capitalize">{p.platform}:</span> {p.gist}
                </a>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

const PLAT_NAME = { foodpanda: 'Foodpanda', google_maps: 'Google Maps', tripadvisor: 'TripAdvisor', blog: 'web', reddit: 'Reddit', website: 'website' }
// "Foodpanda (88 reviews) · Google Maps (rating only)": merges repeated platforms
const readList = (a) => {
  const m = {}
  for (const x of a.sources_read || []) m[x.platform] = (m[x.platform] || 0) + x.reviews
  return Object.entries(m).map(([k, n]) => `${PLAT_NAME[k] || k} (${n ? `${n} reviews` : 'rating only'})`)
}

const platName = (r) => r.platform === 'foodpanda' ? `Foodpanda · ${r.branch}` : r.platform === 'google_maps' ? 'Google Maps' : r.platform

function Ratings({ a }) {
  return (
    <dl className="flex flex-wrap gap-x-8 gap-y-3 mt-6">
      {a.ratings?.map((r, i) => (
        <div key={i}>
          <dt className="text-xs text-stone-400 inline-flex items-center gap-1">{platName(r)}{r.in_area && <MapPin className="size-3 text-turmeric" aria-label="in your area" />}</dt>
          <dd><Stars rating={r.rating} count={r.review_count} dark /></dd>
        </div>
      ))}
    </dl>
  )
}

function AreaNote({ text }) {
  if (!text) return null
  return (
    <div className="rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm px-4 py-3 flex gap-2.5">
      <MapPin className="size-4 shrink-0 mt-0.5" aria-hidden="true" />{text}
    </div>
  )
}

function LookupAnswer({ a, onOwn, onAsk }) {
  if (!a.found) return <div className="space-y-5"><Card>{a.note}</Card><Social s={a.social} /><SourcesStrip /></div>

  if (a.limited) return (
    <div className="space-y-5">
      <section className="rounded-3xl panel-ink text-white p-6 sm:p-8">
        <div className="text-sm font-semibold text-turmeric">{a.brand} · {a.city}</div>
        <h2 className="font-display text-3xl font-bold mt-2">Not enough reviews to give an honest verdict</h2>
        <p className="text-stone-300 mt-3 max-w-2xl">{a.note}</p>
        {a.ratings?.length > 0 ? <Ratings a={a} /> : <p className="text-stone-400 text-sm mt-4">No ratings found either.</p>}
      </section>
      <AreaNote text={a.area_note} />
      {a.quotes?.length > 0 && (
        <Card title="What the few reviews we found say" sub="Word for word">
          <ul className="space-y-3">
            {a.quotes.map((x, i) => (
              <li key={i} className="border-l-2 border-saffron pl-3">
                “{x.text}”{' '}
                <a href={x.url} target="_blank" rel="noreferrer" className="text-xs text-muted hover:underline inline-flex items-center gap-0.5 capitalize">
                  {x.platform}<ExternalLink className="size-3" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Social s={a.social} />
      <SourcesStrip read={readList(a)} />
    </div>
  )

  const neg = a.stats?.negative_by_type || {}
  const top = a.dishes?.[0]?.dish
  return (
    <div className="space-y-5">
      <AreaNote text={a.area_note} />
      <section className="rounded-3xl panel-ink text-white p-6 sm:p-8">
        <div className="text-sm font-semibold text-turmeric">{a.brand} · {a.city} · {a.reviews_read} reviews read</div>
        <h2 className="font-display text-3xl md:text-4xl font-bold mt-3 leading-tight max-w-3xl">{a.verdict}</h2>
        {a.good_for?.length > 0 && <div className="flex flex-wrap gap-2 mt-5">{a.good_for.map((g) => <span key={g} className="text-sm px-3 py-1 rounded-full bg-white/10">{g}</span>)}</div>}
        <Ratings a={a} />
      </section>

      <div className="grid md:grid-cols-2 gap-5">
        <section className="rounded-2xl bg-leaf-soft border border-green-200 p-5 sm:p-6">
          <h3 className="font-display text-xl flex items-center gap-2"><Heart className="size-5 text-leaf" aria-hidden="true" />What people love</h3>
          <ul className="mt-3 space-y-2">{a.loved?.map((x, i) => <li key={i} className="flex gap-2"><ThumbsUp className="size-4 text-leaf shrink-0 mt-1" aria-hidden="true" />{x}</li>)}</ul>
        </section>
        <section className="rounded-2xl bg-chili-soft border border-red-200 p-5 sm:p-6">
          <h3 className="font-display text-xl flex items-center gap-2"><TriangleAlert className="size-5 text-chili" aria-hidden="true" />Common complaints</h3>
          {a.complaints?.length
            ? <ul className="mt-3 space-y-2">{a.complaints.map((x, i) => <li key={i} className="flex gap-2"><ThumbsDown className="size-4 text-chili shrink-0 mt-1" aria-hidden="true" />{x}</li>)}</ul>
            : <p className="mt-3 text-muted">No complaints in the reviews we read.</p>}
        </section>
      </div>

      <Card title="Order this" icon={UtensilsCrossed}>
        <div className="flex flex-wrap gap-2">{a.order_this?.map((x) => <span key={x} className="px-3.5 py-2 rounded-xl bg-saffron-soft text-ink font-medium text-sm">{x}</span>)}</div>
        <p className="mt-4"><b>Delivery vs dine-in:</b> {a.delivery_vs_dine_in}</p>
        {Object.keys(neg).length > 0 && (
          <p className="text-sm text-muted mt-2">Complaints by type: {Object.entries(neg).map(([k, v]) => `${k} ${v}`).join(' · ')} · median item {rs(a.price?.median, '–')} · {a.price?.deals} deals</p>
        )}
      </Card>

      <Social s={a.social} />

      {a.dishes?.length > 0 && (
        <Card title="Dishes people talk about">
          <div className="grid sm:grid-cols-2 gap-2.5">
            {a.dishes.map((d) => {
              const tone = d.score > 0.3 ? 'bg-leaf-soft border-green-200' : d.score < 0 ? 'bg-chili-soft border-red-200' : 'bg-amber-50 border-amber-200'
              return (
                <div key={d.dish} className={`rounded-xl border p-3.5 text-sm ${tone}`}>
                  <div className="flex justify-between gap-2"><span className="font-semibold">{d.dish}</span><span className="text-muted">{rs(d.price_pkr)}</span></div>
                  <div className="flex gap-3 mt-1">
                    <span className="inline-flex items-center gap-1 text-leaf"><ThumbsUp className="size-3.5" aria-hidden="true" />{d.positive}</span>
                    <span className="inline-flex items-center gap-1 text-chili"><ThumbsDown className="size-3.5" aria-hidden="true" />{d.negative}</span>
                  </div>
                  {d.quotes?.[0] && <p className="text-muted mt-1.5">“{d.quotes[0].quote}”</p>}
                </div>
              )
            })}
          </div>
        </Card>
      )}

      <div className="grid sm:grid-cols-2 gap-3">
        <button onClick={() => onAsk(`Best ${top || 'food'} in ${a.city}`)}
          className="rounded-2xl border border-line bg-white shadow-soft p-5 text-left hover:border-ink transition-colors flex gap-3">
          <Scale className="size-5 text-saffron shrink-0 mt-0.5" aria-hidden="true" />
          <span><span className="block text-sm text-muted">Compare</span><span className="font-semibold">Who else does {top || 'this'} well?</span></span>
        </button>
        <button onClick={() => onOwn(a.brand, a.city)}
          className="rounded-2xl border-2 border-dashed border-saffron bg-saffron-soft p-5 text-left hover:bg-white transition-colors flex gap-3">
          <Store className="size-5 text-saffron shrink-0 mt-0.5" aria-hidden="true" />
          <span><span className="block text-sm text-saffron font-semibold">Own {a.brand}?</span><span className="font-semibold">See why customers leave, and how to fix it</span></span>
        </button>
      </div>
      <SourcesStrip read={readList(a)} />
    </div>
  )
}
