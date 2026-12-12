"""B2C side: a customer asks a free-text question ("best karahi in Lahore", "reviews about Daily Deli Co").

LangGraph: route (Gemini intent parser) -> find | lookup -> END. No human pauses: customers want answers fast.
Ranking is evidence-based and computed in Python from review data, never from the LLM's opinion alone.
"""
from __future__ import annotations

import asyncio
import math
import re
from typing import Literal, Optional, TypedDict

from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, START, StateGraph
from pydantic import BaseModel, Field

from . import analysis
from .graph import _dump, _unique_reviews, log
from .llm import dumps, structured
from .models import Source
from .olostep import OlostepError, olostep
from .sources import UNSUPPORTED_SOCIAL, brand_match, collect_source, discover, foodpanda_base, scrape_foodpanda


# ------------------------------------------------------------------ LLM schemas
class Intent(BaseModel):
    intent: Literal["find", "lookup"] = Field(description="find = looking for places to eat (best X, cheap Y near Z). lookup = asking about one named restaurant/brand.")
    dish: Optional[str] = Field(None, description="Dish or cuisine for find, in English, e.g. 'karahi', 'zinger burger', 'pizza'")
    area: Optional[str] = Field(None, description="Neighbourhood if given, e.g. 'DHA', 'Gulberg', 'Johar Town'")
    budget_pkr: Optional[int] = Field(None, description="Max price per item/person if given")
    brand: Optional[str] = Field(None, description="Restaurant name for lookup, properly spelled")
    city: str = "Lahore"
    vibe: Optional[str] = Field(None, description="Extra wish: family, late night, delivery, dine-in, spicy…")


class WebMention(BaseModel):
    name: str = Field(description="Restaurant name as written")
    praise: str = Field(description="Short phrase on why the article recommends it")


class WebMentions(BaseModel):
    restaurants: list[WebMention]


class CandidateEval(BaseModel):
    name: str
    dish_positive: int = Field(description="Number of reviews praising the requested dish (or the food overall if the dish is the main item)")
    dish_negative: int = Field(description="Number of reviews complaining about the requested dish")
    order_this: str = Field(description="The specific menu item to order, with price if known")
    why: str = Field(description="One sentence, evidence based: what reviewers say")
    watch_out: Optional[str] = Field(None, description="One honest caveat from reviews (late delivery, small portion, pricey…), or null")
    quotes: list[str] = Field(description="1-2 short original review quotes (keep Roman Urdu as is)")


class CandidateEvals(BaseModel):
    candidates: list[CandidateEval]


class BrandVerdict(BaseModel):
    verdict: str = Field(description="One-line verdict a friend would give, e.g. 'Go for the pasta and truffle burger; skip delivery at peak hours.'")
    loved: list[str] = Field(description="3-4 things customers love, each concrete")
    complaints: list[str] = Field(description="2-3 recurring complaints, honest, written as short English sentences (not raw quotes)")
    order_this: list[str] = Field(description="2-3 dishes to order, with price if known")
    delivery_vs_dine_in: str = Field(description="One sentence comparing delivery experience vs dining in, based on the data")
    good_for: list[str] = Field(description="2-3 tags, e.g. 'family dinner', 'burgers', 'late night'")


class SocialPost(BaseModel):
    url: str
    platform: str
    gist: str = Field(description="What the post says, one short line")
    sentiment: Literal["positive", "negative", "neutral"]


class SocialBuzz(BaseModel):
    summary: Optional[str] = Field(None, description="1-2 sentences on what public social posts say. null if the snippets say nothing useful about the restaurant.")
    themes: list[str] = Field(default_factory=list, description="Up to 4 recurring themes (e.g. 'hi-tea buffet', 'family events')")
    posts: list[SocialPost] = Field(default_factory=list, description="Only posts clearly about this restaurant")


class SocialMentions(BaseModel):
    restaurants: list[str] = Field(description="Restaurant names these public posts recommend for the dish")


LANG = analysis.LANG_NOTE
SOCIAL_DOMAINS = ["instagram.com", "facebook.com", "tiktok.com", "reddit.com", "youtube.com"]
MIN_REVIEWS = 3  # below this we show ratings only, never a generated summary


