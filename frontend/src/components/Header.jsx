import { KeyRound } from 'lucide-react'

export default function Header({ onHome, label, onKeys, status, children }) {
  return (
    <header className="border-b border-line bg-paper/95 sticky top-0 z-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <button onClick={onHome} aria-label="Zaiqa home" className="flex items-center gap-2.5 shrink-0 min-h-11">
          <span className="grid place-items-center size-9 rounded-lg bg-saffron text-white font-display text-lg leading-none" aria-hidden="true">ذ</span>
          <span className="flex flex-col items-start leading-tight">
            <span className="font-display text-xl font-bold">Zaiqa</span>
            <span className="text-xs text-muted hidden sm:inline">{label || 'what Lahore really thinks about food'}</span>
          </span>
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
      className={`shrink-0 inline-flex items-center gap-1.5 text-sm font-semibold px-3 min-h-10 rounded-full border transition-colors ${
        warn ? 'border-saffron bg-saffron-soft text-saffron hover:bg-white' : 'border-line bg-white hover:border-ink'}`}>
      <KeyRound className="size-4" aria-hidden="true" /><span className="hidden sm:inline">{text}</span>
    </button>
  )
}
