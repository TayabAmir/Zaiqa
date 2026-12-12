# Zaiqa: AI growth agent for restaurants

Zaiqa reads a restaurant's reviews from Foodpanda (every branch), TripAdvisor, Google Maps and the web, in English and Roman Urdu, using **Olostep**. It then tells the owner:
- which dishes hurt them (dish heatmap)
- whether the problem is the kitchen or the delivery, with original quotes
- what rivals do better: prices, deals, menu placement
- 3 fixes, plus draft replies to the worst reviews

Follow-up questions ("Why isn't my zinger selling?") start a focused run on the same data.

## Run with Docker
```bash
cp .env.example .env        # add OLOSTEP_API_KEY and GEMINI_API_KEY
docker compose up --build
```
Open http://localhost:3000. The API is at http://localhost:8000/api/health.

## Run locally (dev)
```bash
python3.12 -m venv .venv && .venv/bin/pip install -r backend/requirements.txt
cd backend && ../.venv/bin/uvicorn app.main:app --reload --port 8000
cd frontend && npm install && npm run dev      # http://localhost:5173
```

## Scripts
- `scripts/probe_sources.py "Daily Deli Co"`: Phase 0 check of which sources return reviews
- `scripts/e2e.py http://localhost:8000 KFC`: drives the full flow through the API (overall report + zinger follow-up)

## How the agent works
`backend/app/graph.py` (LangGraph):

`discover` (Olostep Search + Maps parser) → ⏸ **confirm sources + mode** → `collect` (Gemini tool-calling agent: `scrape_source`, `search_web`, `scrape_url`) → `analyze` (dish · sentiment · kitchen/delivery/service/price, Roman Urdu aware) → `suggest_competitors` (from Foodpanda "nearby" list) → ⏸ **confirm rivals** → `collect_competitors` (parallel scrapes / Olostep Batches) → `compare` → `report`.

Every Olostep and LLM response is cached in `data/cache/`. Set `OFFLINE=1` to replay a demo without network access.

## Offline demo replay
Run the demo once online, then replay it with no network (same clicks):
```bash
docker compose -f docker-compose.yml -f docker-compose.offline.yml up -d
```
This sets `OFFLINE=1` and blocks all outbound traffic; everything is served from `data/cache/`.
