"""
Published fact-checks via the Google Fact Check Tools API (free API key).

Google indexes ClaimReview markup published by fact-checking organisations.
SHARVAGYA shows what those publishers concluded, with a link to each review;
it never issues its own verdict. Every review link is checked with the domain
trust engine and look-alike or phishing domains are dropped.
"""

from __future__ import annotations

import json
import re
import time
from typing import Any

import httpx

from app.core.config import settings
from app.core.domain_trust import assess_url
from app.core.logging import get_logger
from app.core.rate_limit import _get_redis

logger = get_logger(__name__)

API_URL = "https://factchecktools.googleapis.com/v1alpha1/claims:search"
CACHE_SECONDS = 3600
_memory: dict[str, tuple[float, Any]] = {}


def configured() -> bool:
    return bool(settings.GOOGLE_FACTCHECK_API_KEY)


def _clean(text: Any, limit: int) -> str:
    return re.sub(r"\s+", " ", str(text or "")).strip()[:limit]


async def search(query: str, language: str | None = None, limit: int = 8) -> dict[str, Any]:
    """Return published fact-checks for a claim or topic."""
    query = _clean(query, 300)
    result: dict[str, Any] = {"query": query, "configured": configured(), "claims": []}
    if not query or not configured():
        return result

    key = f"factcheck:v2:{language or '-'}:{query.lower()}"
    now = time.time()
    if key in _memory and now - _memory[key][0] < CACHE_SECONDS:
        return _memory[key][1]
    redis = _get_redis()
    if redis is not None:
        try:
            raw = await redis.get(key)
            if raw:
                return json.loads(raw)
        except Exception:
            pass

    params = {"query": query, "pageSize": 20, "key": settings.GOOGLE_FACTCHECK_API_KEY}
    if language:
        params["languageCode"] = language
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(20.0, connect=8.0)) as client:
            response = await client.get(API_URL, params=params)
            response.raise_for_status()
            payload = response.json()
    except Exception as exc:
        logger.warning("factcheck_failed", error=type(exc).__name__)
        result["error"] = "Fact-check search is temporarily unavailable."
        return result

    claims = []
    for claim in payload.get("claims") or []:
        reviews = []
        for review in claim.get("claimReview") or []:
            url = str(review.get("url") or "")
            verdict = assess_url(url)
            if not url.startswith("https://") or verdict["category"] == "suspicious":
                continue
            publisher = review.get("publisher") or {}
            reviews.append({
                "publisher": _clean(publisher.get("name") or verdict.get("host"), 120),
                "site": _clean(publisher.get("site") or verdict.get("host"), 120),
                "url": url,
                "title": _clean(review.get("title"), 300),
                "rating": _clean(review.get("textualRating"), 400),
                "date": _clean(review.get("reviewDate"), 40),
                "language": _clean(review.get("languageCode"), 10),
                "domain_category": verdict["category"],
            })
        if reviews:
            claims.append({
                "text": _clean(claim.get("text"), 500),
                "claimant": _clean(claim.get("claimant"), 160),
                "date": _clean(claim.get("claimDate"), 40),
                "reviews": reviews[:4],
            })
        if len(claims) >= limit:
            break

    result["claims"] = claims
    _memory[key] = (now, result)
    if redis is not None:
        try:
            await redis.set(key, json.dumps(result), ex=CACHE_SECONDS)
        except Exception:
            pass
    return result
