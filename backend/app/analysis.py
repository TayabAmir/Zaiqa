"""LLM tools: analyze_reviews, suggest_competitors, compare, write_report + pure aggregation."""
from __future__ import annotations

import asyncio
import re
from collections import Counter, defaultdict
from statistics import median

from .llm import dumps, structured
from .models import CompetitorPicks, Gaps, InsightBatch, RelevantIds, ReportOut

LANG_NOTE = (
    "Reviews from Pakistan are often Roman Urdu mixed with English, e.g. 'taste kamaal tha but rider ne 1 ghanta laga diya' "
    "(taste was great but the rider took an hour) or 'thanda pohancha' (arrived cold). Understand them natively. "
    "Never translate quotes: copy the exact original words."
)


# ------------------------------------------------------------------ analyze_reviews
async def analyze_reviews(reviews: list[dict], menu_names: list[str], focus: str | None = None) -> list[dict]:
    if not reviews:
        return []
    system = (
        "You are a restaurant review analyst. For each review output one or more insights (one per distinct dish/topic). "
        "Map dishes to the canonical menu names when they match (e.g. 'truffle fries' -> the menu's 'Truffle Fries'). "
        "complaint_type says where the ROOT CAUSE lives, even for positive insights: food quality/taste/portion = kitchen; "
        "late, cold/soggy on arrival, spilled, rider = delivery; staff/branch/wrong order = service; value = price. "
        "A review that is only 'good'/'amazing' gets one positive insight with topic 'overall' and complaint_type 'kitchen'. "
        + LANG_NOTE
    )
    if focus:
        system += f" FOCUS: '{focus}'. Set relevant_to_focus=true for insights about it (including spelling variants, Roman Urdu, related items)."
    chunks = [reviews[i:i + 25] for i in range(0, len(reviews), 25)]

    async def run(chunk):
        payload = [{"review_id": r["id"], "platform": r["platform"], "branch": r.get("branch"), "rating": r.get("rating"),
                    "text": r["text"][:800]} for r in chunk]
        out = await structured(InsightBatch, system, f"Menu items: {dumps(menu_names[:120])}\n\nReviews:\n{dumps(payload)}")
        return [i.model_dump() for i in out.insights]

    raw = await asyncio.gather(*(run(c) for c in chunks), return_exceptions=True)
    results = [r for r in raw if not isinstance(r, Exception)]
    if not results:
        raise raw[0]  # every chunk failed
    by_id = {r["id"]: r for r in reviews}
    insights = []
    for batch in results:
        for ins in batch:
            r = by_id.get(ins["review_id"])
            if not r:
                continue
            ins["platform"], ins["branch"], ins["date"] = r["platform"], r.get("branch"), r.get("date")
            insights.append(ins)
    return insights


async def tag_focus(reviews: list[dict], insights: list[dict], focus: str) -> list[dict]:
    """Follow-up runs: reuse existing insights, one cheap call to mark which reviews are about the focus."""
    payload = [{"id": r["id"], "branch": r.get("branch"), "text": r["text"][:300]} for r in reviews]
    chunks = [payload[i:i + 150] for i in range(0, len(payload), 150)]
    system = ("Return the ids of reviews that are about the owner's focus question (dish, topic, branch or deal), "
              "including spelling variants and Roman Urdu. " + LANG_NOTE)
    outs = await asyncio.gather(*(structured(RelevantIds, system, f"FOCUS: {focus}\nReviews: {dumps(c)}") for c in chunks))
    ids = {i for o in outs for i in o.review_ids}
    toks = [t for t in re.findall(r"[a-z]+", focus.lower()) if len(t) > 3 and t not in STOP]
    out = []
    for ins in insights:
        hit = ins["review_id"] in ids and (not ins.get("dish") or not toks
                                          or any(t in (ins.get("dish") or "").lower() + (ins.get("topic") or "") + ins["quote"].lower() for t in toks)
                                          or len([x for x in insights if x["review_id"] == ins["review_id"]]) == 1)
        out.append(dict(ins, relevant_to_focus=bool(hit)))
    return out


