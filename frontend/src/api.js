// Keys and promo token live only in this browser and go out as headers with each request.
const store = {
  get: (k) => { try { return localStorage.getItem(k) || '' } catch { return '' } },
  set: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k) } catch { /* storage blocked */ } },
}
export const access = {
  keys: () => ({ olostep: store.get('zaiqa.olostepKey'), gemini: store.get('zaiqa.geminiKey') }),
  saveKeys: ({ olostep, gemini }) => { store.set('zaiqa.olostepKey', olostep.trim()); store.set('zaiqa.geminiKey', gemini.trim()) },
  promo: () => store.get('zaiqa.promoToken'),
  savePromo: (t) => store.set('zaiqa.promoToken', t),
  // the free run is claimed once per browser, even if it fails (no retry loop)
  freeTried: () => store.get('zaiqa.freeTried') === '1',
  markFreeTried: () => store.set('zaiqa.freeTried', '1'),
}

const headers = () => {
  const h = { 'Content-Type': 'application/json' }
  const k = access.keys()
  if (k.olostep && k.gemini) { h['X-Olostep-Key'] = k.olostep; h['X-Gemini-Key'] = k.gemini }
  const p = access.promo()
  if (p) h['X-Promo-Token'] = p
  return h
}

export class ApiError extends Error {
  constructor(status, msg) { super(msg); this.status = status }
  get needsKeys() { return [401, 402].includes(this.status) }
}

const j = async (r) => {
  if (!r.ok) {
    let msg = r.statusText
    try { const b = await r.json(); msg = b.detail || msg } catch { /* not json */ }
    throw new ApiError(r.status, msg)
  }
  return r.json()
}
const post = (url, body) => fetch(url, { method: 'POST', headers: headers(), body: JSON.stringify(body) }).then(j)

export const api = {
  start: (brand, city, links) => post('/api/runs', { brand, city, links }),
  get: (id) => fetch(`/api/runs/${id}`).then(j),
  resume: (id, payload) => post(`/api/runs/${id}/resume`, { payload }),
  followup: (id, question) => post(`/api/runs/${id}/followup`, { question }),
  ask: (query, city) => post('/api/ask', { query, city }),
  health: () => fetch('/api/health').then(j),
  access: () => fetch('/api/access', { headers: headers() }).then(j),
  redeem: (code) => post('/api/promo/redeem', { code }),
  claimFree: () => post('/api/free', {}),
}
