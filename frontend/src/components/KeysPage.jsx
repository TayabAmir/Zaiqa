import { useState } from 'react'
import { ArrowLeft, Check, Eye, EyeOff, ExternalLink, Gift, KeyRound, ShieldCheck, Trash2 } from 'lucide-react'
import { access, api } from '../api'
import Header from './Header'
import { Primary, input } from './ui'

const KEYS = [
  ['olostep', 'Olostep API key', 'Reads Foodpanda, Google Maps, review sites and Reddit.', 'https://www.olostep.com/dashboard/', 'Get a free key on the Olostep dashboard'],
  ['gemini', 'Gemini API key', 'Reads the reviews and writes the answers.', 'https://aistudio.google.com/apikey', 'Get a key in Google AI Studio'],
]

export default function KeysPage({ status, onChange, onBack }) {
  const [keys, setKeys] = useState(access.keys)
  const [show, setShow] = useState(false)
  const [saved, setSaved] = useState(false)
  const [code, setCode] = useState('')
  const [promo, setPromo] = useState(null) // {ok, msg}
  const [busy, setBusy] = useState(false)
  const both = keys.olostep.trim() && keys.gemini.trim()
  const one = (keys.olostep.trim() || keys.gemini.trim()) && !both

  const save = (e) => {
    e.preventDefault()
    access.saveKeys(keys); setSaved(true); setTimeout(() => setSaved(false), 2000); onChange()
  }
  const clear = () => { const k = { olostep: '', gemini: '' }; access.saveKeys(k); setKeys(k); onChange() }
  const redeem = async (e) => {
    e.preventDefault()
    setBusy(true); setPromo(null)
    try {
      const r = await api.redeem(code)
      access.savePromo(r.token)
      setPromo({ ok: true, msg: r.again ? `You've already used this code. ${r.credits} free run${r.credits === 1 ? '' : 's'} left.` : `Done: ${r.credits} free run${r.credits === 1 ? '' : 's'} added.` })
      setCode(''); onChange()
    } catch (err) { setPromo({ ok: false, msg: err.message }) } finally { setBusy(false) }
  }

  return (
    <div className="min-h-screen">
      <Header onHome={onBack} label="API keys" />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        <button onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink min-h-10">
          <ArrowLeft className="size-4" aria-hidden="true" />Back
        </button>
        <h1 className="font-display text-4xl sm:text-5xl font-bold mt-2">Run Zaiqa on your own keys</h1>
        <p className="text-muted text-lg mt-3">Zaiqa uses two services: Olostep to read the web and Gemini to understand reviews. Add your own keys, or use a promo code for a couple of free runs.</p>

        <StatusLine status={status} />

        <form onSubmit={save} className="mt-8 rounded-2xl border border-line bg-white shadow-soft p-5 sm:p-6">
          <h2 className="font-display text-2xl font-bold flex items-center gap-2"><KeyRound className="size-6 text-saffron" aria-hidden="true" />Your API keys</h2>
          <div className="space-y-5 mt-5">
            {KEYS.map(([k, label, what, href, linkText]) => (
              <div key={k}>
                <label htmlFor={`key-${k}`} className="font-semibold">{label}</label>
                <p className="text-sm text-muted">{what}</p>
                <div className="relative mt-2">
                  <input id={`key-${k}`} type={show ? 'text' : 'password'} autoComplete="off" spellCheck="false" value={keys[k]}
                    onChange={(e) => setKeys({ ...keys, [k]: e.target.value })} placeholder="Paste your key" className={`${input} pr-12 font-mono text-sm`} />
                  <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide keys' : 'Show keys'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 grid place-items-center size-10 rounded-lg text-muted hover:text-ink">
                    {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
                <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-saffron hover:underline underline-offset-2 mt-2 min-h-8">
                  {linkText}<ExternalLink className="size-3.5" aria-hidden="true" /><span className="sr-only">(opens in a new tab)</span>
                </a>
              </div>
            ))}
          </div>
          {one && <p role="alert" className="text-sm text-chili mt-4">Add both keys: Zaiqa needs Olostep and Gemini together.</p>}
          <div className="flex flex-wrap gap-2 mt-6">
            <Primary disabled={!both}>{saved ? <><Check className="size-4" aria-hidden="true" />Saved</> : 'Save keys'}</Primary>
            {(keys.olostep || keys.gemini) && (
              <button type="button" onClick={clear} className="inline-flex items-center gap-1.5 px-4 min-h-12 rounded-xl border border-line font-semibold hover:border-ink transition-colors">
                <Trash2 className="size-4" aria-hidden="true" />Remove keys
              </button>
            )}
          </div>
          <p className="text-sm text-muted mt-5 flex gap-2"><ShieldCheck className="size-4 text-leaf shrink-0 mt-0.5" aria-hidden="true" />
            Your keys stay in this browser. They're sent with your requests, used only for that run, and never saved on our server. Usage is billed to your own accounts.</p>
        </form>

        <div className="flex items-center gap-4 my-8 text-sm text-muted" aria-hidden="true"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>

        <form onSubmit={redeem} className="rounded-2xl border-2 border-dashed border-saffron/50 bg-saffron-soft p-5 sm:p-6">
          <h2 className="font-display text-2xl font-bold flex items-center gap-2"><Gift className="size-6 text-saffron" aria-hidden="true" />Have a promo code?</h2>
          <p className="text-sm text-muted mt-1">Each code gives a couple of free runs on our keys. A run is one search, one lookup, one owner report or one follow-up question; confirming sources and rivals is free.</p>
          <div className="flex gap-2 mt-4">
            <label htmlFor="promo" className="sr-only">Promo code</label>
            <input id="promo" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Enter your code" autoComplete="off" className={`${input} uppercase flex-1`} />
            <Primary disabled={busy || !code.trim()}>Redeem</Primary>
          </div>
          {promo && <p role="status" className={`text-sm mt-3 font-medium ${promo.ok ? 'text-leaf' : 'text-chili'}`}>{promo.msg}</p>}
        </form>
      </main>
    </div>
  )
}

function StatusLine({ status }) {
  if (!status) return null
  const [tone, text] = status.own_keys ? ['leaf', 'Using your own keys. Runs are unlimited and billed to your accounts.']
    : status.promo_credits ? ['leaf', `You have ${status.promo_credits} free run${status.promo_credits === 1 ? '' : 's'} left.`]
    : status.promo_credits === 0 ? ['chili', 'Your free runs are used up. Add your own keys or a promo code to keep going.']
    : !status.gate ? ['leaf', 'This server lets anyone run searches on its own keys right now.']
    : ['chili', 'No keys yet. Add your keys or a promo code to run a search.']
  return (
    <div role="status" className={`mt-6 rounded-xl px-4 py-3 text-sm font-medium ${tone === 'leaf' ? 'bg-leaf-soft text-leaf' : 'bg-chili-soft text-chili'}`}>{text}</div>
  )
}