# ------------------------------------------------------------------ aggregation (pure python)
def dish_heatmap(insights: list[dict], menu: list[dict]) -> list[dict]:
    price = {m["name"].lower(): m.get("price_pkr") for m in menu}
    agg: dict[str, Counter] = defaultdict(Counter)
    quotes: dict[str, list] = defaultdict(list)
    for i in insights:
        d = (i.get("dish") or "").strip()
        if not d or d.lower() in ("overall", "food", "none"):
            continue
        agg[d][i["sentiment"]] += 1
        if i["sentiment"] == "negative":
            agg[d][f"neg_{i['complaint_type']}"] += 1
        if len(quotes[d]) < 3:
            quotes[d].append({"quote": i["quote"], "sentiment": i["sentiment"], "platform": i["platform"]})
    rows = []
    for dish, c in agg.items():
        total = c["positive"] + c["negative"] + c["neutral"]
        rows.append({
            "dish": dish, "mentions": total, "positive": c["positive"], "negative": c["negative"], "neutral": c["neutral"],
            "score": round((c["positive"] - c["negative"]) / total, 2) if total else 0,
            "top_issue": max(("kitchen", "delivery", "service", "price"), key=lambda k: c[f"neg_{k}"]) if c["negative"] else None,
            "price_pkr": price.get(dish.lower()), "quotes": quotes[dish],
        })
    rows.sort(key=lambda r: (-r["mentions"], r["score"]))
    return rows[:20]


def diagnosis_stats(insights: list[dict]) -> dict:
    neg = [i for i in insights if i["sentiment"] == "negative"]
    by_type = Counter(i["complaint_type"] for i in neg)
    by_platform: dict[str, Counter] = defaultdict(Counter)
    for i in neg:
        by_platform[i["platform"]][i["complaint_type"]] += 1
    pos_kitchen = sum(1 for i in insights if i["sentiment"] == "positive" and i["complaint_type"] == "kitchen")
    evidence: dict[str, list] = defaultdict(list)
    for i in neg:
        if len(evidence[i["complaint_type"]]) < 6:
            evidence[i["complaint_type"]].append({"quote": i["quote"], "platform": i["platform"], "branch": i.get("branch"), "dish": i.get("dish")})
    praise = [{"quote": i["quote"], "platform": i["platform"], "dish": i.get("dish")}
              for i in insights if i["sentiment"] == "positive" and len(i["quote"]) > 12][:6]
    total = len(insights) or 1
    return {
        "total_insights": len(insights), "negative": len(neg), "positive": sum(i["sentiment"] == "positive" for i in insights),
        "negative_by_type": dict(by_type), "negative_by_platform": {k: dict(v) for k, v in by_platform.items()},
        "kitchen_praise": pos_kitchen, "evidence": dict(evidence), "praise": praise,
        "negative_share": round(len(neg) / total, 2),
        "primary_problem": by_type.most_common(1)[0][0] if by_type else None,
    }


def brand_profile(name: str, collected: list[dict], focus: str | None = None) -> dict:
    """Summarise ratings, menu, deals for a brand (used for the competitor table)."""
    ratings = [c["rating"] for c in collected if c.get("rating")]
    menu = [m for c in collected for m in c.get("menu", [])]
    prices = [m["price_pkr"] for m in menu if m.get("price_pkr")]
    burgers = [m["price_pkr"] for m in menu if m.get("price_pkr") and re.search(r"burger", m["name"], re.I) and not m.get("in_deal")]
    deals = [d for c in collected for d in c.get("deals", [])]
    has_menu = bool(menu)  # no menu page read -> unknown, not zero
    prof = {
        "name": name,
        "rating": round(sum(ratings) / len(ratings), 2) if ratings else None,
        "review_count": next((c.get("review_count") for c in collected if c.get("review_count")), None),
        "menu_items": len({m["name"] for m in menu}) if has_menu else None,
        "median_price": int(median(prices)) if prices else None,
        "median_burger_price": int(median(burgers)) if burgers else None,
        "deals": len({d["name"] for d in deals}) if has_menu else None,
        "menu_source": sorted({m.get("platform", "") for m in menu}) if has_menu else [],
        "deal_names": sorted({d["name"] for d in deals})[:6],
    }
    if focus:
        prof["focus_item"] = match_item(menu, focus)
    return prof


STOP = {"why", "isnt", "isn", "my", "the", "selling", "not", "is", "t", "s", "sell", "more", "does", "doesn", "what", "about",
        "how", "doing", "a", "an", "of", "our", "your", "item", "dish", "well", "good", "bad"}


