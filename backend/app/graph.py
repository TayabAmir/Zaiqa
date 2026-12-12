"""Zaiqa agent: a LangGraph state machine with two human-in-the-loop pauses and an
LLM tool-calling collector that decides which Olostep tools to call."""
from __future__ import annotations

import asyncio
import json
import os
import re
from typing import Any, Callable, Optional, TypedDict

from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage
from langchain_core.tools import tool
from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import interrupt

from . import analysis
from .llm import chat
from .models import Source
from .olostep import OlostepError, olostep
from .sources import UNSUPPORTED_SOCIAL, collect_source, discover, find_foodpanda_page, parse_foodpanda, scrape_foodpanda, sid

# run_id -> log function (set by the run manager)
LOGGERS: dict[str, Callable[[str, str], None]] = {}


def log(state: dict, msg: str, kind: str = "info") -> None:
    fn = LOGGERS.get(state.get("run_id", ""))
    if fn:
        fn(msg, kind)


class ZState(TypedDict, total=False):
    run_id: str
    brand: str
    city: str
    links: dict
    sources: list[dict]
    mode: str
    focus: Optional[str]
    competitor_mode: str
    user_competitors: list[str]
    collected: list[dict]
    insights: list[dict]
    suggested_competitors: list[dict]
    competitors: list[dict]
    competitor_data: list[dict]
    gaps: dict
    report: dict


def _dump(obj: Any) -> Any:
    if hasattr(obj, "model_dump"):
        return obj.model_dump()
    if isinstance(obj, list):
        return [_dump(o) for o in obj]
    if isinstance(obj, dict):
        return {k: _dump(v) for k, v in obj.items()}
    return obj


# ------------------------------------------------------------------ nodes
async def node_discover(state: ZState) -> dict:
    srcs = await discover(state["brand"], state["city"], state.get("links"), log=lambda m: log(state, m))
    fp = sum(s.platform == "foodpanda" for s in srcs)
    log(state, f"Found {len(srcs)} candidate pages ({fp} Foodpanda branches). Waiting for you to confirm.", "step")
    return {"sources": [s.model_dump() for s in srcs]}


def node_confirm_sources(state: ZState) -> dict:
    answer = interrupt({"type": "confirm_sources", "sources": state["sources"]})
    keep = set(answer.get("source_ids") or [])
    sources = [dict(s, confirmed=s["id"] in keep) for s in state["sources"]]
    for extra in answer.get("extra_urls") or []:
        from .sources import platform_of, foodpanda_base, branch_from_slug
        plat = platform_of(extra)
        url, branch = extra, None
        if plat == "foodpanda" and foodpanda_base(extra):
            _, slug, url = foodpanda_base(extra)
            branch = branch_from_slug(slug, state["brand"])
        sources.append(Source(id=sid(url), platform=plat, url=url, title="Added by you", branch=branch, confirmed=True).model_dump())
    mode = answer.get("mode", "overall")
    log(state, f"Confirmed {sum(s['confirmed'] for s in sources)} sources · mode: {mode}"
        + (f" · focus: {answer.get('focus')}" if answer.get("focus") else ""), "step")
    return {"sources": sources, "mode": mode, "focus": answer.get("focus") or None,
            "competitor_mode": answer.get("competitor_mode", "ai"), "user_competitors": answer.get("competitors") or []}


