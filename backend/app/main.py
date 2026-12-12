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

from fastapi import FastAPI, HTTPException  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from langgraph.types import Command  # noqa: E402
from pydantic import BaseModel  # noqa: E402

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
    try:
        async for chunk in run.graph.astream(inp, cfg(run.id), stream_mode="updates"):
            if "__interrupt__" in chunk:
                run.pending = chunk["__interrupt__"][0].value
                run.status = "waiting"
                return
        snap = await run.graph.aget_state(cfg(run.id))
        run.report = snap.values.get("answer") if run.kind == "customer" else snap.values.get("report")
        run.status = "done"
        run.save({k: v for k, v in snap.values.items() if k != "report"})
    except Exception as e:  # noqa: BLE001
        run.status, run.error = "error", f"{type(e).__name__}: {e}"
        run.log(run.error, "error")
        run.save()


def start(run: Run, inp: Any) -> None:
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
async def create_run(req: StartReq):
    if not req.brand.strip():
        raise HTTPException(400, "brand is required")
    run = Run(uuid.uuid4().hex[:12], req.brand.strip(), req.city.strip() or "Lahore")
    run.log(f"Starting Zaiqa for {run.brand}, {run.city}", "step")
    start(run, {"run_id": run.id, "brand": run.brand, "city": run.city, "links": req.links})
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
async def followup(rid: str, req: FollowupReq):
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
    run = Run(uuid.uuid4().hex[:12], brand, city, parent=rid)
    run.log(f"Focused question: “{req.question}” — reusing collected data", "step")
    inp = {k: state.get(k) for k in ("brand", "city", "links", "sources", "collected", "competitors", "competitor_data")}
    inp.update({"run_id": run.id, "mode": "focused", "focus": req.question, "insights": state.get("insights") or [], "report": None,
                "competitors": state.get("competitors") or []})
    start(run, inp)
    return {"id": run.id}


class AskReq(BaseModel):
    query: str
    city: str = "Lahore"


@app.post("/api/ask")
async def ask(req: AskReq):
    """Customer (B2C) question: 'best karahi in Lahore', 'reviews about Daily Deli Co'."""
    q = req.query.strip()
    if not q:
        raise HTTPException(400, "query is required")
    run = Run(uuid.uuid4().hex[:12], q, req.city.strip() or "Lahore", kind="customer")
    start(run, {"run_id": run.id, "query": q, "city": run.city})
    return {"id": run.id}


@app.get("/api/runs")
def list_runs():
    with db() as con:
        rows = con.execute("SELECT id,brand,city,status,created FROM runs ORDER BY created DESC LIMIT 20").fetchall()
    return [{"id": r[0], "brand": r[1], "city": r[2], "status": r[3], "created": r[4]} for r in rows]
