"""Who pays for a run: the visitor's own API keys, or the server's keys via a promo-code credit.

No accounts. The browser sends either its own keys (X-Olostep-Key + X-Gemini-Key) or a promo token
(X-Promo-Token) it got by redeeming a code. Visitor keys are used for that run only and never stored.

Env:
  ACCESS_GATE    on (default) | off  — off lets anyone use the server keys (local demo).
  PROMO_CODES    "CODE:credits[:max_redemptions],..." e.g. "ZAIQA-DEMO:2:200,JUDGES:10"
  FREE_RUNS      "runs:total:per_network" (default "1:100:10"): every new browser gets `runs` free runs, without a
                 code. At most `per_network` browsers per IP (people sharing one Wi-Fi still each get one) and
                 `total` overall. "0" turns it off.
"""
from __future__ import annotations

import hashlib
import os
import secrets
import sqlite3
import time
from contextvars import ContextVar
from dataclasses import dataclass
from pathlib import Path

DB_PATH = Path(os.getenv("DB_PATH", Path(__file__).resolve().parents[2] / "data" / "zaiqa.db"))

# Keys for the code currently running (set per run task; asyncio copies them into child tasks).
OLOSTEP_KEY: ContextVar[str | None] = ContextVar("OLOSTEP_KEY", default=None)
GEMINI_KEY: ContextVar[str | None] = ContextVar("GEMINI_KEY", default=None)


# Filled when a visitor key is rejected, so the run can fail with a clear message instead of "nothing found".
BAD_KEYS: ContextVar[set | None] = ContextVar("BAD_KEYS", default=None)


def key_rejected(which: str) -> None:
    bad = BAD_KEYS.get()
    if bad is not None:
        bad.add(which)


def rejected_message(bad: set) -> str:
    names = " and ".join(sorted({"olostep": "Olostep", "gemini": "Gemini"}[b] for b in bad))
    return f"Your {names} API key was rejected. Check it on the API keys page and try again."


def olostep_key() -> str:
    return OLOSTEP_KEY.get() or os.getenv("OLOSTEP_API_KEY", "")


def gemini_key() -> str | None:
    return GEMINI_KEY.get() or os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")


def gate_on() -> bool:
    return os.getenv("ACCESS_GATE", "on").lower() not in ("off", "0", "false", "no")


def promo_codes() -> dict[str, tuple[int, int | None]]:
    out = {}
    for part in os.getenv("PROMO_CODES", "").split(","):
        bits = [b.strip() for b in part.split(":")]
        if not bits[0]:
            continue
        credits = int(bits[1]) if len(bits) > 1 and bits[1] else 2
        cap = int(bits[2]) if len(bits) > 2 and bits[2] else None
        out[bits[0].upper()] = (credits, cap)
    return out


def _db() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(DB_PATH)
    con.execute("CREATE TABLE IF NOT EXISTS promo_tokens (token TEXT PRIMARY KEY, code TEXT, credits INTEGER, "
                "visitor TEXT, created REAL)")
    return con


def _visitor(ip: str) -> str:
    # store a salted hash, not the raw IP
    return hashlib.sha256(f"{os.getenv('PROMO_SALT', 'zaiqa')}|{ip}".encode()).hexdigest()[:20]


class AccessError(Exception):
    def __init__(self, status: int, msg: str):
        super().__init__(msg)
        self.status = status


def redeem(code: str, ip: str) -> dict:
    code = (code or "").strip().upper()
    codes = promo_codes()
    if code not in codes:
        raise AccessError(400, "That promo code isn't valid.")
    credits, cap = codes[code]
    v = _visitor(ip)
    with _db() as con:
        row = con.execute("SELECT token, credits FROM promo_tokens WHERE code=? AND visitor=?", (code, v)).fetchone()
        if row:  # same visitor again: give back the same token, no new credits
            return {"token": row[0], "credits": row[1], "again": True}
        used = con.execute("SELECT COUNT(*) FROM promo_tokens WHERE code=?", (code,)).fetchone()[0]
        if cap is not None and used >= cap:
            raise AccessError(410, "This promo code has been used up.")
        token = secrets.token_urlsafe(24)
        con.execute("INSERT INTO promo_tokens VALUES (?,?,?,?,?)", (token, code, credits, v, time.time()))
    return {"token": token, "credits": credits, "again": False}


