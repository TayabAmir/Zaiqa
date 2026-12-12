import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import ConfirmSources from './ConfirmSources'
import ConfirmCompetitors from './ConfirmCompetitors'
import ActivityFeed from './ActivityFeed'
import Report from './Report'
import Header from './Header'
import { BarChart3, Check, Crosshair, Loader2, X } from 'lucide-react'
import { ErrorBox, Spinner } from './ui'

const STEPS = ['Brand', 'Sources', 'Rivals', 'Report']

export default function OwnerFlow({ initial, onHome }) {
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

  const reset = onHome
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    start(initial.brand, initial.city, initial.links || {})
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const pending = run?.status === 'waiting' ? run.pending : null
  const step = !run && !reports.length ? 1
    : pending?.type === 'confirm_sources' ? 1
    : pending?.type === 'confirm_competitors' ? 2
    : reports.length ? 3
    : run?.logs?.some((l) => l.msg.startsWith('Comparing against')) ? 3
    : run?.logs?.some((l) => l.msg.startsWith('Picking')) ? 2 : 1
  const working = run && (run.status === 'running')

  return (
    <div className="min-h-screen">
      <Header onHome={onHome} label="for restaurant owners">
        <ol className="flex items-center gap-1 text-sm" aria-label="Progress">
          {STEPS.map((st, i) => (
            <li key={st} aria-current={i === step ? 'step' : undefined}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full ${i === step ? 'bg-ink text-white' : i < step ? 'text-ink' : 'text-muted'}`}>
              <span className={`size-5 grid place-items-center rounded-full text-xs font-semibold ${
                i < step ? 'bg-leaf text-white' : i === step ? 'bg-saffron text-white' : 'bg-stone-200 text-muted'}`}>
                {i < step ? <Check className="size-3" aria-label="done" /> : i + 1}
              </span>
              <span className="hidden md:inline font-medium">{st}</span>
            </li>
          ))}
        </ol>
      </Header>

      {error && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-4">
          <div role="alert" className="rounded-xl bg-chili-soft border border-red-200 text-chili text-sm pl-4 pr-1 flex items-center justify-between gap-3">
            <span className="py-3">{error}</span>
            <button onClick={() => setError(null)} aria-label="Dismiss error" className="grid place-items-center size-10 rounded-lg hover:bg-white"><X className="size-4" /></button>
          </div>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 grid lg:grid-cols-[minmax(0,1fr)_320px] gap-8 items-start">
        <section className="min-w-0">
          {run?.status === 'error' && (
            <div className="mb-6">
              <ErrorBox title="The agent hit an error" detail={run.error}
                action={<button onClick={reset} className="mt-3 font-semibold underline underline-offset-2 min-h-10">Start over</button>} />
            </div>
          )}
          {pending?.type === 'confirm_sources' && (
            <ConfirmSources brand={run.brand} sources={pending.sources} onConfirm={resume} busy={busy} />
          )}
          {pending?.type === 'confirm_competitors' && (
            <ConfirmCompetitors competitors={pending.competitors} onConfirm={resume} busy={busy} />
          )}
          {!pending && working && !reports.length && <Working run={run} />}
          {!run && !reports.length && !error && <Spinner title={`Looking for ${initial.brand}`} msg="Starting the agent…" />}
          {reports.length > 0 && (
            <>
              {reports.length > 1 && (
                <div role="tablist" aria-label="Reports" className="flex gap-2 mb-5 overflow-x-auto pb-1">
                  {reports.map((r, i) => {
                    const Icon = r.report.mode === 'focused' ? Crosshair : BarChart3
                    return (
                      <button key={r.id} role="tab" aria-selected={i === active} onClick={() => setActive(i)}
                        className={`inline-flex items-center gap-2 px-4 min-h-10 rounded-full text-sm font-medium whitespace-nowrap border transition-colors ${i === active
                          ? 'bg-ink text-white border-ink' : 'bg-white border-line text-muted hover:border-ink hover:text-ink'}`}>
                        <Icon className="size-4" aria-hidden="true" />{r.report.mode === 'focused' ? r.report.focus : 'Overall report'}
                      </button>
                    )
                  })}
                </div>
              )}
              {working && (
                <div role="status" className="mb-5 rounded-xl border border-saffron/30 bg-saffron-soft px-4 py-3 text-sm flex items-center gap-2.5">
                  <Loader2 className="size-4 text-saffron animate-spin shrink-0" aria-hidden="true" />
                  <span><b>Working on your question.</b> {run?.logs?.at(-1)?.msg}</span>
                </div>
              )}
              <Report report={reports[active].report} onAsk={ask} asking={busy || working} />
            </>
          )}
        </section>
        <ActivityFeed run={run} />
      </main>
    </div>
  )
}

function Working({ run }) {
  return (
    <Spinner title={`Zaiqa is working on ${run?.brand}`} msg={run?.logs?.at(-1)?.msg || 'Starting…'}
      note="The agent picks its own tools: Olostep search, scrape, batch and extract, then Gemini for analysis." />
  )
}
