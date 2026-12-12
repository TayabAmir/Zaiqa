export default function Header({ onHome, label, children }) {
  return (
    <header className="border-b border-line bg-paper/95 sticky top-0 z-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <button onClick={onHome} aria-label="Zaiqa home" className="flex items-center gap-2.5 shrink-0 min-h-11">
          <span className="grid place-items-center size-9 rounded-lg bg-saffron text-white font-display text-lg leading-none" aria-hidden="true">ذ</span>
          <span className="flex flex-col items-start leading-tight">
            <span className="font-display text-xl font-bold">Zaiqa</span>
            <span className="text-xs text-muted hidden sm:inline">{label || 'what Lahore really thinks about food'}</span>
          </span>
        </button>
        {children}
      </div>
    </header>
  )
}
