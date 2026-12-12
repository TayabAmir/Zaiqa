"""Drive the Zaiqa API end to end: start → confirm sources → confirm competitors → report → follow-up."""
import json, sys, time, httpx
API = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000"
BRAND = sys.argv[2] if len(sys.argv) > 2 else "Daily Deli Co"
c = httpx.Client(base_url=API, timeout=60)

def wait(rid, seen=[0], last=[None]):
    if last[0] != rid: seen[0], last[0] = 0, rid
    while True:
        r = c.get(f"/api/runs/{rid}").json()
        for l in r["logs"][seen[0]:]: print(f"  [{l['t']:>6}s] {l['kind']:5} {l['msg']}")
        seen[0] = len(r["logs"])
        if r["status"] in ("waiting", "done", "error"): return r
        time.sleep(2)

rid = c.post("/api/runs", json={"brand": BRAND, "city": "Lahore"}).json()["id"]
r = wait(rid)
srcs = r["pending"]["sources"]
for s in srcs: print("   ", "✔" if s["confirmed"] else " ", s["platform"], s.get("branch") or "", s["url"][:80])
fp = [s["id"] for s in srcs if s["confirmed"] and s["platform"] == "foodpanda"][:4]
other = [s["id"] for s in srcs if s["confirmed"] and s["platform"] != "foodpanda"]
c.post(f"/api/runs/{rid}/resume", json={"payload": {"source_ids": fp + other, "mode": "overall", "competitor_mode": "ai"}})
r = wait(rid)
if r["status"] == "error": sys.exit(r["error"])
comps = r["pending"]["competitors"]
for x in comps: print("    rival:", x["name"], "—", x["reason"])
c.post(f"/api/runs/{rid}/resume", json={"payload": {"competitors": [x["name"] for x in comps[:3]]}})
r = wait(rid)
if r["status"] == "error": sys.exit(r["error"])
rep = r["report"]
print("\nHEADLINE:", rep["headline"]); print("DIAGNOSIS:", rep["diagnosis"])
print("NEG BY TYPE:", rep["stats"]["negative_by_type"])
print("HEATMAP:", [(h["dish"], h["mentions"], h["score"]) for h in rep["dish_heatmap"][:8]])
print("COMPETITORS:", [(x["name"], x["rating"], x["median_burger_price"], x["deals"]) for x in rep["competitors"]])
print("FIXES:"); [print("  -", f["title"]) for f in rep["fixes"]]
json.dump(rep, open("data/last_report.json", "w"), indent=1, ensure_ascii=False)

q = "Why isn't my zinger burger selling?" if BRAND.lower().startswith("kfc") else "Why isn't my Truffle Burger selling more?"
fid = c.post(f"/api/runs/{rid}/followup", json={"question": q}).json()["id"]
r = wait(fid)
if r["status"] == "error": sys.exit(r["error"])
rep = r["report"]
print("\nFOCUSED:", rep["headline"]); print("ITEM:", rep["brand_profile"].get("focus_item"))
for x in rep["ranked_reasons"]: print("  #", x["confidence"], x["reason"])
json.dump(rep, open("data/last_focused.json", "w"), indent=1, ensure_ascii=False)
