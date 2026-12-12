import { useEffect, useRef } from 'react'

const DOT = { step: 'bg-ink', tool: 'bg-saffron', info: 'bg-stone-300', done: 'bg-emerald-500', error: 'bg-red-500' }

export default function ActivityFeed({ run }) {
  const ref = useRef(null)
  useEffect(() => { ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: 'smooth' }) }, [run?.logs?.length])
  const logs = run?.logs || []
  const live = run?.status === 'running'

  return (
    <aside className="lg:sticky lg:top-24 rounded-2xl border border-stone-200 bg-white overflow-hidden">
      <div className="px-4 py-3 border-b border-stone-100 flex items-center justify-between">
        <div className="text-sm font-medium">Agent activity</div>
        <div className="text-xs flex items-center gap-1.5 text-stone-500">
          <span className={`w-2 h-2 rounded-full ${live ? 'bg-saffron pulse-dot' : run?.status === 'waiting' ? 'bg-sky-500' : run?.status === 'error' ? 'bg-red-500' : 'bg-emerald-500'}`} />
          {live ? 'working' : run?.status === 'waiting' ? 'needs you' : run?.status || 'idle'}
        </div>
      </div>
      <ol ref={ref} className="max-h-[60vh] overflow-y-auto p-4 space-y-3 text-sm">
        {logs.map((l, i) => (
          <li key={i} className="flex gap-3">
            <span className={`mt-1.5 w-2 h-2 shrink-0 rounded-full ${DOT[l.kind] || DOT.info}`} />
            <div className="min-w-0">
              <div className={l.kind === 'step' || l.kind === 'done' ? 'text-ink' : 'text-stone-500'}>{l.msg}</div>
              <div className="text-[10px] text-stone-400 font-mono">
                {l.kind === 'tool' ? 'olostep · ' : ''}{l.t}s
              </div>
            </div>
          </li>
        ))}
        {!logs.length && <li className="text-stone-400">Waiting for the agent…</li>}
      </ol>
    </aside>
  )
}
