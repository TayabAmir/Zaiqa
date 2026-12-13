import { KeyRound } from 'lucide-react'

export function Logo({ label }) {
  return (
    <>
      <span className="grid place-items-center size-9 rounded-xl bg-gradient-to-br from-orange-500 to-saffron-deep text-white text-xl leading-none shadow-glow" aria-hidden="true">ذ</span>
      <span className="flex flex-col items-start leading-tight">
        <span className="font-display text-xl font-bold">Zaiqa</span>
        {label !== false && <span className="text-xs text-muted hidden sm:inline">{label || 'what people really think about food'}</span>}
      </span>
    </>
  )
}

export default function Header({ onHome, label, onKeys, status, children }) {
  return (
    <header className="sticky top-0 z-20 border-b border-line/80 bg-paper/80 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <button onClick={onHome} aria-label="Zaiqa home" className="flex items-center gap-2.5 shrink-0 min-h-11">
          <Logo label={label} />
        </button>
        {children}
        {onKeys && <KeysButton onKeys={onKeys} status={status} />}
      </div>
    </header>
  )
}

function KeysButton({ onKeys, status }) {
  const text = !status ? 'API keys' : status.own_keys ? 'Your keys' : status.gate && status.promo_credits != null ? `${status.promo_credits} free run${status.promo_credits === 1 ? '' : 's'}`
    : status.gate ? 'Add API keys' : 'API keys'
  const warn = status && !status.can_run
  return (
    <button onClick={onKeys} aria-label={`API keys: ${text}`}
      className={`shrink-0 inline-flex items-center gap-1.5 text-sm font-semibold px-3.5 min-h-10 rounded-full border transition-colors ${
        warn ? 'border-saffron/40 bg-saffron-soft text-saffron hover:bg-white' : 'border-line bg-white shadow-soft hover:border-ink/30'}`}>
      <KeyRound className="size-4" aria-hidden="true" /><span className="hidden sm:inline">{text}</span>
    </button>
  )
}
