import { useEffect, useRef } from 'react'
import { Activity } from 'lucide-react'

const DOT = { step: 'bg-ink', tool: 'bg-saffron', info: 'bg-stone-300', done: 'bg-leaf', error: 'bg-chili' }
const STATUS = {
  running: ['bg-saffron pulse-dot', 'Working'], waiting: ['bg-sky-600', 'Needs you'],
  error: ['bg-chili', 'Error'], done: ['bg-leaf', 'Done'],
}

export default function ActivityFeed({ run }) {
  const ref = useRef(null)
  useEffect(() => { ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: 'smooth' }) }, [run?.logs?.length])
  const logs = run?.logs || []
  const [dot, label] = STATUS[run?.status] || ['bg-stone-300', 'Idle']

  return (
    <aside aria-label="Agent activity" className="lg:sticky lg:top-24 rounded-2xl border border-line bg-white shadow-soft overflow-hidden">
      <div className="px-4 py-3 border-b border-line flex items-center justify-between">
        <div className="text-sm font-semibold inline-flex items-center gap-2"><Activity className="size-4 text-saffron" aria-hidden="true" />Agent activity</div>
        <div className="text-xs font-medium flex items-center gap-1.5 text-muted" aria-live="polite">
          <span className={`size-2 rounded-full ${dot}`} aria-hidden="true" />{label}
        </div>
      </div>
      <ol ref={ref} className="max-h-[60vh] overflow-y-auto p-4 space-y-3 text-sm">
        {logs.map((l, i) => (
          <li key={i} className="flex gap-3">
            <span className={`mt-2 size-2 shrink-0 rounded-full ${DOT[l.kind] || DOT.info}`} aria-hidden="true" />
            <div className="min-w-0">
              <div className={l.kind === 'step' || l.kind === 'done' ? 'text-ink' : 'text-muted'}>{l.msg}</div>
              <div className="text-xs text-stone-500 font-mono">{l.kind === 'tool' ? 'olostep · ' : ''}{l.t}s</div>
            </div>
          </li>
        ))}
        {!logs.length && <li className="text-muted">Waiting for the agent…</li>}
      </ol>
    </aside>
  )
}
