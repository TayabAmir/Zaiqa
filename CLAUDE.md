# Zaiqa: AI growth agent for restaurants (hackathon build)

## What we are building
Zaiqa reads every review a restaurant gets online and tells the owner *why* they are losing customers: at the level of individual dishes, separating kitchen problems from delivery problems, and showing what competitors do better. Built for the "Agents at Work" hackathon. **Olostep (web data API) must be at the core.** First market: Lahore restaurants.

Olostep docs: https://docs.olostep.com (machine-readable index: https://docs.olostep.com/llms.txt). **Always check endpoint names, parameters and response shapes against the docs before writing integration code. Do not guess.**

## User flow (source of truth)
1. **Identify the brand**
   - Required: brand name and city.
   - Optional: website, Instagram, Facebook, Foodpanda and Google Maps links. Use any given links as they are.
   - The agent finds the missing pages with Olostep Search and shows an "Is this you?" list. The user confirms or removes each one, and picks branches if there are several.
2. **Choose the review type**
   - **Overall:** "How is my brand doing?" Use all reviews from all confirmed sources. Output: dish heatmap, kitchen vs delivery diagnosis, top 3 fixes.
   - **Focused:** "Why isn't my zinger burger selling?" Narrow to one item or topic: its review mentions, price, portion, menu placement and deals across platforms. Output: ranked reasons with evidence, plus fixes for that item. The focus can also be a topic, such as delivery time, one branch or a deal.
3. **Compare with competitors**
   - AI-suggested: propose 3–5 rivals in the same cuisine, area and price band, give the reason for each, and ask the user to confirm.
   - User-specified: start from the competitors the user names; optionally suggest more.
   - In focused mode, compare the same item ("Their zinger is Rs 150 cheaper and sits in a family deal").
4. **After the first report** (stretch): weekly update via Olostep Schedules, a bad-review alert with a draft reply via Olostep Monitors, and follow-up questions that start a new focused run.

