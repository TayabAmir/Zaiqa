import { useState } from 'react'
import { ArrowRight, BarChart3, BookOpen, Camera, Crosshair, ExternalLink, FileText, Globe, Link2, MapPin, PenLine, Sparkles, Star, Store, Users } from 'lucide-react'
import { NotSupported, Primary, SOCIAL, Stars, input } from './ui'

const ICON = { foodpanda: Store, google_maps: MapPin, tripadvisor: Star, website: Globe, menu_site: BookOpen, blog: FileText, instagram: Camera, facebook: Users }
const LABEL = { foodpanda: 'Foodpanda', google_maps: 'Google Maps', tripadvisor: 'TripAdvisor', website: 'Official website', menu_site: 'Menu pages', blog: 'Blogs & listings', instagram: 'Instagram', facebook: 'Facebook' }
const FOCUS_IDEAS = ["Why isn't my zinger burger selling?", 'Delivery time complaints', 'How is the DHA branch doing?', 'Is my family deal worth it?']

export default function ConfirmSources({ brand, sources, onConfirm, busy }) {
  const [sel, setSel] = useState(() => new Set(sources.filter((s) => s.confirmed).map((s) => s.id)))
  const [extra, setExtra] = useState('')
  const [mode, setMode] = useState('overall')
  const [focus, setFocus] = useState('')
  const [compMode, setCompMode] = useState('ai')
  const [comps, setComps] = useState('')

  const isSocial = (s) => ['instagram', 'facebook', 'tiktok'].includes(s.platform)
  const groups = sources.filter((s) => !isSocial(s)).reduce((acc, s) => ((acc[s.platform] ||= []).push(s), acc), {})
  const found = Object.fromEntries(sources.filter(isSocial).map((s) => [s.platform, s.url]))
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
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-3xl sm:text-4xl font-bold">Is this you?</h2>
        <p className="text-muted mt-2">We found these pages for <b className="text-ink">{brand}</b>. Untick anything that isn't yours and choose your branches.</p>
      </div>

      <div className="rounded-2xl border border-line bg-white shadow-soft divide-y divide-line">
        {Object.entries(groups).map(([plat, items]) => {
          const Icon = ICON[plat] || Link2
          const picked = items.filter((s) => sel.has(s.id)).length
          return (
            <fieldset key={plat} className="p-4 sm:p-5">
              <div className="flex items-center justify-between mb-3 gap-3">
                <legend className="font-semibold flex items-center gap-2">
                  <span className="grid place-items-center size-8 rounded-lg bg-saffron-soft text-saffron"><Icon className="size-4" aria-hidden="true" /></span>
                  {LABEL[plat] || plat}
                  <span className="text-muted text-sm font-normal">{picked} of {items.length} selected</span>
                </legend>
                {items.length > 2 && items.some((s) => s.supported) && (
                  <div className="flex gap-1 text-sm">
                    <button type="button" onClick={() => setGroup(items, true)} className="px-3 min-h-9 rounded-lg hover:bg-stone-100 font-medium">All</button>
                    <button type="button" onClick={() => setGroup(items, false)} className="px-3 min-h-9 rounded-lg hover:bg-stone-100 font-medium">None</button>
                  </div>
                )}
              </div>
              <div className={plat === 'foodpanda' ? 'grid sm:grid-cols-2 xl:grid-cols-3 gap-2' : 'space-y-2'}>
                {items.map((s) => (
                  <label key={s.id} className={`flex items-start gap-3 rounded-xl border px-3.5 py-3 text-sm transition-colors ${
                    !s.supported ? 'opacity-60 cursor-not-allowed border-line bg-stone-50' : sel.has(s.id)
                      ? 'border-saffron bg-saffron-soft' : 'border-line hover:border-stone-400'}`}>
                    <input type="checkbox" className="mt-0.5 size-4 accent-[#c2410c] shrink-0" disabled={!s.supported}
                      checked={sel.has(s.id)} onChange={() => toggle(s.id)} />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 font-semibold">
                        <span className="truncate">{s.branch || s.title || new URL(s.url).hostname}</span>
                        <Stars rating={s.rating} count={s.review_count} />
                      </span>
                      <a href={s.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-1 text-xs text-muted truncate hover:text-ink mt-0.5">
                        <span className="truncate">{s.url.replace(/^https?:\/\/(www\.)?/, '')}</span><ExternalLink className="size-3 shrink-0" aria-hidden="true" />
                      </a>
                      {s.note && <span className="block text-xs text-muted mt-1">{s.note}</span>}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )
        })}
        <fieldset className="p-4 sm:p-5">
          <legend className="font-semibold">Social media</legend>
          <p className="text-sm text-muted mt-1 mb-3">These need a login, so Zaiqa can't read them yet. We still use public post previews as low-confidence social buzz.</p>
          <div className="grid sm:grid-cols-3 gap-2">
            {SOCIAL.map(([k, label, Icon]) => <NotSupported key={k} label={label} icon={Icon} url={found[k]} />)}
          </div>
        </fieldset>
        <div className="p-4 sm:p-5">
          <label htmlFor="extra" className="text-sm font-semibold">Missing a page?</label>
          <input id="extra" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Paste its URL here" className={`mt-1.5 ${input} text-sm`} />
        </div>
      </div>

      <div>
        <h3 className="font-display text-2xl font-bold">What do you want to know?</h3>
        <div role="radiogroup" aria-label="Report type" className="grid sm:grid-cols-2 gap-3 mt-3">
          {[['overall', 'Overall', 'How is my brand doing? Dish heatmap, kitchen vs delivery, top 3 fixes.', BarChart3],
            ['focused', 'Focused', "One item or topic, e.g. 'Why isn't my zinger selling?'", Crosshair]].map(([k, t, d, Icon]) => (
            <button key={k} role="radio" aria-checked={mode === k} onClick={() => setMode(k)}
              className={`text-left rounded-2xl border-2 p-4 sm:p-5 transition-colors flex gap-3 ${mode === k ? 'border-ink bg-white' : 'border-line bg-white/60 hover:border-stone-400'}`}>
              <Icon className={`size-5 shrink-0 mt-0.5 ${mode === k ? 'text-saffron' : 'text-muted'}`} aria-hidden="true" />
              <span><span className="block font-semibold">{t}</span><span className="block text-sm text-muted mt-1">{d}</span></span>
            </button>
          ))}
        </div>
        {mode === 'focused' && (
          <div className="mt-3">
            <label htmlFor="focus" className="sr-only">Your question</label>
            <input id="focus" autoFocus value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="Ask about a dish, branch, deal or delivery…" className={input} />
            <div className="flex flex-wrap gap-2 mt-2">
              {FOCUS_IDEAS.map((f) => <button key={f} onClick={() => setFocus(f)} className="text-sm px-3 min-h-9 rounded-full bg-stone-100 hover:bg-saffron-soft hover:text-saffron transition-colors">{f}</button>)}
            </div>
          </div>
        )}
      </div>

      <div>
        <h3 className="font-display text-2xl font-bold">Competitors</h3>
        <div role="radiogroup" aria-label="Competitor choice" className="flex flex-wrap gap-2 mt-3">
          {[['ai', 'Suggest rivals for me', Sparkles], ['user', "I'll name them", PenLine]].map(([k, t, Icon]) => (
            <button key={k} role="radio" aria-checked={compMode === k} onClick={() => setCompMode(k)}
              className={`inline-flex items-center gap-2 px-4 min-h-11 rounded-full text-sm font-medium border transition-colors ${compMode === k ? 'bg-ink text-white border-ink' : 'bg-white border-line hover:border-ink'}`}>
              <Icon className="size-4" aria-hidden="true" />{t}
            </button>
          ))}
        </div>
        {compMode === 'user' && (
          <div className="mt-3">
            <label htmlFor="comps" className="sr-only">Competitor names</label>
            <input id="comps" value={comps} onChange={(e) => setComps(e.target.value)} placeholder="Comma separated, e.g. Burger O'Clock, Johnny & Jugnu" className={`${input} text-sm`} />
          </div>
        )}
      </div>

      <Primary onClick={submit} disabled={busy || sel.size === 0 || (mode === 'focused' && !focus.trim())} className="w-full">
        Analyse {sel.size} source{sel.size === 1 ? '' : 's'} <ArrowRight className="size-4" aria-hidden="true" />
      </Primary>
    </div>
  )
}
