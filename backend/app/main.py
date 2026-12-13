"""FastAPI app: start runs, poll progress, resume after confirmations, ask follow-ups."""
from __future__ import annotations

import asyncio
import json
import os
import sqlite3
import time
import uuid
from pathlib import Path
from typing import Any, Optional

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[2] / ".env")

from fastapi import FastAPI, HTTPException, Request  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from langgraph.types import Command  # noqa: E402
from pydantic import BaseModel  # noqa: E402

from . import access  # noqa: E402
from .consumer import consumer_graph  # noqa: E402
from .graph import LOGGERS, graph  # noqa: E402

DB_PATH = Path(os.getenv("DB_PATH", Path(__file__).resolve().parents[2] / "data" / "zaiqa.db"))
DB_PATH.parent.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="Zaiqa API")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


# ------------------------------------------------------------------ storage
def db() -> sqlite3.Connection:
    con = sqlite3.connect(DB_PATH)
    con.execute("CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, parent TEXT, brand TEXT, city TEXT, status TEXT, "
                "created REAL, report TEXT, state TEXT)")
    return con


class Run:
    def __init__(self, rid: str, brand: str, city: str, parent: Optional[str] = None, kind: str = "owner"):
        self.id, self.brand, self.city, self.parent, self.kind = rid, brand, city, parent, kind
        self.graph = consumer_graph if kind == "customer" else graph
        self.status = "running"  # running | waiting | done | error
        self.logs: list[dict] = []
        self.pending: Optional[dict] = None
        self.report: Optional[dict] = None
        self.error: Optional[str] = None
        self.created = time.time()
        self.task: Optional[asyncio.Task] = None
        self.payer: Optional[access.Payer] = None  # whose keys pay; visitor keys live here in memory only

    def log(self, msg: str, kind: str = "info") -> None:
        self.logs.append({"t": round(time.time() - self.created, 1), "msg": msg, "kind": kind})

    def public(self) -> dict:
        return {"id": self.id, "kind": self.kind, "parent": self.parent, "brand": self.brand, "city": self.city, "status": self.status,
                "logs": self.logs, "pending": self.pending, "report": self.report, "error": self.error}

    def save(self, state: dict | None = None) -> None:
        with db() as con:
            con.execute("INSERT OR REPLACE INTO runs VALUES (?,?,?,?,?,?,?,?)",
                        (self.id, self.parent, self.brand, self.city, self.status, self.created,
                         json.dumps(self.report) if self.report else None, json.dumps(state) if state else None))


RUNS: dict[str, Run] = {}


def cfg(rid: str) -> dict:
    return {"configurable": {"thread_id": rid}, "recursion_limit": 50}


async def drive(run: Run, inp: Any) -> None:
    """Run the graph until it finishes or hits an interrupt."""
    run.status, run.pending = "running", None
    bad: set = set()
    if run.payer and run.payer.mode == "own_keys":  # this task (and its child tasks) use the visitor's keys
        access.OLOSTEP_KEY.set(run.payer.olostep)
        access.GEMINI_KEY.set(run.payer.gemini)
        access.BAD_KEYS.set(bad)
    try:
        async for chunk in run.graph.astream(inp, cfg(run.id), stream_mode="updates"):
            if bad:
                raise RuntimeError(access.rejected_message(bad))
            if "__interrupt__" in chunk:
                run.pending = chunk["__interrupt__"][0].value
                run.status = "waiting"
                return
        if bad:
            raise RuntimeError(access.rejected_message(bad))
        snap = await run.graph.aget_state(cfg(run.id))
        run.report = snap.values.get("answer") if run.kind == "customer" else snap.values.get("report")
        run.status = "done"
        run.save({k: v for k, v in snap.values.items() if k != "report"})
    except Exception as e:  # noqa: BLE001
        run.status, run.error = "error", (access.rejected_message(bad) if bad else f"{type(e).__name__}: {e}")
        run.log(run.error, "error")
        if run.payer:
            run.payer.refund()  # a failed run doesn't use up a promo credit
        run.save()


def pay(request: Request) -> access.Payer:
    try:
        return access.charge(request.headers)
    except access.AccessError as e:
        raise HTTPException(e.status, str(e)) from None


def start(run: Run, inp: Any, payer: Optional[access.Payer] = None) -> None:
    run.payer = payer
    RUNS[run.id] = run
    LOGGERS[run.id] = run.log
    run.task = asyncio.create_task(drive(run, inp))


# ------------------------------------------------------------------ API
class StartReq(BaseModel):
    brand: str
    city: str = "Lahore"
    links: dict[str, str] = {}


class ResumeReq(BaseModel):
    payload: dict


class FollowupReq(BaseModel):
    question: str


@app.get("/api/health")
def health():
    return {"ok": True, "olostep": bool(os.getenv("OLOSTEP_API_KEY")), "gemini": bool(os.getenv("GEMINI_API_KEY")),
            "offline": os.getenv("OFFLINE", "0") == "1"}


