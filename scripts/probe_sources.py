"""Phase 0: which sources return usable reviews for a real Lahore restaurant?"""
import asyncio, json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from dotenv import load_dotenv; load_dotenv(Path(__file__).resolve().parents[1] / ".env")
from app.olostep import olostep, OlostepError

BRAND = sys.argv[1] if len(sys.argv) > 1 else "Daily Deli Co"
CITY = "Lahore"

async def main():
    report = {}
    links = await olostep.search(f"{BRAND} {CITY} restaurant reviews foodpanda instagram facebook", limit=15)
    print("SEARCH:"); [print("  ", l["url"]) for l in links]
    def pick(*keys):
        return next((l["url"] for l in links if any(k in l["url"] for k in keys)), None)
    targets = {
        "google_maps": f"https://www.google.com/maps/search/{BRAND.replace(' ', '+')}+{CITY}?hl=en",
        "foodpanda": pick("foodpanda.pk"),
        "instagram": pick("instagram.com"),
        "facebook": pick("facebook.com"),
        "blog": next((l["url"] for l in links if not any(k in l["url"] for k in ("foodpanda","instagram","facebook","google","tiktok","youtube"))), None),
    }
    if not targets["foodpanda"]:
        fp = await olostep.search(f"{BRAND} {CITY} foodpanda", limit=5, include_domains=["foodpanda.pk"])
        targets["foodpanda"] = fp[0]["url"] if fp else None
    for name, url in targets.items():
        if not url:
            report[name] = "no url found"; continue
        try:
            if name == "google_maps":
                d = await olostep.google_maps(url)
                revs = d.get("reviews") or []
                report[name] = f"{url}\n    title={d.get('title')} score={d.get('totalScore')} count={d.get('reviewsCount')} reviews_returned={len(revs)}"
                if revs: report[name] += f"\n    e.g. {revs[0].get('stars')}★ {str(revs[0].get('text'))[:120]}"
            else:
                r = await olostep.scrape(url, wait_ms=3000)
                md = r.get("markdown_content") or ""
                hits = sum(md.lower().count(w) for w in ("review", "rating", "★", "stars"))
                report[name] = f"{url}\n    markdown_chars={len(md)} review_words={hits} title={(r.get('page_metadata') or {}).get('title')}"
        except OlostepError as e:
            report[name] = f"{url}\n    ERROR {e}"
    print("\nPROBE RESULTS")
    for k, v in report.items(): print(f"- {k}: {v}")

asyncio.run(main())