def _platform(url: str) -> str:
    for d in SOCIAL_DOMAINS:
        if d in url:
            return d.split(".")[0]
    return "web"


async def social_buzz(brand: str, city: str, area: str | None = None) -> dict | None:
    """Low-confidence signal: titles/snippets of public social posts from Olostep Search (pages are not scraped;
    Instagram/Facebook need login)."""
    try:
        # scrape_options: Olostep renders reddit threads through its reddit parser (direct /scrapes on reddit is restricted);
        # Instagram/Facebook come back without content, so for them we only use the preview snippet
        links = await olostep.search(f"{brand} {area or ''} {city} review".replace("  ", " "), limit=12,
                                     include_domains=SOCIAL_DOMAINS, scrape=True, scrape_timeout=15)
    except OlostepError:
        return None
    snippets = [{"url": l["url"], "platform": _platform(l["url"]), "title": l.get("title"), "snippet": (l.get("description") or "")[:300]}
                for l in links if brand_match((l.get("title") or "") + " " + (l.get("description") or "") + " " + l["url"], brand)]
    if not snippets:
        return None
    try:
        b = await structured(SocialBuzz,
                             "Summarise what these public social media snippets say about the restaurant. Only use the snippets; "
                             "ignore posts about other places. Snippets are short, so be modest. " + LANG,
                             f"Restaurant: {brand}, {city}\nSnippets: {dumps(snippets)}", timeout=20)
    except RuntimeError:
        return {"summary": None, "themes": [], "posts": [], "count": len(snippets), "confidence": "low"}
    out = b.model_dump()
    threads = [l for l in links if "reddit.com" in l["url"] and "/comments/" in l["url"] and l.get("markdown_content")
               and brand_match(l["markdown_content"], brand)][:3]
    out.update(count=len(snippets), confidence="low", reddit_threads=[l["url"] for l in threads])
    out["_threads"] = [{"url": l["url"], "md": l["markdown_content"]} for l in threads]
    return out if (out["summary"] or out["posts"] or reddit) else None


# ------------------------------------------------------------------ state
class CState(TypedDict, total=False):
    run_id: str
    query: str
    city: str
    intent: dict
    answer: dict


AREAS = ["DHA", "Gulberg", "Johar Town", "Model Town", "Bahria Town", "Cantt", "Wapda Town", "Garden Town", "Iqbal Town",
         "Faisal Town", "Township", "Valencia", "Lake City", "MM Alam", "Liberty", "Mall Road", "Lakshmi Chowk", "Anarkali"]


def heuristic_intent(query: str, city: str) -> Intent:
    """Rule-based fallback for the router when Gemini is slow or down."""
    q = query.strip()
    low = q.lower()
    area = next((a for a in AREAS if a.lower() in low), None)
    budget = re.search(r"(?:under|below|less than|tak|se kam)\s*(?:rs\.?\s*)?(\d{3,5})", low)
    m = re.search(r"(?:reviews?\s+(?:about|of|for)|how is|is|about|rate)\s+(.+?)(?:\s+worth it|\s+good|\s+ka review|\?|$)", low)
    m2 = re.search(r"^(.+?)\s+(?:ka|ki|ke)\s+review", low)
    if (m or m2) and not re.search(r"\b(best|top|cheap|sab se|acha|achi|kahan|where)\b", low):
        brand = (m2 or m).group(1).strip(" ?")
        return Intent(intent="lookup", brand=brand.title(), area=area, city=city)
    dish = re.sub(r"\b(best|top|cheapest|cheap|good|in|near|me|the|lahore|karachi|islamabad|sab se|acha|achi|ache|kahan|hai|mein|"
                  r"where|to|eat|find|under|below|rs|\d+)\b", " ", low)
    for a in AREAS:
        dish = dish.replace(a.lower(), " ")
    return Intent(intent="find", dish=" ".join(dish.split()) or q, area=area, budget_pkr=int(budget.group(1)) if budget else None, city=city)