def match_item(menu: list[dict], focus: str) -> dict | None:
    """Find the menu item a focused question is about. Name matches beat description matches;
    a plain (non-deal) item beats a deal; cheaper standard item beats premium variants on ties."""
    toks = [t for t in re.findall(r"[a-z]+", focus.lower()) if t not in STOP and len(t) > 2]
    if not toks:
        return None
    best, best_key = None, None
    for m in menu:
        name = m["name"].lower()
        desc = (m.get("description") or "").lower()
        name_hits = sum(t in name for t in toks)
        desc_hits = sum(t in desc for t in toks)
        if name_hits + desc_hits == 0:
            continue
        extra_words = len(re.findall(r"[a-z]+", name)) - name_hits  # 'Zinger Burger' beats 'Mighty Zinger Burger Combo'
        key = (name_hits, -extra_words if name_hits else 0, desc_hits, not m.get("in_deal"), -(m.get("price_pkr") or 0))
        if best_key is None or key > best_key:
            best, best_key = m, key
    if not best:
        return None
    menu_len = max((x.get("position", 0) for x in menu), default=0)
    core = [t for t in toks if t in best["name"].lower()] or toks
    in_deal = any(x.get("in_deal") and any(t in (x["name"] + " " + (x.get("description") or "")).lower() for t in core) for x in menu)
    return {"name": best["name"], "price_pkr": best.get("price_pkr"), "position": best.get("position"), "menu_size": menu_len,
            "category": best.get("category"), "in_deal": in_deal or best.get("in_deal", False), "description": best.get("description", "")}


# ------------------------------------------------------------------ competitors
async def suggest_competitors(brand: str, city: str, profile: dict, nearby: list[dict], cuisine_hint: str) -> list[dict]:
    seen, cands = set(), []
    for n in nearby:
        key = re.sub(r"\s*-\s*.*$", "", n["name"]).strip().lower()
        if key and key not in seen:
            seen.add(key)
            cands.append(n)
    out = await structured(
        CompetitorPicks,
        "You pick direct competitors for a restaurant: same cuisine, same area, same price band. Prefer candidates from the "
        "Foodpanda 'nearby' list (real data). Return 4 picks, each with a one-line concrete reason. Use the names exactly as given.",
        f"Brand: {brand} ({city}). Profile: {dumps(profile)}. What they sell: {cuisine_hint}\nCandidates: {dumps(cands[:25])}",
    )
    by_name = {c["name"].lower(): c for c in cands}
    picks = []
    for p in out.competitors[:5]:
        meta = by_name.get(p.name.lower(), {})
        picks.append({"name": p.name, "reason": p.reason, "rating": meta.get("rating"), "reviews": meta.get("reviews"),
                      "price_range": meta.get("price_range"), "source": "ai"})
    return picks


async def compare(brand_prof: dict, comp_profs: list[dict], diag: dict, focus: str | None) -> dict:
    system = (
        "You are a restaurant growth analyst. Compare the brand with each competitor using ONLY the data given. "
        "Be concrete and numeric (prices in Rs, ratings, deal counts, menu position). "
        "A null value means the data was NOT collected: never describe it as zero or as missing from the menu, "
        "and do not compare on that dimension. "
        "If a focus item is given, compare that same item across competitors first (price, deal inclusion, menu position)."
    )
    user = f"Brand: {dumps(brand_prof)}\nBrand problems: {dumps({k: diag[k] for k in ('negative_by_type', 'primary_problem')})}\nCompetitors: {dumps(comp_profs)}"
    if focus:
        user += f"\nFOCUS: {focus}"
    out = await structured(Gaps, system, user)
    return out.model_dump()


async def write_report(brand: str, mode: str, focus: str | None, diag: dict, heatmap: list[dict], gaps: dict,
                       brand_prof: dict, worst: list[dict], focus_insights: list[dict]) -> dict:
    system = (
        "You are Zaiqa, a growth advisor for Pakistani restaurant owners. Write a sharp, data-backed report. "
        "Separate kitchen problems from delivery problems explicitly. Every claim must point to numbers or original quotes "
        "from the input. A null value means not collected, never zero. Fixes must be specific actions doable this week (e.g. 'switch fries to vented boxes', "
        "'add the zinger to the Rs 1,499 family deal', 'move it into the top 5 on Foodpanda'). " + LANG_NOTE
    )
    system += " Draft replies MUST mirror the reviewer's language: Roman Urdu reviews get Roman Urdu (mixed with English) replies."
    if mode == "focused":
        system += (f" FOCUSED MODE on '{focus}': fill ranked_reasons (3-5, most likely first) using review mentions, price vs "
                   "competitors, menu position, deal inclusion and portion. Fixes are for this item/topic only.")
    user = dumps({
        "brand": brand, "mode": mode, "focus": focus, "diagnosis_stats": {k: v for k, v in diag.items() if k != "praise"},
        "praise": diag.get("praise"), "dish_heatmap": [{k: v for k, v in h.items() if k != "quotes"} | {"quotes": h["quotes"][:2]} for h in heatmap[:12]],
        "brand_profile": brand_prof, "competitor_gaps": gaps, "worst_reviews": worst, "focus_insights": focus_insights[:30],
    })
    out = await structured(ReportOut, system, user)
    return out.model_dump()