async def node_collect(state: ZState) -> dict:
    """LLM orchestrator: decides which confirmed sources to scrape and whether to search for more evidence."""
    brand, city = state["brand"], state["city"]
    confirmed = [Source(**s) for s in state["sources"] if s["confirmed"] and s.get("supported", True)]
    log(state, UNSUPPORTED_SOCIAL)
    by_id = {s.id: s for s in confirmed}
    collected: dict[str, dict] = {c["source_id"]: c for c in state.get("collected") or []}
    extra_reviews: list[dict] = []

    @tool
    async def scrape_source(source_id: str) -> str:
        """Scrape one confirmed source (Foodpanda branch, Google Maps, TripAdvisor, blog) via Olostep and store its reviews and menu."""
        src = by_id.get(source_id)
        if not src:
            return "unknown source_id"
        if source_id in collected:
            return "already collected"
        log(state, f"Scraping {src.platform}{' · ' + src.branch if src.branch else ''}…", "tool")
        try:
            data = _dump(await collect_source(src, brand))
        except (OlostepError, RuntimeError) as e:
            return f"failed: {e}"
        collected[source_id] = data
        return json.dumps({"reviews": len(data["reviews"]), "menu_items": len(data["menu"]), "rating": data.get("rating")})

    @tool
    async def search_web(query: str) -> str:
        """Search the web with Olostep (e.g. food-group posts or blog reviews about a dish). Returns top links."""
        log(state, f"Searching: {query}", "tool")
        try:
            links = await olostep.search(query, limit=6)
        except OlostepError as e:
            return f"failed: {e}"
        return json.dumps([{"url": l["url"], "title": l.get("title")} for l in links])

    @tool
    async def scrape_url(url: str) -> str:
        """Scrape any public page (blog / article) and extract reviews about the brand from it."""
        log(state, f"Reading {url[:70]}…", "tool")
        src = Source(id=sid(url), platform="blog", url=url, confirmed=True)
        try:
            data = _dump(await collect_source(src, brand))
        except (OlostepError, RuntimeError) as e:
            return f"failed: {e}"
        extra_reviews.extend(data["reviews"])
        return f"{len(data['reviews'])} reviews extracted"

    tools = {t.name: t for t in (scrape_source, search_web, scrape_url)}
    focus = state.get("focus")
    plan = [{"source_id": s.id, "platform": s.platform, "branch": s.branch, "url": s.url} for s in confirmed]
    messages = [
        SystemMessage(content=(
            "You are the data-collection step of Zaiqa, a restaurant review analyst. Collect reviews and menus for the brand. "
            "Call scrape_source for EVERY confirmed source (you may call several tools in one turn). "
            + (f"The owner asked a focused question: '{focus}'. If the sources give few mentions, you may use search_web "
               "and scrape_url (max 2 extra pages) to find more evidence. " if focus else
               "Only use search_web/scrape_url if fewer than 20 reviews were collected. ")
            + "When done, reply with a one-line summary and no tool calls.")),
        HumanMessage(content=f"Brand: {brand}, {city}. Confirmed sources: {json.dumps(plan)}"),
    ]
    llm = chat(0).bind_tools(list(tools.values()))
    offline = os.getenv("OFFLINE", "0") == "1"
    if offline:
        log(state, "Offline replay: collecting confirmed sources from cache")
    for _ in range(0 if offline else 6):
        try:
            ai: AIMessage = await llm.ainvoke(messages)
        except Exception as e:  # noqa: BLE001
            log(state, f"Agent fell back to plain collection ({str(e)[:80]})")
            break
        messages.append(ai)
        if not ai.tool_calls:
            break
        results = await asyncio.gather(*(tools[c["name"]].ainvoke(c["args"]) for c in ai.tool_calls if c["name"] in tools))
        for call, res in zip([c for c in ai.tool_calls if c["name"] in tools], results):
            messages.append(ToolMessage(content=str(res), tool_call_id=call["id"]))

    # safety net: never skip a confirmed source
    missing = [s for s in confirmed if s.id not in collected]
    if missing:
        await asyncio.gather(*(scrape_source.ainvoke({"source_id": s.id}) for s in missing))

    # stable order (confirmed-source order, not scrape-completion order) so prompts and LLM cache keys repeat
    out = [collected[s.id] for s in confirmed if s.id in collected]
    if extra_reviews:
        out.append({"source_id": "agent_extra", "rating": None, "review_count": None, "reviews": extra_reviews,
                    "menu": [], "nearby": [], "deals": []})
    n_rev = sum(len(c["reviews"]) for c in out)
    n_menu = sum(len(c["menu"]) for c in out)
    log(state, f"Collected {n_rev} reviews and {n_menu} menu items from {len(out)} sources.", "step")
    return {"collected": out}


async def node_analyze(state: ZState) -> dict:
    reviews = _unique_reviews(state["collected"])
    if state.get("insights") and state.get("focus"):
        log(state, f"Reusing {len(state['insights'])} insights; finding reviews about “{state['focus']}”…", "step")
        insights = await analysis.tag_focus(reviews, state["insights"], state["focus"])
        log(state, f"{sum(i['relevant_to_focus'] for i in insights)} insights match the focus.")
        return {"insights": insights}
    menu_names = sorted({m["name"] for c in state["collected"] for m in c["menu"]})
    log(state, f"Reading {len(reviews)} reviews (Roman Urdu + English) and tagging dish · sentiment · kitchen vs delivery…", "step")
    insights = await analysis.analyze_reviews(reviews, menu_names, state.get("focus"))
    log(state, f"Extracted {len(insights)} insights.")
    return {"insights": insights}