async def node_route(state: CState) -> dict:
    log(state, f"Understanding “{state['query']}”…", "step")
    city = state.get("city") or "Lahore"
    try:
        it = await structured(
            Intent,
            "Parse a food question from a customer in Pakistan. Queries may be English, Urdu or Roman Urdu "
            "('Lahore mein sab se achi karahi', 'Daily Deli ka review'). Default city is the one given.",
            f"Default city: {city}\nQuery: {state['query']}",
            timeout=12, fast=True,
        )
    except RuntimeError:
        it = heuristic_intent(state["query"], city)
    if it.intent == "lookup" and not it.brand:
        it.intent = "find"
    if it.intent == "find" and not it.dish:
        it.dish = state["query"]
    what = f"looking up {it.brand}" if it.intent == "lookup" else f"finding the best {it.dish}" + (f" in {it.area}" if it.area else "")
    log(state, f"Intent: {what}, {it.city}" + (f", under Rs {it.budget_pkr}" if it.budget_pkr else ""), "step")
    return {"intent": it.model_dump()}


# ------------------------------------------------------------------ find
def _brand_key(slug_or_name: str) -> str:
    s = re.sub(r"[^a-z0-9]+", " ", slug_or_name.lower())
    s = re.sub(r"\b(lahore|lhr|restaurant|the|and|co)\b", " ", s)
    return " ".join(s.split()[:2])


