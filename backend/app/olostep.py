"""Thin async client for the Olostep API, with every response cached to data/cache/.

Endpoints and payloads follow https://docs.olostep.com:
  POST /v1/scrapes   url_to_scrape, formats, parser{id}, llm_extract{schema|prompt}, wait_before_scraping
  POST /v1/searches  query, limit (1-25), include_domains, scrape_options
  POST /v1/answers   task, json_format
  POST /v1/batches   items[{custom_id,url}], parser -> poll GET /v1/batches/{id},
                     GET /v1/batches/{id}/items, GET /v1/retrieve?retrieve_id=
Set OFFLINE=1 to serve only from cache (demo replay without network).
"""
from __future__ import annotations

import asyncio
import hashlib
import json
import os
from pathlib import Path
from typing import Any

import httpx

API = "https://api.olostep.com/v1"
CACHE_DIR = Path(os.getenv("CACHE_DIR", Path(__file__).resolve().parents[2] / "data" / "cache"))
CACHE_DIR.mkdir(parents=True, exist_ok=True)


from .access import key_rejected, olostep_key  # noqa: E402


class OlostepError(RuntimeError):
    pass


def _key(kind: str, payload: dict) -> Path:
    h = hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()[:20]
    return CACHE_DIR / f"{kind}_{h}.json"


def _offline() -> bool:
    return os.getenv("OFFLINE", "0") == "1"


