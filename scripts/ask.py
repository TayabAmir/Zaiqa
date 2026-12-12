"""Ask Zaiqa a customer question: python scripts/ask.py "best karahi in Lahore" [api]"""
import json, sys, time, httpx
q = sys.argv[1]; API = sys.argv[2] if len(sys.argv) > 2 else "http://localhost:8000"
c = httpx.Client(base_url=API, timeout=60)
rid = c.post("/api/ask", json={"query": q}).json()["id"]
seen = 0
while True:
    r = c.get(f"/api/runs/{rid}").json()
    for l in r["logs"][seen:]: print(f"  [{l['t']:>5}s] {l['msg']}")
    seen = len(r["logs"])
    if r["status"] in ("done", "error"): break
    time.sleep(1.5)
if r["status"] == "error": sys.exit(r["error"])
a = r["report"]
json.dump(a, open("data/last_answer.json", "w"), indent=1, ensure_ascii=False)
if a["type"] == "find":
    for i, x in enumerate(a["results"], 1):
        print(f"{i}. {x['name']} ★{x['rating']} ({x['review_count']}) score={x['score']} web={'y' if x['web_praise'] else 'n'}\n   order: {x['order_this']}\n   why: {x['why']}\n   watch: {x['watch_out']}")
else:
    print("VERDICT:", a.get("verdict")); print("LOVED:", a.get("loved")); print("COMPLAINTS:", a.get("complaints")); print("ORDER:", a.get("order_this")); print("RATINGS:", a.get("ratings"))