FREE = "__FREE__"


def free_runs() -> tuple[int, int, int]:
    bits = [b.strip() for b in os.getenv("FREE_RUNS", "1:100:10").split(":")]
    num = lambda k, d: int(bits[k]) if len(bits) > k and bits[k] else d  # noqa: E731
    return num(0, 1), num(1, 100), num(2, 10)


def claim_free(ip: str) -> dict:
    """One free-run token per browser; the browser calls this once, on its first visit."""
    runs, total, per_net = free_runs()
    if not gate_on() or runs <= 0:
        raise AccessError(404, "No free runs on this server.")
    v = _visitor(ip)
    with _db() as con:
        if con.execute("SELECT COUNT(*) FROM promo_tokens WHERE code=?", (FREE,)).fetchone()[0] >= total:
            raise AccessError(410, "The free runs are used up for now. Add your own keys or a promo code.")
        if con.execute("SELECT COUNT(*) FROM promo_tokens WHERE code=? AND visitor=?", (FREE, v)).fetchone()[0] >= per_net:
            raise AccessError(429, "Free runs for your network are used up. Add your own keys or a promo code.")
        token = secrets.token_urlsafe(24)
        con.execute("INSERT INTO promo_tokens VALUES (?,?,?,?,?)", (token, FREE, runs, v, time.time()))
    return {"token": token, "credits": runs}


def credits_left(token: str | None) -> int | None:
    if not token:
        return None
    with _db() as con:
        row = con.execute("SELECT credits FROM promo_tokens WHERE token=?", (token,)).fetchone()
    return row[0] if row else None


def _change(token: str, delta: int) -> bool:
    with _db() as con:
        if delta < 0:
            cur = con.execute("UPDATE promo_tokens SET credits = credits + ? WHERE token=? AND credits >= ?", (delta, token, -delta))
        else:
            cur = con.execute("UPDATE promo_tokens SET credits = credits + ? WHERE token=?", (delta, token))
        return cur.rowcount == 1


@dataclass
class Payer:
    mode: str                 # own_keys | promo | open
    olostep: str | None = None
    gemini: str | None = None
    token: str | None = None

    def refund(self) -> None:
        if self.mode == "promo" and self.token:
            _change(self.token, +1)


def own_keys(headers) -> tuple[str, str] | None:
    o, g = (headers.get("x-olostep-key") or "").strip(), (headers.get("x-gemini-key") or "").strip()
    return (o, g) if o and g else None


def charge(headers) -> Payer:
    """Decide who pays for a new run; spends one promo credit if that's the route."""
    keys = own_keys(headers)
    if keys:
        return Payer("own_keys", olostep=keys[0], gemini=keys[1])
    if not gate_on():  # open demo: nothing to spend
        return Payer("open")
    token = (headers.get("x-promo-token") or "").strip()
    if token:
        if _change(token, -1):
            return Payer("promo", token=token)
        if credits_left(token) is not None:
            raise AccessError(402, "Your promo credits are used up. Add your own Olostep and Gemini keys to keep going.")
    raise AccessError(401, "Add your own Olostep and Gemini API keys, or a promo code, to run a search.")


def status(headers) -> dict:
    keys = own_keys(headers)
    left = credits_left((headers.get("x-promo-token") or "").strip())
    return {"gate": gate_on(), "own_keys": bool(keys), "promo_credits": left, "promo_available": bool(promo_codes()),
            "free_runs": free_runs()[0] if gate_on() else 0,
            "can_run": bool(keys) or bool(left) or not gate_on()}