class Olostep:
    def __init__(self, api_key: str | None = None, timeout: float = 90.0):
        self.api_key = api_key or os.getenv("OLOSTEP_API_KEY", "")
        self.timeout = timeout

    def _key(self) -> str:
        return olostep_key() or self.api_key  # visitor's own key for this run, else the server key

    def _headers(self) -> dict:
        return {"Authorization": f"Bearer {self._key()}", "Content-Type": "application/json"}

    async def _post(self, kind: str, path: str, payload: dict, use_cache: bool = True) -> dict:
        cache = _key(kind, payload)
        if use_cache and cache.exists():
            return json.loads(cache.read_text())
        if _offline():
            raise OlostepError(f"OFFLINE and no cache for {kind}")
        if not self._key():
            raise OlostepError("No Olostep API key: add yours on the API keys page")
        last = None
        for attempt in range(3):
            try:
                async with httpx.AsyncClient(timeout=self.timeout) as c:
                    r = await c.post(f"{API}{path}", headers=self._headers(), json=payload)
                    if r.status_code == 401:
                        key_rejected("olostep")
                        raise OlostepError(f"{path} 401: {r.text[:200]}")
                if r.status_code in (429, 500, 504) and attempt < 2:
                    last = f"{r.status_code}: {r.text[:200]}"
                    await asyncio.sleep(2 * (attempt + 1))
                    continue
                if r.status_code >= 400:
                    raise OlostepError(f"{path} {r.status_code}: {r.text[:300]}")
                data = r.json()
                cache.write_text(json.dumps(data))
                return data
            except httpx.HTTPError as e:
                last = str(e)
                await asyncio.sleep(2 * (attempt + 1))
        raise OlostepError(f"{path} failed: {last}")

    async def _get(self, kind: str, path: str, params: dict, use_cache: bool = True) -> dict:
        cache = _key(kind, {"path": path, **params})
        if use_cache and cache.exists():
            return json.loads(cache.read_text())
        if _offline():
            raise OlostepError(f"OFFLINE and no cache for {kind}")
        async with httpx.AsyncClient(timeout=self.timeout) as c:
            r = await c.get(f"{API}{path}", headers=self._headers(), params=params)
        if r.status_code >= 400:
            raise OlostepError(f"{path} {r.status_code}: {r.text[:300]}")
        data = r.json()
        if use_cache:
            cache.write_text(json.dumps(data))
        return data

    # ---- Search -------------------------------------------------------
    async def search(self, query: str, limit: int = 10, include_domains: list[str] | None = None,
                     exclude_domains: list[str] | None = None, scrape: bool = False, scrape_timeout: int = 20) -> list[dict]:
        """scrape=True embeds each link's markdown_content in one round-trip (scrape_options)."""
        payload: dict[str, Any] = {"query": query, "limit": max(1, min(limit, 25))}
        if include_domains:
            payload["include_domains"] = include_domains
        if exclude_domains:
            payload["exclude_domains"] = exclude_domains
        if scrape:
            payload["scrape_options"] = {"formats": ["markdown"], "timeout": scrape_timeout}
        data = await self._post("search", "/searches", payload)
        return (data.get("result") or {}).get("links") or []

    # ---- Answers ------------------------------------------------------
    async def answer(self, task: str, json_format: dict | None = None) -> dict:
        payload: dict[str, Any] = {"task": task}
        if json_format:
            payload["json_format"] = json_format
        data = await self._post("answer", "/answers", payload)
        return data.get("result") or {}

    # ---- Scrape -------------------------------------------------------
    async def scrape(
        self,
        url: str,
        formats: list[str] | None = None,
        parser: str | None = None,
        llm_schema: dict | None = None,
        llm_prompt: str | None = None,
        wait_ms: int | None = None,
        country: str | None = None,
    ) -> dict:
        payload: dict[str, Any] = {"url_to_scrape": url, "formats": formats or ["markdown"]}
        if parser:
            payload["parser"] = {"id": parser}
            payload["remove_css_selectors"] = "none"
            if "json" not in payload["formats"]:
                payload["formats"].append("json")
        if llm_schema or llm_prompt:
            payload["llm_extract"] = {"schema": llm_schema} if llm_schema else {"prompt": llm_prompt}
            if "json" not in payload["formats"]:
                payload["formats"].append("json")
        if wait_ms:
            payload["wait_before_scraping"] = wait_ms
        if country:
            payload["country"] = country
        data = await self._post("scrape", "/scrapes", payload)
        return data.get("result") or {}

    async def google_maps(self, url: str) -> dict:
        res = await self.scrape(url, formats=["json"], parser="@olostep/google-maps", wait_ms=4000)
        return _parse_json(res.get("json_content"))

    async def extract(self, url: str, schema: dict, wait_ms: int | None = 2000) -> dict:
        res = await self.scrape(url, formats=["markdown", "json"], llm_schema=schema, wait_ms=wait_ms)
        return _parse_json(res.get("json_content"))

    # ---- Batch --------------------------------------------------------
    async def batch_scrape(self, urls: list[str], parser: str | None = None, max_wait_s: int = 600) -> dict[str, dict]:
        """Few URLs: parallel /v1/scrapes (docs recommend this for low latency).
        Many URLs: /v1/batches, polled until completed."""
        if len(urls) <= 8:
            async def one(u: str):
                try:
                    if parser == "@olostep/google-maps":
                        return u, {"json": await self.google_maps(u)}
                    return u, await self.scrape(u, parser=parser)
                except OlostepError as e:
                    return u, {"error": str(e)}
            return dict(await asyncio.gather(*(one(u) for u in urls)))

        items = [{"custom_id": hashlib.md5(u.encode()).hexdigest()[:12], "url": u} for u in urls]
        payload: dict[str, Any] = {"items": items}
        if parser:
            payload["parser"] = {"id": parser}
        batch = await self._post("batch", "/batches", payload)
        bid = batch["id"]
        waited = 0
        while batch.get("status") != "completed" and waited < max_wait_s:
            if batch.get("status") == "failed":
                raise OlostepError("batch failed")
            await asyncio.sleep(10)
            waited += 10
            batch = await self._get("batch_info", f"/batches/{bid}", {}, use_cache=False)
        listing = await self._get("batch_items", f"/batches/{bid}/items", {})
        out: dict[str, dict] = {}
        for it in listing.get("items", []):
            content = await self._get("retrieve", "/retrieve", {"retrieve_id": it["retrieve_id"], "formats": ["markdown", "json"]})
            out[it["url"]] = content
        return out


def _parse_json(s: Any) -> dict:
    if isinstance(s, dict):
        return s
    if not s:
        return {}
    try:
        v = json.loads(s)
        return v if isinstance(v, dict) else {"items": v}
    except (TypeError, json.JSONDecodeError):
        return {}


olostep = Olostep()
