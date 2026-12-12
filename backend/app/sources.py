"""Brand discovery and per-platform collectors (all web data via Olostep)."""
from __future__ import annotations

import asyncio
import hashlib
import re
from urllib.parse import quote_plus, urlparse

from .llm import structured
from .models import ExtractedReviews, MenuItem, Review, Source
from .olostep import OlostepError, olostep

SUPPORTED = {"foodpanda", "google_maps", "tripadvisor", "website", "blog"}
SKIP_DOMAINS = ("tiktok.com", "youtube.com", "pinterest.", "linkedin.com", "twitter.com", "x.com")


def sid(*parts: str) -> str:
    return hashlib.md5("|".join(parts).encode()).hexdigest()[:10]


def slugify(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def platform_of(url: str) -> str:
    host = urlparse(url).netloc.lower()
    if "foodpanda." in host:
        return "foodpanda"
    if "google." in host and "/maps" in url:
        return "google_maps"
    if "tripadvisor." in host:
        return "tripadvisor"
    if "instagram.com" in host:
        return "instagram"
    if "facebook.com" in host:
        return "facebook"
    return "blog"


def foodpanda_base(url: str) -> tuple[str, str, str] | None:
    """-> (code, slug, canonical reviews url)"""
    m = re.search(r"foodpanda\.pk/restaurant/([a-z0-9]+)/([a-z0-9\-]+)", url)
    if not m:
        return None
    code, slug = m.group(1), m.group(2)
    return code, slug, f"https://www.foodpanda.pk/restaurant/{code}/{slug}/reviews"


def branch_from_slug(slug: str, brand: str) -> str:
    b = slugify(brand)
    rest = slug
    for token in b.split("-"):
        rest = re.sub(rf"^{re.escape(token)}-?", "", rest)
    rest = re.sub(r"-[a-z0-9]{4}$", "", rest)  # trailing vendor code like -lou2
    return rest.replace("-", " ").title() or "Main"


GENERIC = {"the", "and", "lahore", "restaurant", "restaurants", "cafe", "co", "pk", "by"}


def brand_match(text: str, brand: str) -> bool:
    """Strict: every distinctive brand word must appear (2-word brands need both: 'Masala Wala' != 'Masala Lounge').
    Brands of 4+ words may miss one. Also matches the joined form ('masalawala')."""
    toks = [t for t in slugify(brand).split("-") if len(t) > 1 and t not in GENERIC]
    if not toks:
        return False
    t = slugify(text)
    if "".join(toks) in t.replace("-", ""):
        return True
    need = len(toks) - 1 if len(toks) >= 4 else len(toks)
    return sum(tok in t for tok in toks) >= need


# ---------------------------------------------------------------- discovery
async def discover(brand: str, city: str, given: dict[str, str] | None = None, log=print) -> list[Source]:
    given = {k: v for k, v in (given or {}).items() if v}
    sources: dict[str, Source] = {}

    def add(url: str, title: str = "", confirmed: bool = False, note: str = ""):
        plat = platform_of(url)
        if any(d in url for d in SKIP_DOMAINS):
            return
        branch = None
        if plat == "foodpanda":
            fb = foodpanda_base(url)
            if not fb:
                return
            code, slug, url = fb
            branch = branch_from_slug(slug, brand)
            key = f"fp:{code}"
            confirmed = confirmed or brand_match(slug, brand)
        else:
            url = url.split("?srsltid")[0]
            key = url.rstrip("/").lower()
            if plat == "blog" and given.get("website") and urlparse(given["website"]).netloc in url:
                plat = "website"
        if key in sources:
            return
        supported = plat in SUPPORTED
        sources[key] = Source(
            id=sid(key), platform=plat, url=url, title=title[:120], branch=branch,
            confirmed=confirmed and supported, supported=supported,
            note=note or ("" if supported else "Needs login — skipped"),
        )

    for k, url in given.items():
        add(url, f"Provided {k}", confirmed=True, note="provided by you")

    log(f"Searching the web for {brand} in {city}…")
    queries = [
        olostep.search(f"{brand} {city}", limit=12),
        olostep.search(f"{brand} {city} foodpanda", limit=15, include_domains=["foodpanda.pk"]),
        olostep.search(f"{brand} {city} reviews", limit=10),
    ]
    results = await asyncio.gather(*queries, return_exceptions=True)
    for res in results:
        if isinstance(res, Exception):
            log(f"search failed: {res}")
            continue
        for link in res:
            url, title = link.get("url", ""), link.get("title") or ""
            plat = platform_of(url)
            relevant = brand_match(url + " " + title, brand)
            if plat == "foodpanda" or relevant:
                add(url, title, confirmed=relevant and plat in ("tripadvisor", "website"))

    if not any(s.platform == "google_maps" for s in sources.values()):
        log("Looking the brand up on Google Maps…")
        maps_url = f"https://www.google.com/maps/search/{quote_plus(brand + ' ' + city)}?hl=en"
        try:
            d = await olostep.google_maps(maps_url)
            if d.get("title"):
                s = Source(
                    id=sid(maps_url), platform="google_maps", url=maps_url,
                    title=f"{d.get('title')} — {d.get('address', '')}"[:160],
                    confirmed=brand_match(d.get("title", ""), brand),
                    rating=d.get("totalScore"), review_count=str(d.get("reviewsCount") or ""),
                    note="Rating & review count (Google does not expose review text)",
                )
                sources[maps_url] = s
        except OlostepError as e:
            log(f"maps lookup failed: {e}")

    order = {"foodpanda": 0, "google_maps": 1, "tripadvisor": 2, "website": 3, "blog": 4, "instagram": 5, "facebook": 6}
    out = sorted(sources.values(), key=lambda s: (order.get(s.platform, 9), not s.confirmed, s.branch or ""))
    return out[:25]


# ---------------------------------------------------------------- foodpanda parsing
RE_RATING = re.compile(r"(\d(?:\.\d)?)/5\((\d[\d,]*\+?)\)")
RE_REVIEW = re.compile(r"^(?P<author>[^\n\d]{1,40}?)(?P<date>\d{2}/\d{2}/\d{4})(?P<text>.+)$", re.M)
RE_SECTION = re.compile(r"\n([^\n]{2,60})\n-{3,}\n")
RE_ITEM = re.compile(r"###\s+(?P<name>[^\n]+)\n(?:\s*\n)*\s*(?:from\s+)?Rs\.\s*(?P<price>[\d,]+)(?:\s*\n(?:\s*\n)*\s*(?P<desc>[^\n!\[]{3,300}))?")
RE_RATING_B = re.compile(r"Ratings and reviews\s*\n+\s*(\d(?:\.\d)?)\s*\n+\s*All Ratings \((\d[\d,]*\+?)\)")
RE_REVIEW_B = re.compile(
    r"\n\n(?P<author>[^\n]{1,40})\n\n(?:Top Reviewer\n\n)?(?P<ago>\d+ (?:minute|hour|day|week|month|year)s? ago|yesterday|today)\n\n(?P<text>.+?)\n\nHelpful",
    re.S,
)
RE_NEARBY = re.compile(
    r"\n\s*(?P<name>[^\n]{2,60}?)\n\s*\n\s*(?P<rating>\d(?:\.\d)?)\((?P<count>\d[\d,]*\+?)\)A11Y[^\n]*(?P<rest>(?:\n[^\n]*){0,24})"
)


def parse_foodpanda(md: str, brand: str, branch: str | None, url: str) -> dict:
    out: dict = {"rating": None, "review_count": None, "menu": [], "reviews": [], "nearby": [], "deals": [], "address": None}
    m = RE_RATING.search(md)
    if m:
        out["rating"], out["review_count"] = float(m.group(1)), m.group(2)

    # nearby restaurants block (competitor candidates)
    nearby_start = len(md)
    for nm in RE_NEARBY.finditer(md):
        nearby_start = min(nearby_start, nm.start())
        rest = nm.group("rest")
        price = re.search(r"(Expensive|Moderate|Budget|Cheap|Inexpensive) price range", rest)
        cuisine = re.search(r"Cuisines ([^\n]+)", rest)
        name = nm.group("name").strip()
        if name.lower() in ("ad", "new") or brand_match(name, brand):
            continue
        out["nearby"].append({
            "name": name, "rating": float(nm.group("rating")), "reviews": nm.group("count"),
            "price_range": price.group(1) if price else None, "cuisine": cuisine.group(1).strip() if cuisine else None,
        })

    # menu (before the nearby block)
    menu_md = md[:nearby_start]
    sections = [(s.start(), s.group(1).strip()) for s in RE_SECTION.finditer(menu_md)]
    def section_at(pos: int) -> str:
        cur = ""
        for start, name in sections:
            if start < pos:
                cur = name
        return cur
    seen = set()
    for i, it in enumerate(RE_ITEM.finditer(menu_md)):
        name = it.group("name").strip()
        cat = section_at(it.start())
        if name.lower() in seen:
            continue
        seen.add(name.lower())
        desc = (it.group("desc") or "").strip()
        in_deal = bool(re.search(r"deal|combo|bundle|meal", cat + " " + name, re.I))
        mi = MenuItem(
            brand=brand, name=name, price_pkr=int(it.group("price").replace(",", "")), category=cat,
            description=desc, position=len(out["menu"]) + 1, in_deal=in_deal, branch=branch,
        )
        out["menu"].append(mi)
        if in_deal:
            out["deals"].append({"name": name, "price_pkr": mi.price_pkr, "description": desc})
    # mark items mentioned inside a deal description as in_deal
    deal_text = " ".join((d["name"] + " " + d["description"]).lower() for d in out["deals"])
    for mi in out["menu"]:
        core = re.sub(r"\(.*?\)", "", mi.name.lower()).strip()
        if len(core) > 4 and core in deal_text:
            mi.in_deal = True

    addr = [a for a in RE_ADDRESS.findall(md[nearby_start:]) if not re.search(r"\d{2}/\d{2}/\d{4}", a)]
    out["address"] = addr[0].strip() if addr else None

    # layout B (newer reviews page): "Ratings and reviews / 4.9 / All Ratings (5000+)" + "Name / 2 weeks ago / text / Helpful"
    if out["rating"] is None:
        mb = RE_RATING_B.search(md)
        if mb:
            out["rating"], out["review_count"] = float(mb.group(1)), mb.group(2)
    for rm in RE_REVIEW_B.finditer(md):
        text = rm.group("text").strip()
        if 1 < len(text) < 1500:
            out["reviews"].append(Review(
                id=sid(url, rm.group(0)), platform="foodpanda", source_url=url, branch=branch,
                date=rm.group("ago"), text=text, author=rm.group("author").strip(),
            ))

    # layout A reviews: "Name DD/MM/YYYY text" lines, after the nearby block
    tail = md[nearby_start:]
    for rm in RE_REVIEW.finditer(tail):
        text = rm.group("text").strip()
        if len(text) < 2 or text.startswith(("Monday", "Rs.")):
            continue
        d, mo, y = rm.group("date").split("/")
        out["reviews"].append(Review(
            id=sid(url, rm.group(0)), platform="foodpanda", source_url=url, branch=branch,
            date=f"{y}-{mo}-{d}", text=text, author=rm.group("author").strip(),
        ))
    return out


# ---------------------------------------------------------------- collectors
def is_foodpanda_dead(md: str) -> bool:
    head = md[:600]
    return "Food delivery in" in head and "from the best restaurants" in head and not RE_RATING.search(md) and not RE_RATING_B.search(md)


RE_ADDRESS = re.compile(r"\n\n([^\n]{8,140}(?:Lahore|Karachi|Islamabad|Rawalpindi)[^\n]{0,40})\n\n")


async def scrape_foodpanda(url: str, brand: str, branch: str | None = None) -> dict:
    """Scrape a Foodpanda reviews page; if this layout has no menu, also read the menu page."""
    res = await olostep.scrape(url, formats=["markdown"], wait_ms=3000)
    md = res.get("markdown_content") or ""
    if is_foodpanda_dead(md):  # closed/unlisted vendor: Foodpanda redirects to its city homepage
        return {"rating": None, "review_count": None, "menu": [], "reviews": [], "nearby": [], "deals": [],
                "address": None, "unavailable": True}
    data = parse_foodpanda(md, brand, branch, url)
    if not data["menu"] and url.endswith("/reviews"):
        try:
            menu_res = await olostep.scrape(url[: -len("/reviews")], formats=["markdown"], wait_ms=3000)
            extra = parse_foodpanda(menu_res.get("markdown_content") or "", brand, branch, url)
            data["menu"], data["deals"] = extra["menu"], extra["deals"]
            data["nearby"] = data["nearby"] or extra["nearby"]
            data["rating"] = data["rating"] or extra["rating"]
            data["review_count"] = data["review_count"] or extra["review_count"]
            if not data["reviews"]:
                data["reviews"] = extra["reviews"]
        except OlostepError:
            pass
    return data


async def collect_foodpanda(src: Source, brand: str) -> dict:
    data = await scrape_foodpanda(src.url, brand, src.branch)
    data["source_id"] = src.id
    return data


async def collect_google_maps(src: Source, brand: str) -> dict:
    d = await olostep.google_maps(src.url)
    reviews = [
        Review(id=sid(src.url, r.get("reviewId") or r.get("text", "")), platform="google_maps", source_url=src.url,
               date=(r.get("publishedAtDate") or "")[:10] or None, rating=r.get("stars"), text=r.get("text") or "",
               author=r.get("name"))
        for r in d.get("reviews") or [] if r.get("text")
    ]
    return {"source_id": src.id, "rating": d.get("totalScore"), "review_count": str(d.get("reviewsCount") or ""),
            "distribution": d.get("reviewsDistribution"), "reviews": reviews, "menu": [], "nearby": [
                {"name": p.get("title"), "rating": p.get("totalScore"), "reviews": str(p.get("reviewsCount"))}
                for p in d.get("peopleAlsoSearch") or []], "deals": []}


REVIEW_SCHEMA = {"type": "object", "properties": {"reviews": {"type": "array", "items": {"type": "object", "properties": {
    "author": {"type": "string"}, "date": {"type": "string"}, "rating": {"type": "number"}, "text": {"type": "string"}}}}}}


async def extract_reviews_md(md: str, brand: str, url: str) -> list[dict]:
    """Gemini: pull opinions about ONE named restaurant out of any page's markdown (blog, listing, Reddit thread)."""
    md = (md or "")[:60000]
    if not md:
        return []
    out = await structured(
        ExtractedReviews,
        "Extract customer reviews/opinions about the NAMED restaurant only from this page. Keep the original wording "
        "(English, Urdu or Roman Urdu). For blogs, treat the author's opinions on its dishes as reviews (one per point). "
        "For Reddit/forum threads, each comment that gives an opinion on THIS restaurant is one review; skip comments about "
        "other places. Menu listings, prices, addresses and ads are NOT reviews. Return an empty list if there are none.",
        f"Restaurant: {brand}\nURL: {url}\n\n{md}",
    )
    return [r.model_dump() for r in out.reviews]


async def collect_generic(src: Source, brand: str) -> dict:
    """TripAdvisor / blogs / website: Olostep llm_extract first, Gemini over the markdown as fallback."""
    reviews_raw: list[dict] = []
    if src.platform in ("tripadvisor", "website"):  # single-restaurant pages only; multi-place pages need the name filter below
        try:
            ex = await olostep.extract(src.url, REVIEW_SCHEMA, wait_ms=3000)
            reviews_raw = [r for r in ex.get("reviews") or [] if r.get("text")]
        except OlostepError:
            pass
    if not reviews_raw:
        res = await olostep.scrape(src.url, formats=["markdown"], wait_ms=3000)
        reviews_raw = await extract_reviews_md(res.get("markdown_content") or "", brand, src.url)
    reviews = [
        Review(id=sid(src.url, r.get("text", "")[:80], str(i)), platform=src.platform, source_url=src.url,
               date=r.get("date"), rating=r.get("rating"), text=r["text"], author=r.get("author"))
        for i, r in enumerate(reviews_raw)
    ]
    return {"source_id": src.id, "rating": None, "review_count": None, "reviews": reviews, "menu": [], "nearby": [], "deals": []}


async def collect_source(src: Source, brand: str) -> dict:
    if src.platform == "foodpanda":
        return await collect_foodpanda(src, brand)
    if src.platform == "google_maps":
        return await collect_google_maps(src, brand)
    return await collect_generic(src, brand)


async def find_foodpanda_page(name: str, city: str) -> str | None:
    links = await olostep.search(f"{name} {city} foodpanda", limit=6, include_domains=["foodpanda.pk"])
    for l in links:
        fb = foodpanda_base(l.get("url", ""))
        if fb and brand_match(fb[1], name):
            return fb[2]
    for l in links:
        fb = foodpanda_base(l.get("url", ""))
        if fb:
            return fb[2]
    return None