async def node_find(state: CState) -> dict:
    it = state["intent"]
    dish, city, area = it["dish"], it["city"], it.get("area")
    where = f"{area} {city}" if area else city

    log(state, f"Searching Foodpanda and food guides for {dish} in {where}…", "tool")
    fp_q = olostep.search(f"best {dish} {where} foodpanda", limit=15, include_domains=["foodpanda.pk"])
    web_q = olostep.search(f"best {dish} in {where}", limit=6, scrape=True, scrape_timeout=12,
                           exclude_domains=["foodpanda.pk", "facebook.com", "instagram.com", "tiktok.com", "youtube.com"])
    soc_q = olostep.search(f"best {dish} in {where}", limit=10, include_domains=SOCIAL_DOMAINS)
    fp_links, web_links, soc_links = await asyncio.gather(fp_q, web_q, soc_q, return_exceptions=True)
    soc_links = [] if isinstance(soc_links, Exception) else soc_links
    fp_links = [] if isinstance(fp_links, Exception) else fp_links
    web_links = [] if isinstance(web_links, Exception) else web_links

    # what food guides recommend ("talked about online")
    articles = [l for l in web_links if l.get("markdown_content")]
    mentions: list[dict] = []
    if articles:
        log(state, f"Reading {len(articles)} food guides for recommendations…")
        text = "\n\n".join(f"# {a.get('title')}\n{(a['markdown_content'] or '')[:6000]}" for a in articles)
        wm = await structured(WebMentions,
                              f"List the restaurants these articles recommend for {dish} in {city}. Only real restaurant names in {city}.",
                              text[:40000])
        mentions = [m.model_dump() for m in wm.restaurants]

    # public social posts (titles/snippets only) -> which places people mention
    social_names: list[str] = []
    if soc_links:
        snip = [{"title": l.get("title"), "snippet": (l.get("description") or "")[:250], "platform": _platform(l["url"])} for l in soc_links]
        try:
            sm = await structured(SocialMentions, f"List restaurant names these public posts recommend for {dish} in {city}. Only names clearly present.",
                                  dumps(snip), timeout=20, fast=True)
            social_names = sm.restaurants
        except RuntimeError:
            pass

    # candidates: one Foodpanda page per brand, prefer the requested area
    cands: dict[str, dict] = {}
    for l in fp_links:
        fb = foodpanda_base(l.get("url", ""))
        if not fb:
            continue
        code, slug, url = fb
        key = _brand_key(slug)
        in_area = bool(area) and area.lower().replace(" ", "-") in slug
        if key not in cands or (in_area and not cands[key]["in_area"]):
            cands[key] = {"key": key, "slug": slug, "url": url, "in_area": in_area, "title": l.get("title") or slug}
    for m in mentions:  # web buzz boost
        for c in cands.values():
            if brand_match(c["slug"], m["name"]) or brand_match(m["name"], c["key"]):
                c["web"] = m["praise"]
    for c in cands.values():
        c["social"] = any(brand_match(c["slug"], n) for n in social_names)
    picked = sorted(cands.values(), key=lambda c: (not (c.get("web") or c.get("social")), not c["in_area"]))[:6]
    if not picked:
        return {"answer": {"type": "find", "query": state["query"], "intent": it, "results": [], "web_mentions": mentions,
                           "note": "No restaurants found on Foodpanda for this search."}}

    log(state, f"Reading menus and reviews of {len(picked)} places in parallel…", "tool")
    log(state, UNSUPPORTED_SOCIAL)
    pages = await asyncio.gather(*(scrape_foodpanda(c["url"], c["key"]) for c in picked), return_exceptions=True)

    toks = [t for t in re.findall(r"[a-z]+", dish.lower()) if len(t) > 2]
    blocks = []
    for c, p in zip(picked, pages):
        if isinstance(p, Exception) or p.get("unavailable") or (not p["reviews"] and not p["menu"]):
            continue
        p = _dump(p)
        name = re.sub(r"\s*\|.*$", "", c["title"]).replace("Reviews ", "").strip() or c["slug"]
        name = re.sub(r"\s*-?\s*(foodpanda|Food Delivery|menu in |menu$|order online).*$", "", name, flags=re.I).strip()
        dish_items = [m for m in p["menu"] if any(t in (m["name"] + " " + m.get("description", "")).lower() for t in toks)]
        if it.get("budget_pkr"):
            dish_items = [m for m in dish_items if (m.get("price_pkr") or 0) <= it["budget_pkr"]] or dish_items
        c.update(name=name, rating=p.get("rating"), review_count=p.get("review_count"), items=dish_items[:6],
                 n_reviews=len(p["reviews"]))
        blocks.append({"name": name, "rating": p.get("rating"), "review_count": p.get("review_count"),
                       "matching_menu": [{"name": m["name"], "price_pkr": m.get("price_pkr")} for m in dish_items[:6]],
                       "reviews": [r["text"][:250] for r in p["reviews"][:30]], "web_praise": c.get("web")})
    if not blocks:
        return {"answer": {"type": "find", "query": state["query"], "intent": it, "results": [], "web_mentions": mentions,
                           "note": "Could not read any of the candidate pages."}}

    log(state, f"Weighing {sum(len(b['reviews']) for b in blocks)} reviews for {dish}…", "step")
    ev = await structured(
        CandidateEvals,
        f"A customer wants the best {dish}" + (f" under Rs {it['budget_pkr']}" if it.get("budget_pkr") else "")
        + (f" ({it['vibe']})" if it.get("vibe") else "") + ". For EACH restaurant, count reviews praising / complaining about "
        f"{dish} (if the restaurant is a {dish} specialist, overall food praise counts), pick what to order from matching_menu, "
        "and be honest about caveats. Use only the given data. " + LANG,
        dumps(blocks),
    )
    by_name = {e.name.lower(): e for e in ev.candidates}
    results = []
    for c in picked:
        if "name" not in c:
            continue
        e = by_name.get(c["name"].lower()) or next((x for k, x in by_name.items() if brand_match(k, c["name"])), None)
        if not e:
            continue
        if c.get("n_reviews", 0) == 0:  # grounding: nothing to quote, so no generated claims
            e = CandidateEval(name=c["name"], dish_positive=0, dish_negative=0,
                              order_this=(f"{c['items'][0]['name']} (Rs {c['items'][0]['price_pkr']})" if c.get("items") else "—"),
                              why="No written reviews on Foodpanda yet; ranked on rating only.", watch_out=None, quotes=[])
        rc = int(re.sub(r"\D", "", str(c.get("review_count") or "0")) or 0)
        # transparent score: Foodpanda rating, review volume, dish sentiment in reviews, food-guide mention
        score = ((c.get("rating") or 4.0) * 10 + math.log10(rc + 1) * 4 + (e.dish_positive - 2 * e.dish_negative) * 2
                 + (6 if c.get("web") else 0) + (2 if c.get("social") else 0) + (3 if c.get("in_area") else 0)
                 + (4 if c.get("items") else -6))
        results.append({
            "name": c["name"], "url": c["url"].replace("/reviews", ""), "rating": c.get("rating"),
            "review_count": c.get("review_count"), "web_praise": c.get("web"), "in_area": c.get("in_area"),
            "social": c.get("social", False), "n_reviews": c.get("n_reviews", 0),
            "menu": c.get("items") or [], "dish_positive": e.dish_positive, "dish_negative": e.dish_negative,
            "order_this": e.order_this, "why": e.why, "watch_out": e.watch_out, "quotes": e.quotes[:2],
            "score": round(score, 1),
        })
    results.sort(key=lambda r: -r["score"])
    log(state, f"Ranked {len(results)} places.", "done")
    return {"answer": {"type": "find", "query": state["query"], "intent": it, "results": results[:5],
                       "web_mentions": mentions[:8], "social_mentions": social_names[:8],
                       "method": "Ranked by Foodpanda rating, number of reviews, how reviewers talk about the dish, food-guide mentions, "
                                 "social buzz (small weight) and area match."}}


