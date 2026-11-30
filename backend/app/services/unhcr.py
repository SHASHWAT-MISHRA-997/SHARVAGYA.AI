"""
UNHCR displacement statistics (official UN Refugee Agency data, no API key).

Source: https://api.unhcr.org/population/v1/population/ (public, CC BY 4.0).
One request returns every country of origin for a year, so the whole table is
fetched at most once a day and cached in Redis (with an in-process fallback).
Figures are annual totals by country of origin; they are shown next to the
Country Risk Index, never mixed into the 7-day event score.
"""

from __future__ import annotations

import json
import re
import time
import unicodedata
from datetime import datetime, timezone
from typing import Any, Optional

import httpx

from app.core.logging import get_logger
from app.core.rate_limit import _get_redis

logger = get_logger(__name__)

API_URL = "https://api.unhcr.org/population/v1/population/"
SOURCE_PAGE = "https://www.unhcr.org/refugee-statistics/"
CACHE_KEY = "unhcr:population:v1"
CACHE_SECONDS = 24 * 3600
FAILURE_BACKOFF_SECONDS = 15 * 60

_memory: dict[str, Any] = {"data": None, "at": 0.0, "failed_at": 0.0}

# Common names used by USGS / GDACS / NASA feeds -> ISO 3166 alpha-3.
ALIASES = {
    "united states": "USA", "usa": "USA", "us": "USA", "united states of america": "USA",
    "uk": "GBR", "united kingdom": "GBR", "great britain": "GBR", "england": "GBR",
    "russia": "RUS", "russian federation": "RUS",
    "iran": "IRN", "syria": "SYR", "south korea": "KOR", "korea": "KOR", "north korea": "PRK",
    "laos": "LAO", "moldova": "MDA", "bolivia": "BOL", "venezuela": "VEN", "tanzania": "TZA",
    "vietnam": "VNM", "viet nam": "VNM", "turkey": "TUR", "turkiye": "TUR",
    "czech republic": "CZE", "czechia": "CZE", "ivory coast": "CIV", "cote d'ivoire": "CIV",
    "cape verde": "CPV", "cabo verde": "CPV", "palestine": "PSE", "state of palestine": "PSE",
    "brunei": "BRN", "micronesia": "FSM", "democratic republic of the congo": "COD", "dr congo": "COD",
    "drc": "COD", "congo (kinshasa)": "COD", "republic of the congo": "COG", "congo (brazzaville)": "COG",
    "congo": "COG", "central african republic": "CAF", "dominican republic": "DOM",
    "netherlands": "NLD", "the netherlands": "NLD", "hong kong": "HKG", "macao": "MAC", "macau": "MAC",
    "east timor": "TLS", "timor-leste": "TLS", "eswatini": "SWZ", "swaziland": "SWZ",
    "myanmar": "MMR", "burma": "MMR", "north macedonia": "MKD", "macedonia": "MKD",
    "kosovo": "SRB", "serbia": "SRB", "taiwan": "TWN", "the bahamas": "BHS", "bahamas": "BHS",
    "the gambia": "GMB", "gambia": "GMB",
}


def _norm(name: str) -> str:
    text = unicodedata.normalize("NFKD", name or "").encode("ascii", "ignore").decode()
    text = re.sub(r"\s+", " ", text.replace("’", "'")).strip().lower()
    return text


def _num(value: Any) -> int:
    try:
        return int(str(value).replace(",", ""))
    except (TypeError, ValueError):
        return 0


async def _fetch_year(client: httpx.AsyncClient, year: int) -> list[dict[str, Any]]:
    params = {"limit": 400, "yearFrom": year, "yearTo": year, "coo_all": "true", "cf_type": "ISO"}
    response = await client.get(API_URL, params=params)
    response.raise_for_status()
    return response.json().get("items") or []


async def _download() -> Optional[dict[str, Any]]:
    current = datetime.now(timezone.utc).year
    async with httpx.AsyncClient(timeout=httpx.Timeout(30.0, connect=8.0), headers={"User-Agent": "SHARVAGYA.AI/1.0"}) as client:
        for year in (current, current - 1, current - 2):
            items = await _fetch_year(client, year)
            if len(items) >= 100:  # a complete year, not a partial release
                countries = {}
                for row in items:
                    iso = str(row.get("coo_iso") or "").upper()
                    if len(iso) != 3:
                        continue
                    countries[iso] = {
                        "iso3": iso,
                        "name": row.get("coo_name") or iso,
                        "year": year,
                        "refugees": _num(row.get("refugees")),
                        "asylum_seekers": _num(row.get("asylum_seekers")),
                        "idps": _num(row.get("idps")),
                        "returned_refugees": _num(row.get("returned_refugees")),
                        "stateless": _num(row.get("stateless")),
                    }
                return {"year": year, "fetched_at": datetime.now(timezone.utc).isoformat(), "countries": countries}
    return None


async def get_table() -> Optional[dict[str, Any]]:
    """Return the cached UNHCR table, refreshing it at most once a day."""
    now = time.time()
    if _memory["data"] and now - _memory["at"] < CACHE_SECONDS:
        return _memory["data"]

    redis = _get_redis()
    if redis is not None:
        try:
            cached = await redis.get(CACHE_KEY)
            if cached:
                data = json.loads(cached)
                _memory.update(data=data, at=now)
                return data
        except Exception as exc:
            logger.warning("unhcr_cache_read_failed", error=type(exc).__name__)

    if now - _memory["failed_at"] < FAILURE_BACKOFF_SECONDS:
        return _memory["data"]
    try:
        data = await _download()
    except Exception as exc:
        _memory["failed_at"] = now
        logger.warning("unhcr_fetch_failed", error=f"{type(exc).__name__}: {str(exc)[:120]}")
        return _memory["data"]
    if not data:
        _memory["failed_at"] = now
        return _memory["data"]

    _memory.update(data=data, at=now)
    if redis is not None:
        try:
            await redis.set(CACHE_KEY, json.dumps(data), ex=CACHE_SECONDS)
        except Exception as exc:
            logger.warning("unhcr_cache_write_failed", error=type(exc).__name__)
    logger.info("unhcr_table_loaded", year=data["year"], countries=len(data["countries"]))
    return data


def _resolve_iso(name: str, countries: dict[str, Any]) -> Optional[str]:
    key = _norm(name)
    if not key:
        return None
    if key in ALIASES:
        return ALIASES[key]
    for iso, row in countries.items():
        if _norm(row["name"]) == key:
            return iso
    return None


async def displacement_for(country: str) -> Optional[dict[str, Any]]:
    """Official UNHCR figures for one country of origin, or None if unknown."""
    table = await get_table()
    if not table:
        return None
    iso = _resolve_iso(country, table["countries"])
    row = table["countries"].get(iso or "")
    if not row:
        return None
    return {
        **row,
        "source": "UNHCR Refugee Data Finder",
        "source_url": SOURCE_PAGE,
        "api_url": f"{API_URL}?yearFrom={row['year']}&yearTo={row['year']}&coo={row['iso3']}&cf_type=ISO",
    }