@app.post("/api/runs")
async def create_run(req: StartReq, request: Request):
    if not req.brand.strip():
        raise HTTPException(400, "brand is required")
    payer = pay(request)
    run = Run(uuid.uuid4().hex[:12], req.brand.strip(), req.city.strip() or "Lahore")
    run.log(f"Starting Zaiqa for {run.brand}, {run.city}", "step")
    start(run, {"run_id": run.id, "brand": run.brand, "city": run.city, "links": req.links}, payer)
    return {"id": run.id}


@app.get("/api/runs/{rid}")
def get_run(rid: str):
    run = RUNS.get(rid)
    if run:
        return run.public()
    with db() as con:
        row = con.execute("SELECT id,parent,brand,city,status,report FROM runs WHERE id=?", (rid,)).fetchone()
    if not row:
        raise HTTPException(404, "run not found")
    return {"id": row[0], "parent": row[1], "brand": row[2], "city": row[3], "status": row[4], "logs": [],
            "pending": None, "report": json.loads(row[5]) if row[5] else None, "error": None}


@app.post("/api/runs/{rid}/resume")
async def resume(rid: str, req: ResumeReq):
    run = RUNS.get(rid)
    if not run or run.status != "waiting":
        raise HTTPException(409, "run is not waiting for input")
    run.pending = None
    run.status = "running"
    run.task = asyncio.create_task(drive(run, Command(resume=req.payload)))
    return {"ok": True}


@app.post("/api/runs/{rid}/followup")
async def followup(rid: str, req: FollowupReq, request: Request):
    """New focused run that reuses the parent's confirmed sources, collected data and competitors."""
    parent = RUNS.get(rid)
    state = None
    if parent and parent.status == "done":
        state = (await graph.aget_state(cfg(rid))).values
    else:
        with db() as con:
            row = con.execute("SELECT state FROM runs WHERE id=?", (rid,)).fetchone()
        state = json.loads(row[0]) if row and row[0] else None
    if not state:
        raise HTTPException(409, "parent run has no finished data")
    brand, city = state["brand"], state["city"]
    payer = pay(request)
    run = Run(uuid.uuid4().hex[:12], brand, city, parent=rid)
    run.log(f"Focused question: “{req.question}” — reusing collected data", "step")
    inp = {k: state.get(k) for k in ("brand", "city", "links", "sources", "collected", "competitors", "competitor_data")}
    inp.update({"run_id": run.id, "mode": "focused", "focus": req.question, "insights": state.get("insights") or [], "report": None,
                "competitors": state.get("competitors") or []})
    start(run, inp, payer)
    return {"id": run.id}


class AskReq(BaseModel):
    query: str
    city: str = "Lahore"


@app.post("/api/ask")
async def ask(req: AskReq, request: Request):
    """Customer (B2C) question: 'best karahi in Lahore', 'reviews about Daily Deli Co'."""
    q = req.query.strip()
    if not q:
        raise HTTPException(400, "query is required")
    payer = pay(request)
    run = Run(uuid.uuid4().hex[:12], q, req.city.strip() or "Lahore", kind="customer")
    start(run, {"run_id": run.id, "query": q, "city": run.city}, payer)
    return {"id": run.id}


@app.get("/api/runs")
def list_runs():
    with db() as con:
        rows = con.execute("SELECT id,brand,city,status,created FROM runs ORDER BY created DESC LIMIT 20").fetchall()
    return [{"id": r[0], "brand": r[1], "city": r[2], "status": r[3], "created": r[4]} for r in rows]


# ------------------------------------------------------------------ access: own keys or promo credits
class RedeemReq(BaseModel):
    code: str


@app.get("/api/access")
def access_status(request: Request):
    return access.status(request.headers)


def _client_ip(request: Request) -> str:
    """Docker/nginx sets X-Real-IP. On a single-container host (Render), IP_HEADER=x-forwarded-for:
    the first address is the visitor's (best effort; the per-code cap is the real limit)."""
    h = os.getenv("IP_HEADER", "x-real-ip").lower()
    val = (request.headers.get(h) or "").split(",")[0].strip()
    return val or (request.client.host if request.client else "unknown")


@app.post("/api/free")
def claim_free(request: Request):
    try:
        return access.claim_free(_client_ip(request))
    except access.AccessError as e:
        raise HTTPException(e.status, str(e)) from None


@app.post("/api/promo/redeem")
def redeem(req: RedeemReq, request: Request):
    ip = _client_ip(request)
    try:
        return access.redeem(req.code, ip)
    except access.AccessError as e:
        raise HTTPException(e.status, str(e)) from None


# Single-container deploy (Render): serve the built React app from the same server.
STATIC_DIR = Path(os.getenv("STATIC_DIR", ""))
if os.getenv("STATIC_DIR") and STATIC_DIR.is_dir():
    from fastapi.responses import FileResponse  # noqa: E402
    from fastapi.staticfiles import StaticFiles  # noqa: E402

    app.mount("/assets", StaticFiles(directory=STATIC_DIR / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/"):
            raise HTTPException(404, "Not found")
        f = (STATIC_DIR / path).resolve()
        if path and f.is_file() and STATIC_DIR.resolve() in f.parents:
            return FileResponse(f)
        return FileResponse(STATIC_DIR / "index.html")