# ------------------------------------------------------------------ lookup
def _norm(x: str) -> str:
    return re.sub(r"[^a-z0-9]", "", (x or "").lower())


async def node_lookup(state: CState) -> dict:
    it = state["intent"]
    brand, city, area = it["brand"], it["city"], it.get("area")
    buzz_task = asyncio.create_task(social_buzz(brand, city, area))
    srcs = await discover(brand, city, None, log=lambda m: log(state, m))
    fp = [s for s in srcs if s.platform == "foodpanda" and s.confirmed]

    # 1) prefer the branch in the area the customer named
    area_note = None
    if area:
        in_area = [s for s in fp if _norm(area) in _norm((s.branch or "") + s.url)]
        if not in_area:
            log(state, f"Looking for a {area} branch…", "tool")
            try:
                links = await olostep.search(f"{brand} {area} {city} foodpanda", limit=6, include_domains=["foodpanda.pk"])
            except OlostepError:
                links = []
            from .sources import branch_from_slug, sid
            for l in links:
                fb = foodpanda_base(l.get("url", ""))
                if fb and brand_match(fb[1], brand) and _norm(area) in _norm(fb[1]):
                    in_area.append(Source(id=sid(fb[2]), platform="foodpanda", url=fb[2], branch=branch_from_slug(fb[1], brand), confirmed=True))
        fp = in_area + [s for s in fp if s not in in_area]
        area_hit = bool(in_area)
    review_sites = [s for s in srcs if s.platform in ("tripadvisor", "blog") and brand_match(s.title + " " + s.url, brand)]
    maps = [s for s in srcs if s.platform == "google_maps" and (s.confirmed or brand_match(s.title + " " + s.url, brand))]
    buzz = await buzz_task
    threads = (buzz or {}).pop("_threads", []) if buzz else []
    reddit = threads  # public Reddit threads are real written opinions: read them as review sources
    chosen: list[Source] = fp[:4] + maps[:1] + review_sites[:3]
    if not chosen:
        return {"answer": {"type": "lookup", "query": state["query"], "brand": brand, "city": city, "intent": it, "found": False,
                           "social": buzz, "note": f"Couldn't find {brand} on Foodpanda, Google Maps or review sites."}}

    log(state, f"Reading {len(chosen)} pages ({len(fp[:4])} Foodpanda, {len(maps[:1])} Maps, {len(review_sites[:3])} review sites, "
               f"{len(reddit)} Reddit threads)…", "tool")
    log(state, UNSUPPORTED_SOCIAL)
    pages = await asyncio.gather(*(collect_source(s, brand) for s in chosen), return_exceptions=True)
    collected = []
    for s, p in zip(chosen, pages):
        if isinstance(p, Exception):
            continue
        p = _dump(p)
        if p.get("unavailable"):
            log(state, f"Foodpanda page for {s.branch or brand} is closed or unlisted, skipped.")
            continue
        p["source_id"] = s.id
        p["_platform"], p["_branch"], p["_url"] = s.platform, s.branch, s.url
        collected.append(p)
    # Reddit threads (content already fetched by the social search)
    from .sources import extract_reviews_md, sid as _sid
    from .models import Review
    for t in threads:
        try:
            raw = await extract_reviews_md(t["md"], brand, t["url"])
        except RuntimeError:
            continue
        revs = [Review(id=_sid(t["url"], r["text"][:80], str(i)), platform="reddit", source_url=t["url"], text=r["text"],
                       author=r.get("author"), date=r.get("date")).model_dump() for i, r in enumerate(raw) if r.get("text")]
        collected.append({"source_id": _sid(t["url"]), "rating": None, "review_count": None, "reviews": revs, "menu": [],
                          "nearby": [], "deals": [], "_platform": "reddit", "_branch": None, "_url": t["url"]})
    if area:
        area_hit = any(c["_platform"] == "foodpanda" and _norm(area) in _norm((c.get("_branch") or "") + (c.get("address") or "") + c["_url"])
                       for c in collected)
        if not area_hit:
            area_note = f"No {area} branch found on Foodpanda; showing what we found for {brand} across {city}."

    reviews = _unique_reviews(collected)
    menu = [m for c in collected for m in c["menu"]]
    ratings = [{"platform": c["_platform"], "branch": c.get("_branch"), "rating": c.get("rating"), "review_count": c.get("review_count"),
                "address": c.get("address"), "in_area": bool(area) and _norm(area) in _norm((c.get("_branch") or "") + (c.get("address") or ""))}
               for c in collected if c.get("rating")]
    sources_read = [{"platform": c["_platform"], "url": c["_url"], "reviews": len(c["reviews"])} for c in collected]
    base = {"type": "lookup", "query": state["query"], "brand": brand, "city": city, "intent": it, "found": True,
            "ratings": ratings, "reviews_read": len(reviews), "area_note": area_note, "sources_read": sources_read}

    # 2) grounding: no reviews -> no generated summary
    if len(reviews) < MIN_REVIEWS:
        log(state, f"Only {len(reviews)} review(s) found — not enough to summarise honestly.", "step")
        return {"answer": {**base, "limited": True, "social": buzz,
                           "quotes": [{"text": r["text"][:400], "platform": r["platform"], "url": r["source_url"]} for r in reviews],
                           "note": f"We found {brand} but only {len(reviews)} written review(s), so we won't summarise. "
                                   "Ratings and social posts are shown as-is."}}

    log(state, f"Reading {len(reviews)} reviews…", "step")
    insights = await analysis.analyze_reviews(reviews, sorted({m["name"] for m in menu}))
    heat = analysis.dish_heatmap(insights, menu)
    stats = analysis.diagnosis_stats(insights)
    prof = analysis.brand_profile(brand, collected)
    pos_quotes = [i["quote"] for i in insights if i["sentiment"] == "positive"][:25]
    neg_quotes = [i["quote"] for i in insights if i["sentiment"] == "negative"][:25]
    verdict = await structured(
        BrandVerdict,
        "You are a friend who has read every review of this restaurant. Give a customer an honest, specific summary. "
        "STRICT: every 'loved' item must be supported by a positive quote and every complaint by a negative quote given below; "
        "if there are no negative quotes, return an empty complaints list. Never invent dishes not in the data. " + LANG,
        dumps({"brand": brand, "profile": prof, "dish_heatmap": [{k: v for k, v in h.items() if k != "quotes"} for h in heat[:12]],
               "positive_quotes": pos_quotes, "negative_quotes": neg_quotes, "negative_by_type": stats["negative_by_type"]}),
    )
    v = verdict.model_dump()
    if not neg_quotes:
        v["complaints"] = []
    log(state, "Done.", "done")
    return {"answer": {
        **base, "limited": False, "social": buzz, "price": {"median": prof["median_price"], "deals": prof["deals"]},
        "dishes": heat[:8], "stats": {k: stats[k] for k in ("positive", "negative", "negative_by_type", "evidence", "praise")},
        **v,
    }}


def build_consumer_graph():
    g = StateGraph(CState)
    g.add_node("route", node_route)
    g.add_node("find", node_find)
    g.add_node("lookup", node_lookup)
    g.add_edge(START, "route")
    g.add_conditional_edges("route", lambda s: s["intent"]["intent"], {"find": "find", "lookup": "lookup"})
    g.add_edge("find", END)
    g.add_edge("lookup", END)
    return g.compile(checkpointer=MemorySaver())


consumer_graph = build_consumer_graph()