async def node_suggest_competitors(state: ZState) -> dict:
    prof = analysis.brand_profile(state["brand"], state["collected"])
    nearby = [n for c in state["collected"] for n in c.get("nearby", [])]
    user = [{"name": n, "reason": "Named by you", "source": "user"} for n in state.get("user_competitors") or []]
    picks: list[dict] = []
    if state.get("competitor_mode", "ai") == "ai" or len(user) < 3:
        cuisine = ", ".join(sorted({m["category"] for c in state["collected"] for m in c["menu"] if m.get("category")})[:10])
        log(state, "Picking 3–5 rivals in the same cuisine, area and price band…", "step")
        picks = await analysis.suggest_competitors(state["brand"], state["city"], prof, nearby, cuisine)
    names = {u["name"].lower() for u in user}
    suggested = user + [p for p in picks if p["name"].lower() not in names]
    return {"suggested_competitors": suggested[:6]}


def node_confirm_competitors(state: ZState) -> dict:
    answer = interrupt({"type": "confirm_competitors", "competitors": state["suggested_competitors"]})
    chosen = answer.get("competitors") or []
    log(state, f"Comparing against: {', '.join(chosen) if chosen else 'no competitors'}", "step")
    by_name = {c["name"]: c for c in state["suggested_competitors"]}
    return {"competitors": [by_name.get(n, {"name": n, "reason": "Added by you", "source": "user"}) for n in chosen]}


async def node_collect_competitors(state: ZState) -> dict:
    cached = {c["name"]: c for c in state.get("competitor_data") or []}
    todo = [c for c in state.get("competitors") or [] if c["name"] not in cached]
    if todo:
        log(state, f"Finding {len(todo)} competitors on Foodpanda…", "tool")
        urls = await asyncio.gather(*(find_foodpanda_page(c["name"], state["city"]) for c in todo), return_exceptions=True)
        pairs = [(c, u) for c, u in zip(todo, urls) if isinstance(u, str)]
        log(state, f"Scraping {len(pairs)} competitor menus & reviews in parallel (Olostep batch)…", "tool")
        pages = await olostep.batch_scrape([u for _, u in pairs]) if pairs else {}
        for c, u in pairs:
            page = pages.get(u) or {}
            md = page.get("markdown_content") or ""
            parsed = _dump(parse_foodpanda(md, c["name"], None, u)) if md else {"menu": [], "reviews": [], "deals": [], "nearby": [], "rating": None, "review_count": None}
            if not parsed["menu"] or parsed["rating"] is None:
                try:  # other Foodpanda layout: fetch the menu page too
                    parsed = _dump(await scrape_foodpanda(u, c["name"]))
                except OlostepError:
                    pass
            parsed["source_id"] = sid(u)
            cached[c["name"]] = {"name": c["name"], "url": u, "collected": [parsed]}
        for c in todo:
            cached.setdefault(c["name"], {"name": c["name"], "url": None, "collected": []})
    return {"competitor_data": [cached[c["name"]] for c in state.get("competitors") or [] if c["name"] in cached]}


async def node_compare(state: ZState) -> dict:
    focus = state.get("focus")
    brand_prof = analysis.brand_profile(state["brand"], state["collected"], focus)
    comp_profs = []
    for cd in state.get("competitor_data") or []:
        p = analysis.brand_profile(cd["name"], cd["collected"], focus)
        p["url"] = cd.get("url")
        comp_profs.append(p)
    diag = analysis.diagnosis_stats(state["insights"])
    if not comp_profs:
        return {"gaps": {"gaps": [], "summary": "No competitors selected."}}
    log(state, "Comparing prices, deals, ratings and menu placement against competitors…", "step")
    gaps = await analysis.compare(brand_prof, comp_profs, diag, focus)
    return {"gaps": gaps}


MIN_REVIEWS = 3


