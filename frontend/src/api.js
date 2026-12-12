const j = async (r) => {
  if (!r.ok) throw new Error((await r.text()) || r.statusText)
  return r.json()
}
const post = (url, body) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(j)

export const api = {
  start: (brand, city, links) => post('/api/runs', { brand, city, links }),
  get: (id) => fetch(`/api/runs/${id}`).then(j),
  resume: (id, payload) => post(`/api/runs/${id}/resume`, { payload }),
  followup: (id, question) => post(`/api/runs/${id}/followup`, { question }),
  ask: (query, city) => post('/api/ask', { query, city }),
  health: () => fetch('/api/health').then(j),
}
