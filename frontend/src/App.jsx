import { useEffect, useRef, useState } from 'react'
import { api } from './api'
import StartForm from './components/StartForm'
import ConfirmSources from './components/ConfirmSources'
import ConfirmCompetitors from './components/ConfirmCompetitors'
import ActivityFeed from './components/ActivityFeed'
import Report from './components/Report'

const STEPS = ['Brand', 'Sources', 'Rivals', 'Report']

export default function App() {
  const [runId, setRunId] = useState(null)
  const [run, setRun] = useState(null)
  const [reports, setReports] = useState([]) // [{id, report}]
  const [active, setActive] = useState(0)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [pollKey, setPollKey] = useState(0)
  const rootRun = useRef(null)

  // poll the current run
  useEffect(() => {
    if (!runId) return
    let stop = false
    const tick = async () => {
      try {
        const r = await api.get(runId)
        if (stop) return
        setRun(r)
        if (r.status === 'done' && r.report) {
          setReports((prev) => {
            if (prev.some((p) => p.id === r.id)) return prev
            const next = [...prev, { id: r.id, report: r.report }]
            setActive(next.length - 1)
            return next
          })
          return
        }
        if (r.status === 'error') return
        setTimeout(tick, r.status === 'waiting' ? 2500 : 1200)
      } catch (e) {
        if (!stop) setError(String(e.message || e))
      }
    }
    tick()
    return () => { stop = true }
  }, [runId, pollKey])

  const start = async (brand, city, links) => {
    setError(null); setBusy(true); setReports([]); setRun(null)
    try {
      const { id } = await api.start(brand, city, links)
      rootRun.current = id
      setRunId(id)
    } catch (e) { setError(String(e.message || e)) } finally { setBusy(false) }
  }

  const resume = async (payload) => {
    setBusy(true)
    try {
      await api.resume(runId, payload)
      setRun((r) => ({ ...r, status: 'running', pending: null }))
      setPollKey((k) => k + 1) // restart polling
    } catch (e) { setError(String(e.message || e)) } finally { setBusy(false) }
  }

  const ask = async (question) => {
    setBusy(true)
    try {
      const { id } = await api.followup(rootRun.current, question)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      setRun(null)
      setRunId(id)
    } catch (e) { setError(String(e.message || e)) } finally { setBusy(false) }
  }

  const reset = () => { setRunId(null); setRun(null); setReports([]); setError(null) }

  const pending = run?.status === 'waiting' ? run.pending : null
  const step = !run && !reports.length ? 0
    : pending?.type === 'confirm_sources' ? 1
    : pending?.type === 'confirm_competitors' ? 2
    : reports.length ? 3
    : run?.logs?.some((l) => l.msg.startsWith('Comparing against')) ? 3
    : run?.logs?.some((l) => l.msg.startsWith('Picking')) ? 2 : 1
  const working = run && (run.status === 'running')

  return (
    <div className="min-h-screen">
      <header className="border-b border-stone-200/80 bg-paper/90 backdrop-blur sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <button onClick={reset} className="flex items-baseline gap-2">
            <span className="font-display text-2xl font-semibold tracking-tight">Zaiqa</span>
            <span className="text-xs text-stone-500 hidden sm:inline">ذائقہ · review intelligence for restaurants</span>
          </button>
          <ol className="flex items-center gap-1 text-xs">
            {STEPS.map((s, i) => (
              <li key={s} className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full ${
                i === step ? 'bg-ink text-white' : i < step ? 'text-stone-700' : 'text-stone-400'}`}>
                <span className={`w-4 h-4 grid place-items-center rounded-full text-[10px] ${
                  i < step ? 'bg-emerald-600 text-white' : i === step ? 'bg-saffron text-white' : 'bg-stone-200'}`}>
                  {i < step ? '✓' : i + 1}
                </span>
                <span className="hidden md:inline">{s}</span>
              </li>
            ))}
          </ol>
        </div>
      </header>

      {error && (
        <div className="max-w-7xl mx-auto px-6 mt-4">
          <div className="rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm px-4 py-3 flex justify-between">
            <span>{error}</span><button onClick={() => setError(null)}>✕</button>
          </div>
        </div>
      )}

      {step === 0 && !runId ? (
        <StartForm onStart={start} busy={busy} />
      ) : (
        <main className="max-w-7xl mx-auto px-6 py-8 grid lg:grid-cols-[1fr_320px] gap-8 items-start">
          <section className="min-w-0">
            {run?.status === 'error' && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-5 text-sm text-red-800 mb-6">
                <div className="font-semibold mb-1">The agent hit an error</div>
                <div className="font-mono text-xs break-words">{run.error}</div>
                <button onClick={reset} className="mt-3 underline">Start over</button>
              </div>
            )}
            {pending?.type === 'confirm_sources' && (
              <ConfirmSources brand={run.brand} sources={pending.sources} onConfirm={resume} busy={busy} />
            )}
            {pending?.type === 'confirm_competitors' && (
              <ConfirmCompetitors competitors={pending.competitors} onConfirm={resume} busy={busy} />
            )}
            {!pending && working && !reports.length && <Working run={run} />}
            {reports.length > 0 && (
              <>
                {reports.length > 1 && (
                  <div className="flex gap-2 mb-5 overflow-x-auto">
                    {reports.map((r, i) => (
                      <button key={r.id} onClick={() => setActive(i)}
                        className={`px-3 py-1.5 rounded-full text-sm whitespace-nowrap border ${i === active
                          ? 'bg-ink text-white border-ink' : 'border-stone-300 text-stone-600 hover:border-stone-500'}`}>
                        {r.report.mode === 'focused' ? `🔎 ${r.report.focus}` : '📊 Overall report'}
                      </button>
                    ))}
                  </div>
                )}
                {working && (
                  <div className="mb-5 rounded-xl border border-saffron/40 bg-saffron-soft px-4 py-3 text-sm flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-saffron pulse-dot" /> Working on your question… {run?.logs?.at(-1)?.msg}
                  </div>
                )}
                <Report report={reports[active].report} onAsk={ask} asking={busy || working} />
              </>
            )}
          </section>
          <ActivityFeed run={run} />
        </main>
      )}
    </div>
  )
}

function Working({ run }) {
  const last = run?.logs?.at(-1)
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center">
      <div className="mx-auto w-14 h-14 rounded-full border-4 border-saffron/30 border-t-saffron animate-spin" />
      <h2 className="font-display text-2xl mt-6">Zaiqa is working on {run?.brand}</h2>
      <p className="text-stone-500 mt-2 text-sm">{last?.msg || 'Starting…'}</p>
      <p className="text-stone-400 mt-6 text-xs">The agent picks its own tools: Olostep search, scrape, batch and extract, then Gemini for analysis.</p>
    </div>
  )
}
