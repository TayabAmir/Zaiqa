# Zaiqa: AI growth agent for restaurants

Zaiqa reads a restaurant's reviews from Foodpanda (every branch), TripAdvisor, Google Maps and the web, in English and Roman Urdu, using **Olostep**. It then tells the owner:
- which dishes hurt them (dish heatmap)
- whether the problem is the kitchen or the delivery, with original quotes
- what rivals do better: prices, deals, menu placement
- 3 fixes, plus draft replies to the worst reviews

Follow-up questions ("Why isn't my zinger selling?") start a focused run on the same data.

**For customers (B2C)**, on the same home page, in English or Roman Urdu:
- **Find:** "best karahi in Lahore", "best zinger in DHA under 800". Returns the top 5 places, ranked by evidence (Foodpanda rating, number of reviews, how reviewers talk about the dish, food-guide mentions), each with the dish to order and an honest caveat.
- **Brand lookup:** "reviews about Daily Deli Co", "Is Burger Lab worth it?". Returns a verdict, what people love, complaints, dishes to order and ratings per branch, plus a one-click "Own this place?" link to the owner report.

## Run with Docker
```bash
cp .env.example .env        # add OLOSTEP_API_KEY and GEMINI_API_KEY
docker compose up --build
```
Open http://localhost:3000. The API is at http://localhost:8000/api/health.

## Who pays for runs (API keys and promo codes)
No login. Visitors either add their own Olostep and Gemini keys on the **API keys** page (stored only in their browser, sent as
`X-Olostep-Key` / `X-Gemini-Key`, used for that run, never saved on the server), or redeem a promo code for a few free runs on
the server's keys. Every new browser also gets **one free run** automatically (`FREE_RUNS`). A run is one customer search or lookup, one owner report or one follow-up; confirmations are free, and a
failed run gives its credit back.

| Env | Meaning |
|---|---|
| `ACCESS_GATE=on` (default) | Server keys are used only with promo credits. Set `off` for a local demo where anyone can run. |
| `PROMO_CODES=ZAIQA-DEMO:2:200,JUDGES:10` | `CODE:credits[:max redemptions]`. Each visitor (by IP) can redeem a code once. |
| `FREE_RUNS` | `runs:total:per_network`, default `1:100:10`: free runs per new browser, total for the server, and how many browsers on one network (shared Wi-Fi) can claim them. `0` turns it off. |

## Deploy
- Free on Render, as one container (UI + API): see [deploy/RENDER.md](deploy/RENDER.md).
- Any VM with Docker (e.g. Oracle Cloud), with HTTPS via Caddy: see [deploy/DEPLOY.md](deploy/DEPLOY.md).

## Run locally (dev)
```bash
python3.12 -m venv .venv && .venv/bin/pip install -r backend/requirements.txt
cd backend && ../.venv/bin/uvicorn app.main:app --reload --port 8000
cd frontend && npm install && npm run dev      # http://localhost:5173
```

## Scripts
- `scripts/probe_sources.py "Daily Deli Co"`: Phase 0 check of which sources return reviews
- `scripts/e2e.py http://localhost:8000 KFC`: drives the full owner flow through the API (overall report + zinger follow-up)
- `scripts/ask.py "best karahi in Lahore"`: asks a customer question through `/api/ask`

## How the agent works
`backend/app/graph.py` (LangGraph):

`discover` (Olostep Search + Maps parser) → ⏸ **confirm sources + mode** → `collect` (Gemini tool-calling agent: `scrape_source`, `search_web`, `scrape_url`) → `analyze` (dish · sentiment · kitchen/delivery/service/price, Roman Urdu aware) → `suggest_competitors` (from Foodpanda "nearby" list) → ⏸ **confirm rivals** → `collect_competitors` (parallel scrapes / Olostep Batches) → `compare` → `report`.

Customer agent (`backend/app/consumer.py`): `route` (Gemini intent parser, with a rule-based fallback) → `find` (Foodpanda search + food guides scraped in one Olostep search call → parallel scrapes → evidence-based ranking) | `lookup` (reuses discovery + review analysis, no confirmation pauses).

Every Olostep and LLM response is cached in `data/cache/`. Set `OFFLINE=1` to replay a demo without network access.

## Offline demo replay
Run the demo once online, then replay it with no network (same clicks):
```bash
docker compose -f docker-compose.yml -f docker-compose.offline.yml up -d
```
This sets `OFFLINE=1` and blocks all outbound traffic; everything is served from `data/cache/`.