async def node_report(state: ZState) -> dict:
    focus, mode = state.get("focus"), state.get("mode", "overall")
    insights = state["insights"]
    menu = [m for c in state["collected"] for m in c["menu"]]
    heat = analysis.dish_heatmap(insights, menu)
    diag = analysis.diagnosis_stats(insights)
    brand_prof = analysis.brand_profile(state["brand"], state["collected"], focus)
    comp_profs = [dict(analysis.brand_profile(cd["name"], cd["collected"], focus), url=cd.get("url"))
                  for cd in state.get("competitor_data") or []]
    reviews = {r["id"]: r for r in _unique_reviews(state["collected"])}
    neg_ids = []
    for i in insights:
        if i["sentiment"] == "negative" and i["review_id"] not in neg_ids:
            neg_ids.append(i["review_id"])
    worst = [{"review_id": rid, "text": reviews[rid]["text"][:500], "platform": reviews[rid]["platform"],
              "branch": reviews[rid].get("branch")} for rid in neg_ids[:5] if rid in reviews]
    focus_ins = [i for i in insights if i.get("relevant_to_focus")] if focus else []
    n_reviews = len(reviews)
    if n_reviews < MIN_REVIEWS:  # grounding: no invented diagnosis without written reviews
        log(state, f"Only {n_reviews} written review(s) found — not enough to diagnose honestly. Showing the facts only.", "step")
        llm_out = {"limited": True, "headline": f"Not enough reviews to diagnose {state['brand']} yet",
                   "diagnosis": (f"We read {n_reviews} written review(s). Ratings, menu and rivals below are shown as found; "
                                 "add a Foodpanda, TripAdvisor or other review page on the sources step to get a full diagnosis."),
                   "fixes": [], "draft_replies": [], "ranked_reasons": []}
    else:
        log(state, "Writing the report, fixes and draft replies…", "step")
        llm_out = await analysis.write_report(state["brand"], mode, focus, diag, heat, state.get("gaps") or {},
                                              brand_prof, worst, focus_ins)
    platforms = {}
    for c in state["collected"]:
        src = next((s for s in state["sources"] if s["id"] == c["source_id"]), None)
        plat = src["platform"] if src else "web"
        p = platforms.setdefault(plat, {"platform": plat, "ratings": [], "reviews_collected": 0, "menu_items": 0, "branches": []})
        p["menu_items"] += len(c.get("menu") or [])
        if c.get("rating"):
            p["ratings"].append(c["rating"])
        p["reviews_collected"] += len(c["reviews"])
        if src and src.get("branch"):
            p["branches"].append({"branch": src["branch"], "rating": c.get("rating"), "review_count": c.get("review_count")})
    scorecard = [{"platform": k, "rating": round(sum(v["ratings"]) / len(v["ratings"]), 2) if v["ratings"] else None,
                  "reviews_collected": v["reviews_collected"], "menu_items": v["menu_items"], "branches": v["branches"]} for k, v in platforms.items()]
    report = {
        "brand": state["brand"], "city": state["city"], "mode": mode, "focus": focus,
        "scorecard": scorecard, "dish_heatmap": heat, "stats": diag, "brand_profile": brand_prof,
        "competitors": comp_profs, "competitor_gaps": state.get("gaps") or {}, "focus_insights": focus_ins[:20],
        **llm_out,
    }
    log(state, "Report ready.", "done")
    return {"report": report}


def _unique_reviews(collected: list[dict]) -> list[dict]:
    seen, out = set(), []
    for c in collected:
        for r in c["reviews"]:
            key = re.sub(r"\W+", "", (r.get("author") or "") + r["text"].lower())[:120]
            if key in seen:
                continue
            seen.add(key)
            out.append(r)
    return out


# ------------------------------------------------------------------ routing
def route_start(state: ZState) -> str:
    return "analyze" if state.get("collected") else "discover"


def build_graph():
    g = StateGraph(ZState)
    g.add_node("discover", node_discover)
    g.add_node("confirm_sources", node_confirm_sources)
    g.add_node("collect", node_collect)
    g.add_node("analyze", node_analyze)
    g.add_node("suggest_competitors", node_suggest_competitors)
    g.add_node("confirm_competitors", node_confirm_competitors)
    g.add_node("collect_competitors", node_collect_competitors)
    g.add_node("compare", node_compare)
    g.add_node("report", node_report)

    g.add_conditional_edges(START, route_start, {"discover": "discover", "analyze": "analyze"})
    g.add_edge("discover", "confirm_sources")
    g.add_edge("confirm_sources", "collect")
    g.add_edge("collect", "analyze")
    g.add_conditional_edges("analyze", lambda s: "collect_competitors" if s.get("competitors") is not None else "suggest_competitors",
                            {"collect_competitors": "collect_competitors", "suggest_competitors": "suggest_competitors"})
    g.add_edge("suggest_competitors", "confirm_competitors")
    g.add_edge("confirm_competitors", "collect_competitors")
    g.add_edge("collect_competitors", "compare")
    g.add_edge("compare", "report")
    g.add_edge("report", END)
    return g.compile(checkpointer=MemorySaver())


graph = build_graph()
