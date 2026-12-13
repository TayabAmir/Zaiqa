// Small shared building blocks so every screen uses the same tokens.
import { Ban, Camera, Loader2, Music2, Users } from 'lucide-react'

export const rs = (n, empty = '') => (n == null ? empty : `Rs ${Number(n).toLocaleString('en-PK')}`)

export function Card({ title, sub, icon: Icon, children, className = '' }) {
  return (
    <section className={`rounded-2xl border border-line bg-white shadow-soft shadow-soft p-5 sm:p-6 ${className}`}>
      {title && (
        <h3 className="font-display text-xl font-semibold flex items-center gap-2.5">
          {Icon && <span className="grid place-items-center size-8 rounded-lg bg-saffron-soft text-saffron shrink-0"><Icon className="size-4" aria-hidden="true" /></span>}{title}
        </h3>
      )}
      {sub && <p className="text-sm text-muted mt-1">{sub}</p>}
      <div className={title ? 'mt-4' : ''}>{children}</div>
    </section>
  )
}

export function Chip({ icon: Icon, tone = 'neutral', children }) {
  const t = {
    neutral: 'bg-stone-100 text-stone-700', leaf: 'bg-leaf-soft text-leaf', chili: 'bg-chili-soft text-chili',
    saffron: 'bg-saffron-soft text-saffron', sky: 'bg-sky-50 text-sky-800', violet: 'bg-violet-50 text-violet-800',
  }[tone]
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full whitespace-nowrap ${t}`}>
      {Icon && <Icon className="size-3.5" aria-hidden="true" />}{children}
    </span>
  )
}

export function Stars({ rating, count, dark = false }) {
  if (rating == null) return null
  return (
    <span className={`inline-flex items-baseline gap-1 text-sm ${dark ? 'text-white' : 'text-ink'}`}>
      <span className={dark ? 'text-turmeric' : 'text-amber-600'} aria-hidden="true">★</span>
      <b className="font-semibold">{rating}</b>
      {count != null && <span className={dark ? 'text-stone-400' : 'text-muted'}>({count})</span>}
      <span className="sr-only">stars</span>
    </span>
  )
}

export function Primary({ children, className = '', ...p }) {
  return (
    <button {...p} className={`inline-flex items-center justify-center gap-2 rounded-full bg-saffron text-white font-semibold min-h-12 px-6 shadow-glow
      transition-[background-color,transform] duration-150 hover:bg-saffron-deep active:scale-[.98] disabled:opacity-40 disabled:shadow-none disabled:hover:bg-saffron ${className}`}>{children}</button>
  )
}

export function Spinner({ title, msg, note }) {
  return (
    <div className="rounded-3xl border border-line bg-white shadow-soft p-10 sm:p-14 text-center" role="status" aria-live="polite">
      <div className="relative mx-auto size-16 grid place-items-center" aria-hidden="true">
        <span className="absolute inset-0 rounded-full bg-saffron/15 ring-pulse" />
        <span className="relative grid place-items-center size-12 rounded-full bg-saffron-soft"><Loader2 className="size-6 text-saffron animate-spin" /></span>
      </div>
      <h2 className="font-display text-2xl font-semibold mt-6">{title}</h2>
      <p className="text-muted mt-2 text-sm">{msg}</p>
      {note && <p className="text-muted/80 mt-6 text-xs">{note}</p>}
    </div>
  )
}

export function ErrorBox({ title = 'Something went wrong', detail, action }) {
  return (
    <div role="alert" className="rounded-xl bg-chili-soft border border-red-200 p-5 text-sm text-chili">
      <div className="font-semibold">{title}</div>
      {detail && <div className="font-mono text-xs break-words mt-1">{detail}</div>}
      {action}
    </div>
  )
}

export const input = 'w-full rounded-xl border border-line bg-white px-4 min-h-12 text-base placeholder:text-stone-400 shadow-[inset_0_1px_2px_rgb(23_18_14/0.04)] ' +
  'transition-[border-color,box-shadow] focus:border-saffron focus:ring-4 focus:ring-saffron/15'

// Instagram, Facebook and TikTok: shown everywhere we list sources, but not read yet.
export const SOCIAL = [['instagram', 'Instagram', Camera], ['facebook', 'Facebook', Users], ['tiktok', 'TikTok', Music2]]

export function NotSupported({ label, icon: Icon, url }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-dashed border-line bg-stone-50 px-3.5 py-3 text-sm">
      <span className="grid place-items-center size-8 rounded-lg bg-white border border-line text-muted shrink-0"><Icon className="size-4" aria-hidden="true" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-stone-600">{label}</span>
        {url && <span className="block text-xs text-muted truncate">{url.replace(/^https?:\/\/(www\.)?/, '')}</span>}
      </span>
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted whitespace-nowrap"><Ban className="size-3.5" aria-hidden="true" />Not supported yet</span>
    </div>
  )
}

// One compact line listing what was read and the three social platforms we can't read yet.
export function SourcesStrip({ read = [] }) {
  return (
    <section aria-label="Sources" className="rounded-2xl border border-line bg-white shadow-soft shadow-soft p-4 sm:p-5 text-sm">
      <div className="font-semibold">Sources</div>
      {read.length > 0 && <p className="text-muted mt-1">Read: {read.join(' · ')}</p>}
      <div className="flex flex-wrap gap-2 mt-3">
        {SOCIAL.map(([k, label, Icon]) => (
          <span key={k} className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-line bg-stone-50 px-3 py-1 text-stone-600">
            <Icon className="size-3.5" aria-hidden="true" />{label}<span className="text-muted">· Not supported yet</span>
          </span>
        ))}
      </div>
    </section>
  )
}

// An API error, with a way to add keys when the server says the run needs them.
export function RunError({ error, onKeys, title }) {
  if (!error) return null
  const needsKeys = error.needsKeys
  return (
    <ErrorBox title={needsKeys ? 'Add API keys to run this' : title || 'Something went wrong'} detail={error.message || String(error)}
      action={needsKeys && onKeys && (
        <button onClick={onKeys} className="mt-3 inline-flex items-center gap-1.5 px-4 min-h-10 rounded-full bg-saffron text-white text-sm font-semibold hover:bg-saffron-deep transition-colors">
          Add API keys or a promo code
        </button>
      )} />
  )
}
