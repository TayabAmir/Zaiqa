"""Gemini via LangChain, with structured output and an on-disk cache (demo replay)."""
from __future__ import annotations

import asyncio
import hashlib
import json
import os
from pathlib import Path
from typing import Type, TypeVar

from langchain_google_genai import ChatGoogleGenerativeAI
from pydantic import BaseModel

from .olostep import CACHE_DIR

T = TypeVar("T", bound=BaseModel)
MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
FALLBACKS = [m for m in os.getenv("GEMINI_FALLBACK_MODELS", "gemini-3.1-flash-lite,gemini-2.5-flash").split(",") if m and m != MODEL]
LLM_CACHE = Path(CACHE_DIR) / "llm"
LLM_CACHE.mkdir(parents=True, exist_ok=True)
_sem = asyncio.Semaphore(int(os.getenv("LLM_CONCURRENCY", "8")))


from .access import gemini_key, key_rejected  # noqa: E402


def chat(temperature: float = 0.2, model: str | None = None, timeout: float | None = None) -> ChatGoogleGenerativeAI:
    kw = {}
    if os.getenv("GEMINI_THINKING_BUDGET"):  # only some models accept it; off by default
        kw["thinking_budget"] = int(os.environ["GEMINI_THINKING_BUDGET"])
    return ChatGoogleGenerativeAI(
        model=model or MODEL,
        temperature=temperature,
        google_api_key=gemini_key(),  # visitor key for this run, else the server key
        max_retries=1,
        timeout=timeout or float(os.getenv("LLM_TIMEOUT", "60")),
        **kw,
    )


async def structured(schema: Type[T], system: str, user: str, timeout: float | None = None, fast: bool = False) -> T:
    """Call Gemini and parse into `schema`. Cached by prompt hash."""
    key = hashlib.sha256(f"{MODEL}|{schema.__name__}|{system}|{user}".encode()).hexdigest()[:24]
    path = LLM_CACHE / f"{schema.__name__}_{key}.json"
    if path.exists():
        return schema.model_validate_json(path.read_text())
    if os.getenv("OFFLINE", "0") == "1":
        raise RuntimeError(f"OFFLINE and no LLM cache for {schema.__name__}")
    async with _sem:
        last: Exception | None = None
        # primary model twice (with backoff), then each fallback model (Gemini 503 "high demand" is common)
        # fast=True: one quick try per model (used for interactive steps that have a non-LLM fallback)
        models = [MODEL, *FALLBACKS] if fast else [MODEL, MODEL, *FALLBACKS, MODEL]
        for attempt, model in enumerate(models):
            try:
                llm = chat(model=model, timeout=timeout).with_structured_output(schema)
                out = await llm.ainvoke([("system", system), ("human", user)])
                if out is None:
                    raise ValueError("empty structured output")
                path.write_text(out.model_dump_json())
                return out
            except Exception as e:  # noqa: BLE001 - retry any provider hiccup
                last = e
                if "API_KEY_INVALID" in str(e) or "API key not valid" in str(e):
                    key_rejected("gemini")
                    break  # a bad key won't work on any model
                await asyncio.sleep(0.5 if fast else min(3 * (attempt + 1), 12))
    raise RuntimeError(f"LLM failed for {schema.__name__}: {last}")


def dumps(obj) -> str:
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
