import { useCallback, useEffect, useState } from 'react'
import Home from './components/Home'
import OwnerFlow from './components/OwnerFlow'
import CustomerFlow from './components/CustomerFlow'
import KeysPage from './components/KeysPage'
import { api } from './api'

// One app, two audiences: customers ask questions, owners get the growth report.
// Runs are paid by the visitor's own keys or a promo code (see KeysPage).
export default function App() {
  const [view, setView] = useState({ name: 'home' })
  const [status, setStatus] = useState(null)
  const refresh = useCallback(() => { api.access().then(setStatus).catch(() => setStatus(null)) }, [])
  useEffect(() => { refresh() }, [refresh])

  const go = (v) => { setView(v); window.scrollTo({ top: 0 }) }
  const home = () => go({ name: 'home' })
  const keys = () => go({ name: 'keys', back: view })
  const blocked = status && !status.can_run
  const ask = (query, city = 'Lahore') => blocked ? keys() : go({ name: 'customer', query, city, key: Date.now() })
  const own = (brand, city = 'Lahore', links = {}) => blocked ? keys() : go({ name: 'owner', brand, city, links, key: Date.now() })
  const nav = { onHome: home, onKeys: keys, status, onUsed: refresh }

  if (view.name === 'keys') return <KeysPage status={status} onChange={refresh} onBack={() => go(view.back?.name === 'keys' || !view.back ? { name: 'home' } : view.back)} />
  if (view.name === 'customer') return <CustomerFlow key={view.key} query={view.query} city={view.city} onAsk={ask} onOwn={own} {...nav} />
  if (view.name === 'owner') return <OwnerFlow key={view.key} initial={view} {...nav} />
  return <Home onAsk={ask} onOwn={own} {...nav} />
}
