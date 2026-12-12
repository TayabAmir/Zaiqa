import { useState } from 'react'
import Home from './components/Home'
import OwnerFlow from './components/OwnerFlow'
import CustomerFlow from './components/CustomerFlow'

// One app, two audiences: customers ask questions, owners get the growth report.
export default function App() {
  const [view, setView] = useState({ name: 'home' })
  const home = () => { setView({ name: 'home' }); window.scrollTo({ top: 0 }) }
  const ask = (query, city = 'Lahore') => { setView({ name: 'customer', query, city, key: Date.now() }); window.scrollTo({ top: 0 }) }
  const own = (brand, city = 'Lahore', links = {}) => { setView({ name: 'owner', brand, city, links, key: Date.now() }); window.scrollTo({ top: 0 }) }

  if (view.name === 'customer') return <CustomerFlow key={view.key} query={view.query} city={view.city} onHome={home} onAsk={ask} onOwn={own} />
  if (view.name === 'owner') return <OwnerFlow key={view.key} initial={view} onHome={home} />
  return <Home onAsk={ask} onOwn={own} />
}