## B2C (customer) side, merged into the same app
- Home page has two tabs: **Find food** (customers) and **For restaurant owners**. No login.
- `POST /api/ask {query}` runs the customer graph in `backend/app/consumer.py`: `route` → `find` | `lookup`. There are no human pauses.
- Find: candidates come from Olostep Search with `include_domains=foodpanda.pk` (Google Maps search returns only the top-ranked place). Food guides come from one Search call with `scrape_options`. Ranking is computed in Python from evidence, never the LLM's opinion alone.
- Lookup: reuses `discover` + `collect_source` + `analyze_reviews`. Reads up to 4 Foodpanda branches (the one in the named area first; if there's none, it says so), the Maps place, up to 3 review/listing sites and up to 3 Reddit threads.
- **Grounding rule:** fewer than 3 written reviews → no generated verdict. Show only ratings, the actual quotes word for word, and social buzz. The verdict prompt must back every "loved" or complaint with a given quote.
- **Social buzz:** Olostep Search restricted to instagram/facebook/tiktok/reddit/youtube. Instagram/Facebook give only preview snippets (direct scraping returns 403 or an empty page), labelled low confidence. Reddit threads are read in full via Search `scrape_options` (direct `/scrapes` on reddit returns 403), and only comments about the named restaurant are kept.
- `brand_match` is strict: every distinctive word must match ("Masala Wala" ≠ "Masala Lounge"). Closed Foodpanda vendors redirect to the city homepage and are skipped (`is_foodpanda_dead`).

## Agent design
An LLM orchestrator with tools. It decides which tool to call next; this is not a fixed pipeline.

| Tool | Backed by | Purpose |
|---|---|---|
| `search_web(query)` | Olostep Search / Answers | Find brand pages, competitors, food-group posts, blogs |
| `scrape(url, format)` | Olostep Scrapes (JS rendering) | Reviews, menus, prices |
| `batch_scrape(urls)` | Olostep Batches | Competitors in parallel |
| `extract(url, schema)` | Olostep llm_extract | Structured JSON from pages |
| `analyze_reviews(reviews, mode, focus?)` | LLM | Dish mapping, sentiment, complaint type, kitchen vs delivery |
| `compare(brand, competitors, focus?)` | LLM | Gap analysis |
| `write_report(...)` | LLM | Final report + action plan + draft replies |

### Core data shapes
```
Source   { platform, url, confirmed: bool, branch? }
Review   { id, platform, source_url, date, rating?, text, language, author? }
Insight  { review_id, dish?, topic, sentiment, complaint_type: kitchen|delivery|service|price|other, quote }
MenuItem { brand, name, price_pkr, portion?, platform, in_deal: bool }
Report   { mode, focus?, dish_heatmap, diagnosis, competitor_gaps, fixes[3], draft_replies }
```
Reviews are often Roman Urdu mixed with English ("taste kamaal tha but rider ne 1 ghanta laga diya"). Prompts and extraction must handle this. Keep the original quote next to every insight.

## Tech stack (as built)
- Backend: Python 3.12, FastAPI, **LangGraph** agent (`backend/app/graph.py`): two human-in-the-loop `interrupt()` pauses (confirm sources, confirm rivals) and an LLM tool-calling collector that picks Olostep tools.
- Frontend: **React (Vite) + Tailwind v4**, one page (`frontend/src`). Chosen over Next.js: single page, no SSR needed.
- LLM: **Gemini** via `langchain-google-genai` (`GEMINI_API_KEY`). Default `gemini-3.5-flash-lite`, fallbacks `gemini-3.1-flash-lite,gemini-2.5-flash` (Gemini often returns 503 "high demand").
- Storage: SQLite (`data/zaiqa.db`) for runs/reports/state. Every Olostep response is cached in `data/cache/`, every LLM output in `data/cache/llm/`. `OFFLINE=1` replays from cache only.
- Docker: `docker compose up --build` → UI on :3000 (nginx proxies `/api` to backend :8000).
- Secrets in `.env` (`OLOSTEP_API_KEY`, `GEMINI_API_KEY`). Never commit `.env`.
- Access (`backend/app/access.py`): no accounts. Each run uses the visitor's own keys (request headers, held in memory for that run only, set via ContextVars) or one promo credit on the server keys. `ACCESS_GATE=on` by default; `PROMO_CODES=CODE:credits[:cap]`. A rejected visitor key fails the run with a clear message.
- Instagram, Facebook and TikTok are shown everywhere as "Not supported yet" (log line, "Is this you?" social block, Sources strip); only public post previews feed social buzz.

## Phase 0 probe results (Daily Deli Co, Lahore, Dec 2026)
- **Foodpanda** `/restaurant/{code}/{slug}/reviews`: works. ~20–30 recent reviews per branch, full menu with prices, deals, and a "nearby restaurants" list (used for competitor suggestions). Two page layouts exist; `parse_foodpanda` handles both and fetches the menu page when the reviews layout has no menu.
- **TripAdvisor**: works via scrape markdown + Gemini extraction (Olostep `llm_extract` returned an empty list there).
- **Google Maps** (`@olostep/google-maps` parser): rating and review count only, no review text.
- **Instagram**: 403 `access_restricted`. **Facebook**: empty page. Both shown as unsupported.

## Build plan
- **Phase 0 (first 2 hours): source check.** Script `scripts/probe_sources.py` that tries Olostep on Google Maps reviews, a Foodpanda restaurant page, an Instagram post, a Facebook page and one blog post for a real Lahore restaurant. Report which ones return usable reviews. The scope depends on this result.
- **Phase 1:** brand discovery + the "Is this you?" confirmation.
- **Phase 2:** collect and extract reviews and menu items for confirmed sources.
- **Phase 3:** overall analysis (dish heatmap, kitchen vs delivery diagnosis, fixes).
- **Phase 4:** competitor suggestion/confirmation + comparison.
- **Phase 5:** focused mode.
- **Phase 6:** UI polish + demo script. Stretch: Monitors alert, Schedules (Pakistan is UTC+5, so 9 am PKT = 04:00 UTC).

## Demo (about 2 minutes)
Type a real Lahore restaurant, confirm its sources, and run Overall. Show the dish heatmap, "Your delivery is the problem, not your kitchen" with evidence from both platforms side by side, the competitor table and 3 fixes. Then ask "Why isn't my zinger selling?" and show the focused answer.

## Rules
- Public pages only. Store extracted insights, not bulk raw copies of reviews.
- Instagram and Facebook may need a login. If the probe fails, treat them as optional and do not fight them.
- Work phase by phase. At the end of each phase, run the code and confirm it works before moving on.
